/** IA individual: percepción local, rastro de feromonas y movimiento continuo. */
import { FOODS } from '../data/foods';
import { SPECIES } from '../data/species';
import { activityLevel } from './biology';
import { clamp } from './environment';
import { log } from './log';
import { acceptance, collect, deliver, wants } from './resources';
import { rand } from './rng';
import { cell, move, wander } from './motion';
import { ARENA, CELL, ENTRY, GH, GW, PX_PER_MM, goTo, isAnnex } from './world';
import { note, prepare, stepDefender, stepIntruders } from './combat';
import { annexStats } from './migration';
import type { State, Worker } from './types';

/** Evaporación (vida media ≈ 7 min, aproximada) y difusión del rastro. */
export function stepPheromones(s: State, dt: number) {
  const p = s.pheromone, decay = Math.exp(-dt / 600), diff = Math.min(0.2, dt * 0.002);
  const src = p.slice();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i;
    const n = ((i > 0 ? src[k - 1] : src[k]) + (i < GW - 1 ? src[k + 1] : src[k]) + (j > 0 ? src[k - GW] : src[k]) + (j < GH - 1 ? src[k + GW] : src[k])) / 4;
    const v = (src[k] + (n - src[k]) * diff) * decay;
    p[k] = v < 0.002 ? 0 : v;
  }
}
function forage(s: State, w: Worker, speed: number, dt: number) {
  const R = () => rand(s);
  if (w.at !== 'arena' || w.path.length) { goTo(s, w, 'arena', R); move(s, w, speed, dt); return; }
  let steps = Math.max(1, Math.ceil(speed * dt / 12));
  const h = dt / steps, trail = SPECIES[s.species].trailStrength;
  while (steps--) {
    if (w.carry) {
      const dx = ENTRY.x - w.x, dy = ENTRY.y - w.y;
      w.heading = Math.atan2(dy, dx) + (R() - 0.5) * 0.5;
      const k = cell(w.x, w.y);
      if (k >= 0) s.pheromone[k] = Math.min(8, s.pheromone[k] + 0.25 * trail * h); // refuerzo de ruta útil
      if (Math.hypot(dx, dy) < 18) { goTo(s, w, w.carry.kind === 'seed' ? 'gra' : 'alm', R); return; }
    } else {
      // percepción local del alimento (olor/contacto)
      let seen = null, best = 70;
      for (const f of s.foods) { const d = Math.hypot(f.x - w.x, f.y - w.y); if (d < best && wants(s, f.type) && acceptance(s, f.type) > 0) { best = d; seen = f; } }
      if (seen) {
        w.heading = Math.atan2(seen.y - w.y, seen.x - w.x) + (R() - 0.5) * 0.3;
        if (best < 10) {
          if (!seen.found) {
            seen.found = true; log(s, 'forrajeo', `Una obrera (#${w.id}) ha encontrado alimento: ${FOODS[seen.type].name}.`);
          }
          collect(s, w, seen);
          if (w.carry) continue;
        }
      } else {
        const sense = (a: number) => { const k = cell(w.x + Math.cos(w.heading + a) * 28, w.y + Math.sin(w.heading + a) * 28); return k < 0 ? 0 : s.pheromone[k]; };
        const l = sense(-0.7), f = sense(0), r = sense(0.7);
        if (l + f + r > 0.05 && R() < 0.9) w.heading += l > f && l > r ? -0.35 : r > f ? 0.35 : 0;
        else if (w.memory) {
          w.heading = Math.atan2(w.memory.y - w.y, w.memory.x - w.x) + (R() - 0.5) * 0.8;
          if (Math.hypot(w.memory.x - w.x, w.memory.y - w.y) < 15) w.memory = null; // memoria limitada
        }
        w.heading += (R() - 0.5) * 1.1 * Math.min(1, Math.sqrt(h));
      }
    }
    w.x += Math.cos(w.heading) * speed * h; w.y += Math.sin(w.heading) * speed * h;
    if (w.x < ARENA.x0 || w.x > ARENA.x1) { w.heading = Math.PI - w.heading; w.x = clamp(w.x, ARENA.x0, ARENA.x1); }
    if (w.y < ARENA.y0 || w.y > ARENA.y1) { w.heading = -w.heading; w.y = clamp(w.y, ARENA.y0, ARENA.y1); }
    for (const o of s.decor) if (o.type === 'piedra' || o.type === 'rama' || o.type === 'monticulo') {
      const dx = w.x - o.x, dy = w.y - o.y, d = Math.hypot(dx, dy), r = o.r * (o.type === 'monticulo' ? 0.4 : 0.9);
      if (d < r) { const a = Math.atan2(dy, dx); w.x = o.x + Math.cos(a) * (r + 1); w.y = o.y + Math.sin(a) * (r + 1); w.heading = a + (R() - 0.5) * 1.2; }
    }
  }
  w.tx = w.x; w.ty = w.y;
}
/** Mudanza: la obrera recoge una cría del anexo y la lleva a la cámara de cría del hormiguero nuevo. */
function haulBrood(s: State, w: Worker, speed: number, dt: number): boolean {
  const R = () => rand(s), dest = s.chambers.find(c => c.id === 'cri')?.id ?? 'rei';
  if (w.haul) {
    const b = s.brood.find(x => x.id === w.haul);
    if (!b || b.carriedBy !== w.id) { w.haul = null; return false; }
    if (w.at === dest && !w.path.length) { b.chamber = dest; b.carriedBy = null; w.haul = null; w.trips++; if (w.pet || w.nick) note(s, w, `Traslada una cría (#${b.id}) en la mudanza.`); return true; }
    goTo(s, w, dest, R); move(s, w, speed * 0.75, dt); return true;
  }
  if (!s.migration || w.task !== 'mudanza') return false;
  const b = s.brood.find(x => isAnnex(x.chamber) && !x.carriedBy);
  if (!b) return false;
  if (w.at !== b.chamber || w.path.length) { goTo(s, w, b.chamber, R); move(s, w, speed, dt); return true; }
  b.carriedBy = w.id; w.haul = b.id; return true;
}
export function stepMovement(s: State, dt: number) {
  const sp = SPECIES[s.species], R = () => rand(s);
  const act = activityLevel(s);
  stepPheromones(s, dt);
  stepIntruders(s, dt);
  const cx = prepare(s), ms = s.migration ? annexStats(s) : null;
  s.routeStrength = s.foods.some(f => f.found) ? Math.min(1, s.routeStrength + dt / 600) : s.routeStrength * Math.exp(-dt / 1200);
  for (const w of s.workers) {
    // velocidad reducida respecto a la real para que sea observable
    const speed = sp.speedMmS * PX_PER_MM * 0.6 * w.genome.speed * clamp(act + 0.2, 0.15, 1) * (0.5 + w.health / 2);
    if (stepDefender(s, w, speed, dt, cx, act)) continue;
    if (haulBrood(s, w, speed, dt)) continue;
    if (w.carry) {
      if (w.at === 'arena' && !w.path.length) forage(s, w, speed * 0.75, dt);
      else {
        const dest = w.carry.kind === 'seed' && s.chambers.some(c => c.id === 'gra') ? 'gra' : 'alm';
        goTo(s, w, dest, R);
        move(s, w, speed * 0.75, dt);
        if (w.at === dest && !w.path.length) deliver(s, w);
      }
      continue;
    }
    if ((w.task === 'forrajeo' || w.task === 'exploracion') && act > 0.05) { forage(s, w, speed, dt); continue; }
    let dest = w.at === 'arena' ? 'ent' : w.at;
    if (ms && isAnnex(w.at) && !ms.brood && !ms.queen) dest = 'rei';
    if (w.task === 'cuidado_prole') { if (s.brood.length) dest = s.brood[w.id % s.brood.length].chamber; }
    else if (w.task === 'atender_reina') dest = s.queens[0]?.at ?? dest;
    else if (w.task === 'residuos') { const c = s.corpses.find(c => c.at !== 'bas' && c.at !== 'arena'); dest = c && w.id % 2 === 0 ? c.at : 'bas'; }
    else if (w.task === 'defensa') dest = 'ent';
    else if (w.task === 'mudanza' && s.migration) dest = isAnnex(w.at) ? w.at : 'xent';
    else if (w.task === 'galerias') { if (R() < dt / 120) dest = s.chambers[Math.floor(R() * s.chambers.length)].id; }
    else if (w.task === 'descanso' && (dest === 'ent' || dest === 'bas')) dest = 'rei';
    if (!w.path.length && dest !== w.at) goTo(s, w, dest, R);
    else if (!w.path.length) wander(s, w, dt, w.task === 'descanso' ? 0.3 : 1.4);
    move(s, w, speed * (w.task === 'descanso' && !w.path.length ? 0.25 : 0.8), dt);
  }
  for (const q of s.queens) {
    if (ms && isAnnex(q.at) && !q.path.length && (ms.brood <= 2 || (s.t - s.migration!.start) > 6 * 3_600_000)) goTo(s, q, 'rei', () => rand(s));
    if (!q.path.length) wander(s, q, dt, 0.15);
    move(s, q, 6, dt);
  }
}
