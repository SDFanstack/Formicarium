import { FOODS } from '../data/foods';
import { stepMovement } from './behaviour';
import { BIO_DT, expandNest, stepBiology } from './biology';
import { DAY, HOUR, inDiapause, stepEnvironment } from './environment';
import { log } from './log';
import { rand } from './rng';
import { ARENA, pointIn } from './world';
import { abstractCombat, spawnIntruder } from './combat';
import { INTRUDERS } from '../data/intruders';
import { HABITATS, type HabitatId } from '../data/habitats';
import { relocate } from './migration';
import type { Controls, DecorType, State } from './types';

/**
 * Avanza `seconds` segundos simulados.
 * detailed=true: movimiento individual y feromonas. detailed=false: forrajeo estadístico (ausencia).
 * Biología y ambiente usan siempre los mismos pasos fijos de 5 minutos.
 */
/** `mv`: paso de movimiento (s). `deadline`: si se supera (performance.now), el resto se simula en modo estadístico. */
export const SPEEDS = [1, 2, 5, 10, 30, 100, 300];
export function advance(s: State, seconds: number, detailed: boolean, mv = 1, deadline = Infinity) {
  let left = seconds;
  while (left > 1e-7) {
    if (detailed && deadline !== Infinity && performance.now() > deadline) detailed = false;
    const h = Math.min(left, BIO_DT - s.acc.bio, detailed ? mv : BIO_DT);
    left -= h; s.t += h * 1000; s.acc.bio += h;
    if (detailed) stepMovement(s, h);
    if (s.acc.bio >= BIO_DT - 1e-6) {
      s.acc.bio = 0;
      stepEnvironment(s, BIO_DT);
      if (!detailed) abstractCombat(s, BIO_DT);
      s.war = Math.max(0, s.war - BIO_DT / 86400 * 0.5);
      stepBiology(s, !detailed);
      spoil(s, BIO_DT);
      if (!detailed) {
        // coherencia de posiciones tras la ausencia
        const e = s.chambers[0];
        for (const w of s.workers) if (w.at === 'arena' || w.path.length) { w.at = 'ent'; w.path = []; w.x = w.tx = e.x; w.y = w.ty = e.y; }
        s.pheromone.fill(0);
      }
      s.acc.sample += BIO_DT;
      if (s.acc.sample >= 6 * 3600) sample(s);
    }
  }
}
function spoil(s: State, dt: number) {
  s.foods = s.foods.filter(f => {
    const def = FOODS[f.type]; f.age += dt;
    if (def.cat !== 'Semillas') f.mg -= f.initialMg * def.water * 0.5 * dt / (def.spoilHours * 3600); // desecación
    if (f.age > def.spoilHours * 3600 || f.mg <= 0.05) {
      s.stores.waste += Math.max(0, f.mg) * 0.1;
      log(s, 'reserva', `${def.name} se ha estropeado o secado y se ha retirado.`); return false;
    }
    return true;
  });
}
export function sample(s: State) {
  s.acc.sample = 0;
  const n = s.chambers.length;
  s.samples.push({
    t: s.founded + s.t, workers: s.workers.length,
    eggs: s.brood.filter(b => b.stage === 'egg').length, larvae: s.brood.filter(b => b.stage === 'larva').length, pupae: s.brood.filter(b => b.stage === 'pupa').length,
    births: s.acc.births, deaths: s.acc.deaths, laid: s.acc.laid, eaten: s.acc.eaten,
    protein: s.stores.protein, carb: s.stores.carb, seed: s.stores.seed, water: s.stores.water,
    temp: s.chambers.reduce((a, c) => a + c.temp, 0) / n, hum: s.chambers.reduce((a, c) => a + c.hum, 0) / n,
  });
  s.acc.births = s.acc.deaths = s.acc.laid = s.acc.eaten = 0;
  if (s.samples.length > 8000) s.samples.splice(0, 1000); // ≈ 5 años a 4 muestras/día
}

export type Command =
  | { type: 'feed'; food: string } | { type: 'refill' } | { type: 'clean' } | { type: 'removeFood'; id: number }
  | { type: 'expand' } | { type: 'mist'; chamber: string } | { type: 'controls'; patch: Partial<Controls> }
  | { type: 'relocate'; to: HabitatId } | { type: 'spawn'; kind: string } | { type: 'decor'; dtype: DecorType; x: number; y: number } | { type: 'removeDecor'; id: number }
  | { type: 'rename'; name: string } | { type: 'nick'; kind: 'worker' | 'queen'; id: number; name: string; pet: boolean } | { type: 'removeIntruder'; id: number }
  | { type: 'move'; kind: 'food' | 'ant' | 'brood' | 'intruder'; id: number; x: number; y: number }
  | { type: 'speed'; speed: number } | { type: 'pause'; paused: boolean } | { type: 'offlineSpeed'; value: boolean };

export function apply(s: State, c: Command) {
  switch (c.type) {
    case 'feed': {
      const def = FOODS[c.food];
      if (!def) return;
      if (c.food === 'agua') {
        const w = s.foods.find(f => f.type === 'agua');
        if (w) { w.mg = w.initialMg = def.mg; w.age = 0; log(s, 'reserva', 'Bebedero rellenado.'); return; }
      }
      if (s.foods.length >= 12) { log(s, 'reserva', 'La zona de forrajeo está llena: retira algún alimento.'); return; }
      s.foods.push({ id: s.nextId++, type: c.food, x: 350 + rand(s) * 750, y: ARENA.y0 + 30 + rand(s) * 130, mg: def.mg, initialMg: def.mg, age: 0, found: false });
      log(s, 'forrajeo', `Has colocado en la zona de forrajeo: ${def.name} (${def.mg} mg).${inDiapause(s) ? ' La colonia está en reposo y apenas saldrá.' : ''}`);
      break;
    }
    case 'removeFood': s.foods = s.foods.filter(f => f.id !== c.id); break;
    case 'refill': s.reservoir = 100; log(s, 'ambiente', 'Depósito de hidratación rellenado.'); break;
    case 'clean': s.stores.waste *= 0.2; s.corpses = s.corpses.filter(x => x.at !== 'bas'); log(s, 'colonia', 'Has limpiado el basurero.'); break;
    case 'expand': expandNest(s); break;
    case 'mist': { const ch = s.chambers.find(x => x.id === c.chamber); if (ch) { ch.moisture = Math.min(1, ch.moisture + 0.2); log(s, 'ambiente', `Has humedecido: ${ch.name}.`); } break; }
    case 'relocate': { const err = relocate(s, c.to); if (err) log(s, 'colonia', err); break; }
    case 'spawn': {
      if (!INTRUDERS[c.kind] || c.kind === 'rival') return;
      const it = spawnIntruder(s, c.kind);
      if (!it) { log(s, 'combate', 'Hay demasiados intrusos en el terrario.'); return; }
      s.trophy.invaders++; log(s, 'combate', `Has soltado en la zona de forrajeo: ${INTRUDERS[c.kind].name}.`); break;
    }
    case 'removeIntruder': { const n = s.intruders.length; s.intruders = s.intruders.filter(i => i.id !== c.id || i.at !== 'arena'); if (s.intruders.length < n) log(s, 'combate', 'Has retirado un intruso con las pinzas.'); break; }
    case 'decor': {
      if (s.decor.length >= 24 || c.x < ARENA.x0 || c.x > ARENA.x1 || c.y < ARENA.y0 || c.y > ARENA.y1) { log(s, 'colonia', 'No se puede colocar ahí: la zona de forrajeo admite hasta 24 elementos y hay que soltarlos dentro de ella.'); return; }
      const r = { piedra: 26, rama: 40, corcho: 36, musgo: 22, planta: 26, monticulo: 30 }[c.dtype] ?? 24;
      s.decor.push({ id: s.nextId++, type: c.dtype, x: c.x, y: c.y, r: r * (0.85 + rand(s) * 0.3), rot: rand(s) * 6.28 }); break;
    }
    case 'removeDecor': s.decor = s.decor.filter(d => d.id !== c.id); break;
    case 'rename': s.name = c.name.trim().slice(0, 40) || s.name; break;
    case 'nick': { const a = c.kind === 'queen' ? s.queens.find(q => q.id === c.id) : s.workers.find(w => w.id === c.id); if (a) { a.nick = c.name.trim().slice(0, 24) || undefined; a.pet = c.pet; } break; }
    case 'move': moveThing(s, c); break;
    case 'controls': Object.assign(s.controls, c.patch); break;
    case 'speed': if (SPEEDS.includes(c.speed)) { s.speed = c.speed; s.paused = false; } break;
    case 'pause': s.paused = c.paused; break;
    case 'offlineSpeed': s.offlineUsesSpeed = c.value; break;
  }
}
/** Segundos simulados correspondientes a un intervalo real sin la página abierta. */
export function offlineSeconds(s: State, now: number): number {
  if (s.paused) return 0;
  return Math.max(0, (now - s.savedAt) / 1000) * (s.offlineUsesSpeed ? s.speed : 1);
}
export { DAY, HOUR };

function chamberAt(s: State, x: number, y: number) {
  return s.chambers.find(c => ((x - c.x) / c.rx) ** 2 + ((y - c.y) / c.ry) ** 2 <= 1);
}
/** Pinzas: coloca algo en otro lugar. Solo se admite dentro de la zona de forrajeo o de una cámara. */
function moveThing(s: State, c: Extract<Command, { type: 'move' }>) {
  const inArena = c.x >= ARENA.x0 && c.x <= ARENA.x1 && c.y >= ARENA.y0 && c.y <= ARENA.y1, ch = chamberAt(s, c.x, c.y);
  if (!inArena && !ch) { log(s, 'colonia', 'Las pinzas solo pueden soltar dentro de la zona de forrajeo o de una cámara.'); return; }
  const at = inArena ? 'arena' : ch!.id;
  if (c.kind === 'food') { const f = s.foods.find(f => f.id === c.id); if (f && inArena) { f.x = c.x; f.y = c.y; } else if (f) log(s, 'forrajeo', 'El alimento solo puede colocarse en la zona de forrajeo.'); return; }
  if (c.kind === 'brood') { const b = s.brood.find(b => b.id === c.id); if (b && ch && ch.kind !== 'basurero' && ch.kind !== 'entrada') { b.chamber = ch.id; b.carriedBy = null; log(s, 'colonia', `Has trasladado una cría (#${b.id}) a: ${ch.name}.`); } else if (b) log(s, 'colonia', 'La cría solo puede ir a una cámara que no sea basurero ni entrada.'); return; }
  if (c.kind === 'intruder') { const it = s.intruders.find(i => i.id === c.id); if (it && it.type !== 'rival' && inArena) { it.x = it.tx = c.x; it.y = it.ty = c.y; it.at = 'arena'; it.path = []; } return; }
  const w = s.workers.find(w => w.id === c.id);
  if (!w) return;
  w.at = at; w.path = []; w.fight = null; w.x = w.tx = c.x; w.y = w.ty = c.y; w.pause = 0;
  if (w.haul) { const b = s.brood.find(b => b.id === w.haul); if (b) b.carriedBy = null; w.haul = null; }
  if (w.nick || w.pet) log(s, 'colonia', `Has movido con las pinzas a ${w.nick ?? 'la obrera #' + w.id}.`);
  void pointIn; void HABITATS;
}
