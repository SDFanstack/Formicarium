/** Intrusos, alarma, defensa y combate. Todo lo que se dibuja del combate sale de este estado. */
import { FOODS } from '../data/foods';
import { INTRUDERS, WEAPONS, type IntruderDef } from '../data/intruders';
import { SPECIES } from '../data/species';
import { die } from './biology';
import { clamp } from './environment';
import { log } from './log';
import { move, wander } from './motion';
import { rand } from './rng';
import { ARENA, ENTRY, PX_PER_MM, goTo, route } from './world';
import type { Brood, Intruder, Queen, State, Worker } from './types';

/** Ataque de una obrera contra un intruso (puntos de vida por segundo). Escala con el tamaño y el arma de la especie. */
export function antAttack(sp: State['species'], w: Worker): number {
  const wp = WEAPONS[sp];
  return (wp.bite + wp.acid + wp.sting) * (w.mm / 4) ** 1.6 * (w.caste === 'mayor' ? 1.6 : 1) * (0.4 + 0.6 * w.health) * 0.12;
}
export function defOf(it: Intruder): IntruderDef {
  if (it.type !== 'rival' || !it.worker || !it.species) return INTRUDERS[it.type];
  return { ...INTRUDERS.rival, mm: it.mm, atk: 0.012 * (it.mm / 4) ** 1.6 * (1 + WEAPONS[it.species].acid * 0.6), speed: SPECIES[it.species].speedMmS, hp: it.maxHp };
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export function note(s: State, a: { story?: [number, string][] }, msg: string) {
  (a.story ??= []).push([s.founded + s.t, msg]);
  if (a.story.length > 18) a.story.splice(1, 1);
}
export function spawnIntruder(s: State, type: string, extra: Partial<Intruder> = {}): Intruder | null {
  const def = INTRUDERS[type]; if (!def || s.intruders.length >= 24) return null;
  const x = ARENA.x0 + 120 + rand(s) * (ARENA.x1 - ARENA.x0 - 240), y = ARENA.y0 + 20 + rand(s) * (ARENA.y1 - ARENA.y0 - 40);
  const it: Intruder = { id: s.nextId++, type, hp: def.hp, maxHp: def.hp, mm: def.mm * (0.85 + rand(s) * 0.3), state: 'merodea', age: 0, hit: 0, kills: 0, x, y, tx: x, ty: y, heading: rand(s) * 6.28, at: 'arena', path: [], pause: 0, raids: def.raids, ...extra };
  s.intruders.push(it);
  return it;
}
/** Nivel de amenaza por lugar: se reparte por las galerías y decae con cada tramo. */
export function threatOf(it: Intruder): number {
  const d = defOf(it);
  return clamp(d.atk * 4 + d.mm / 60 + (d.raids ? 0.4 : 0), d.atk === 0 ? 0 : 0.15, 1.2) * (it.hp > 0 ? 1 : 0);
}
export function alarmMap(s: State): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of s.intruders) {
    const t = threatOf(it); if (t <= 0) continue;
    m.set(it.at, (m.get(it.at) ?? 0) + t);
    for (const c of s.chambers) if (c.id !== it.at) { const h = route(s, it.at, c.id).length; if (h) m.set(c.id, (m.get(c.id) ?? 0) + t * 0.55 ** h); }
    if (it.at !== 'arena') { const h = route(s, it.at, 'arena').length; if (h) m.set('arena', (m.get('arena') ?? 0) + t * 0.55 ** h); }
  }
  return m;
}
export interface Ctx { level: Map<string, number>; defenders: number; cap: number }
export function prepare(s: State): Ctx | null {
  if (!s.intruders.length) return null;
  return { level: alarmMap(s), defenders: s.workers.filter(w => w.fight).length, cap: Math.ceil(s.workers.length * 0.6) };
}
/** Si la obrera está implicada en una defensa, controla su movimiento y devuelve true. */
export function stepDefender(s: State, w: Worker, speed: number, dt: number, cx: Ctx | null, act: number): boolean {
  const R = () => rand(s);
  if (w.fight) {
    const t = s.intruders.find(i => i.id === w.fight!.target);
    if (!t || s.t > w.fight.until || w.health < 0.25) { w.fight = null; return false; }
    if (w.at !== t.at || w.path.length) { goTo(s, w, t.at, R); move(s, w, speed * 1.3, dt); return true; }
    const d = dist(w, t), reach = t.mm * PX_PER_MM * 0.5 + 4;
    if (w.at === 'arena') {
      if (d > reach) { w.heading = Math.atan2(t.y - w.y, t.x - w.x); const st = Math.min(d - reach, speed * 1.3 * dt); w.x += Math.cos(w.heading) * st; w.y += Math.sin(w.heading) * st; }
      else w.heading = Math.atan2(t.y - w.y, t.x - w.x);
      w.tx = w.x; w.ty = w.y;
    } else if (d > reach) { w.tx = t.x; w.ty = t.y; move(s, w, speed * 1.3, dt); }
    else w.heading = Math.atan2(t.y - w.y, t.x - w.x);
    return true;
  }
  if (!cx || w.carry || w.haul || w.health < 0.35 || cx.defenders >= cx.cap || w.caste === 'gine' || w.caste === 'macho') return false;
  let lvl = cx.level.get(w.at) ?? 0;
  if (lvl <= 0) return false;
  let target: Intruder | null = null, best = 1e9;
  for (const it of s.intruders) {
    if (threatOf(it) <= 0) continue;
    const h = it.at === w.at ? 0 : route(s, w.at, it.at).length, d = (h * 400 + (it.at === w.at ? dist(w, it) : 200));
    if (d < best) { best = d; target = it; }
  }
  if (!target) return false;
  if (w.at === 'arena' && target.at === 'arena') lvl *= clamp(1 - dist(w, target) / 300);
  const p = clamp(lvl * 0.3 * clamp(act + 0.3) / w.genome.threshold) * (w.caste === 'mayor' ? 2.5 : 1) * dt;
  if (R() < p) {
    w.fight = { target: target.id, until: s.t + (90 + R() * 150) * 1000 }; cx.defenders++;
    if (w.pet || w.nick) note(s, w, `Acude a defender la colonia contra: ${defOf(target).name}.`);
  }
  return false;
}
function flee(it: Intruder, from: { x: number; y: number }) { it.heading = Math.atan2(it.y - from.y, it.x - from.x); }
function slay(s: State, it: Intruder, engaged: Worker[]) {
  const d = defOf(it);
  s.trophy.kills++;
  const hero = engaged.length ? engaged[Math.floor(rand(s) * engaged.length)] : null;
  if (hero) { hero.kills = (hero.kills ?? 0) + 1; if (hero.pet || hero.nick || (hero.kills ?? 0) === 1) note(s, hero, `Participa en la muerte de: ${d.name}.`); }
  if (it.type === 'rival') {
    s.corpses.push({ id: s.nextId++, x: it.x, y: it.y, at: it.at, age: 0 });
    if (it.worker && it.homeUid !== undefined) s.mail.push({ to: it.homeUid, kind: 'dead', worker: it.worker, hp: 0, kills: it.kills, by: s.name });
    log(s, 'combate', `Una obrera rival ha muerto en el combate (${engaged.length} defensoras).`);
    return;
  }
  if (d.prey) {
    if (it.at === 'arena') s.foods.push({ id: s.nextId++, type: d.prey.food, x: it.x, y: it.y, mg: d.prey.mg, initialMg: d.prey.mg, age: 0, found: true });
    else s.stores.protein += d.prey.mg * FOODS[d.prey.food].protein * 1.2;
  } else s.corpses.push({ id: s.nextId++, x: it.x, y: it.y, at: it.at, age: 0 });
  log(s, 'combate', `${d.name} ha muerto: ${engaged.length} obreras participaron. ${d.prey ? 'Su cuerpo se aprovechará como alimento.' : ''}`);
}
/** Retira a las hormigas muertas en combate y atiende los efectos secundarios. */
export function reap(s: State) {
  if (!s.workers.some(w => w.health <= 0 && w.cod)) return;
  s.workers = s.workers.filter(w => {
    if (w.health > 0 || !w.cod) return true;
    die(s, w, w.cod, 'La obrera'); s.trophy.losses++;
    if (w.pet || w.nick) note(s, w, `Muere: ${w.cod}.`);
    return false;
  });
  const alive = new Set(s.workers.map(w => w.id));
  for (const b of s.brood) if (b.carriedBy && !alive.has(b.carriedBy)) b.carriedBy = null;
}
export function stepIntruders(s: State, dt: number) {
  if (!s.intruders.length) return;
  const R = () => rand(s), sp = SPECIES[s.species];
  const byPlace = new Map<string, Worker[]>();
  for (const w of s.workers) { const a = byPlace.get(w.at); if (a) a.push(w); else byPlace.set(w.at, [w]); }
  const gone = new Set<number>();
  for (const it of s.intruders) {
    const d = defOf(it); it.age += dt; it.hit = Math.max(0, it.hit - dt);
    const here = byPlace.get(it.at) ?? [];
    const px = it.mm * PX_PER_MM, reach = px * 0.55 + 6;
    const contact = here.filter(w => dist(w, it) < reach + w.mm * PX_PER_MM * 0.4);
    const engaged = contact.filter(w => w.fight?.target === it.id);
    // daño recibido
    let dmg = 0;
    for (const w of engaged) { dmg += antAttack(s.species, w) * dt * (1 - d.armor * 0.6); w.atk = s.t; if (rand(s) < dt * 0.2 && (w.pet || w.nick)) note(s, w, `Ataca a: ${d.name}.`); }
    if (dmg > 0) { it.hp -= dmg; it.hit = 0.4; if (it.type === 'rival') s.war = Math.min(1, s.war + 0.0006 * dt); }
    // daño causado a las hormigas
    if (d.atk > 0 && contact.length) {
      const targets = [...contact].sort((a, b) => dist(a, it) - dist(b, it)).slice(0, d.targets);
      for (const w of targets) {
        w.health -= d.atk * dt * (0.6 + R() * 0.8) * (w.caste === 'mayor' ? 0.7 : 1); w.hit = s.t;
        if (w.health <= 0) { w.cod = `combate (${d.name.toLowerCase()})`; it.kills++; }
        else if (w.health < 0.5 && (w.pet || w.nick) && !w.story?.some(x => x[1].startsWith('Herida'))) note(s, w, `Herida en combate por: ${d.name}.`);
      }
    }
    // depredación sobre la reina y la cría dentro del nido
    if (it.at !== 'arena' && (d.raids || it.raids) && d.atk > 0) {
      for (const q of s.queens) if (q.at === it.at && dist(q, it) < 90) { q.health -= d.atk * 0.15 * dt; q.hit = s.t; if (q.health <= 0) q.cod = `depredación (${d.name.toLowerCase()})`; }
      let eaten = 0;
      for (const b of s.brood) if (b.chamber === it.at && b.health > 0 && !b.carriedBy && eaten < d.targets + 1 && R() < 0.3) { b.health -= d.atk * 2.5 * dt; eaten++; if (b.health <= 0) { s.totals.causes['depredación'] = (s.totals.causes['depredación'] ?? 0) + 1; s.totals.deaths++; s.acc.deaths++; log(s, 'combate', `${d.name} ha devorado una cría (#${b.id}).`); } }
      if (eaten) s.brood = s.brood.filter(b => b.health > 0);
    }
    if (it.hp <= 0) { slay(s, it, engaged); gone.add(it.id); continue; }
    if (it.age > d.lifeH * 3600 && it.type !== 'rival') { log(s, 'combate', `${d.name} ha muerto por causas naturales en el terrario.`); s.corpses.push({ id: s.nextId++, x: it.x, y: it.y, at: it.at, age: 0 }); gone.add(it.id); continue; }
    // movimiento
    const slow = 1 / (1 + engaged.length * 0.35), spd = d.speed * PX_PER_MM * 0.6 * slow;
    const ants = here.filter(w => dist(w, it) < 90);
    if (it.type === 'rival' && (it.age > 200 + (it.id % 90) || it.hp < it.maxHp * 0.35)) it.state = 'regresa';
    else if (d.flees && ants.length && it.state !== 'regresa') it.state = 'huye'; else if (it.state === 'huye' && !ants.length) it.state = 'merodea';
    if (it.at === 'arena' && !it.path.length) {
      if (it.state === 'huye' && ants.length) flee(it, ants[0]);
      else if (it.state === 'regresa' && it.edge) {
        const gx = it.edge === 'w' ? ARENA.x0 + 4 : ARENA.x1 - 4; it.heading = Math.atan2(it.worker ? ARENA.y0 + (ARENA.y1 - ARENA.y0) / 2 - it.y : 0, gx - it.x);
        if (Math.abs(it.x - gx) < 14 && it.worker && it.homeUid !== undefined) { s.mail.push({ to: it.homeUid, kind: 'return', worker: it.worker, hp: clamp(it.hp / it.maxHp), kills: it.kills, by: s.name }); gone.add(it.id); continue; }
      } else if ((d.raids || it.raids) && it.state !== 'huye') {
        it.heading = Math.atan2(ENTRY.y - it.y, ENTRY.x - it.x) + (R() - 0.5) * 0.2;
        if (dist(it, ENTRY) < 24) {
          const bc = new Map<string, number>(); for (const b of s.brood) bc.set(b.chamber, (bc.get(b.chamber) ?? 0) + 1);
          const dest = [...bc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? s.queens[0]?.at ?? 'rei';
          goTo(s, it, dest, R); log(s, 'combate', `${d.name} ha entrado en el nido.`);
        }
      } else if (R() < dt * 0.3) it.heading += (R() - 0.5) * 1.4;
      if (!it.path.length) {
        const st = Math.min(spd * dt, 1e3);
        if (engaged.length < 3 || it.state === 'huye') { it.x += Math.cos(it.heading) * st; it.y += Math.sin(it.heading) * st; }
        if (it.x < ARENA.x0 || it.x > ARENA.x1) { it.heading = Math.PI - it.heading; it.x = clamp(it.x, ARENA.x0, ARENA.x1); }
        if (it.y < ARENA.y0 || it.y > ARENA.y1) { it.heading = -it.heading; it.y = clamp(it.y, ARENA.y0, ARENA.y1); }
        for (const o of s.decor) if ((o.type === 'piedra' || o.type === 'rama') && dist(it, o) < o.r) { it.heading += Math.PI * 0.7; it.x += Math.cos(it.heading) * o.r * 0.3; it.y += Math.sin(it.heading) * o.r * 0.3; }
        it.tx = it.x; it.ty = it.y;
      } else move(s, it, spd, dt);
    } else {
      if (!it.path.length) wander(s, it, dt, 1.2);
      move(s, it, spd, dt);
      if (it.state === 'huye' && it.at !== 'arena' && !it.path.length) goTo(s, it, 'arena', R);
    }
  }
  if (gone.size) s.intruders = s.intruders.filter(i => !gone.has(i.id));
  void sp; reap(s);
}
/** Resolución estadística cuando no se simula el movimiento (ausencia o colonia no observada). */
export function abstractCombat(s: State, dt: number) {
  if (!s.intruders.length) return;
  const R = () => rand(s), act = clamp(s.workers.length / (s.workers.length + 15));
  const gone = new Set<number>();
  for (const it of s.intruders) {
    const d = defOf(it); it.age += dt;
    if (it.type === 'rival') { if (it.worker && it.homeUid !== undefined) s.mail.push({ to: it.homeUid, kind: 'return', worker: it.worker, hp: clamp(it.hp / it.maxHp), kills: it.kills, by: s.name }); gone.add(it.id); continue; }
    const sample = s.workers.slice(0, 60), avg = sample.length ? sample.reduce((a, w) => a + antAttack(s.species, w), 0) / sample.length : 0;
    const fighters = Math.floor(s.workers.length * 0.35 * act), P = avg * fighters * (1 - d.armor * 0.6) * (d.flees ? 0.5 : 1);
    if (d.atk > 0 && fighters > 0) {
      let deaths = d.atk * d.targets * Math.min(dt, it.hp / Math.max(P, 1e-6)) * 0.9;
      const n = Math.min(fighters, Math.floor(deaths) + (R() < deaths % 1 ? 1 : 0));
      for (let i = 0; i < n; i++) { const w = s.workers[Math.floor(R() * s.workers.length)]; if (w) { w.health = 0; w.cod = `combate (${d.name.toLowerCase()})`; it.kills++; } }
    }
    it.hp -= P * dt;
    if ((d.raids || it.raids) && it.hp > 0 && d.atk > 0) {
      const dmg = d.atk * dt * (fighters > 20 ? 0.02 : 0.25);
      for (const b of s.brood) if (R() < 0.04) b.health -= dmg * 2;
      for (const q of s.queens) { q.health -= dmg * 0.05; if (q.health <= 0) q.cod = `depredación (${d.name.toLowerCase()})`; }
    }
    if (it.hp <= 0) { slay(s, it, []); gone.add(it.id); }
    else if (it.age > d.lifeH * 3600) { gone.add(it.id); log(s, 'combate', `${d.name} ha muerto por causas naturales.`); }
    else if (d.flees && P < 0.05 && R() < 0.1) gone.add(it.id);
  }
  s.intruders = s.intruders.filter(i => !gone.has(i.id));
  reap(s);
  s.brood = s.brood.filter(b => { if (b.health > 0) return true; s.totals.causes['depredación'] = (s.totals.causes['depredación'] ?? 0) + 1; s.totals.deaths++; s.acc.deaths++; return false; });
}
export type { Brood, Queen };
