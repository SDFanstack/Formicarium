/** Enlace entre colonias: obreras exploradoras cruzan el puente y pueden pelear, volver heridas o morir en territorio rival. */
import { SPECIES } from '../data/species';
import { clamp } from './environment';
import { log } from './log';
import { note } from './combat';
import { rand } from './rng';
import { ARENA } from './world';
import type { Intruder, State } from './types';

export function linkColonies(a: State, b: State): string | null {
  if (a.uid === b.uid) return 'Elige dos colonias distintas.';
  if (a.link || b.link) return 'Una de las colonias ya está enlazada: desenlázala primero.';
  a.link = { uid: b.uid, side: 'e' }; b.link = { uid: a.uid, side: 'w' };
  log(a, 'combate', `Se ha tendido un puente con la colonia «${b.name}» (${SPECIES[b.species].name}). Sus obreras explorarán el territorio ajeno.`);
  log(b, 'combate', `Se ha tendido un puente con la colonia «${a.name}» (${SPECIES[a.species].name}). Sus obreras explorarán el territorio ajeno.`);
  return null;
}
export function unlink(cols: State[], uid: number) {
  const a = cols.find(c => c.uid === uid), b = cols.find(c => c.uid === a?.link?.uid);
  for (const c of [a, b]) if (c) { c.link = null; log(c, 'combate', 'Se ha retirado el puente entre colonias: las visitantes regresan a su territorio.'); for (const it of c.intruders) if (it.type === 'rival') it.state = 'regresa'; }
}
function processMail(cols: State[]) {
  for (const host of cols) {
    const mail = host.mail; host.mail = [];
    for (const m of mail) {
      const home = cols.find(c => c.uid === m.to); if (!home) continue;
      home.war = Math.min(1, home.war + (m.kind === 'dead' ? 0.12 : 0.04));
      if (m.kind === 'dead') {
        home.totals.deaths++; home.acc.deaths++; home.totals.causes['combate'] = (home.totals.causes['combate'] ?? 0) + 1; home.trophy.losses++;
        log(home, 'combate', `La obrera #${m.worker.id} no ha vuelto: murió en el territorio de «${m.by}».`);
        continue;
      }
      const w = m.worker, east = home.link?.side !== 'w';
      w.health = clamp(w.health * Math.max(0.15, m.hp)); w.kills = (w.kills ?? 0) + m.kills;
      w.at = 'arena'; w.path = []; w.fight = null; w.x = w.tx = east ? ARENA.x1 - 24 : ARENA.x0 + 24; w.y = w.ty = ARENA.y0 + 20 + rand(home) * (ARENA.y1 - ARENA.y0 - 40);
      if (m.kills && (w.pet || w.nick)) note(home, w, `Vuelve de territorio rival con ${m.kills} muerte(s) a sus espaldas.`);
      home.workers.push(w);
      log(home, 'combate', `Una obrera (#${w.id}) ha regresado del territorio de «${m.by}» con ${Math.round(m.hp * 100)} % de vida${m.kills ? ` y ${m.kills} bajas enemigas` : ''}.`);
    }
  }
}
function cross(from: State, to: State, dt: number) {
  if (!from.link || to.intruders.length >= 24) return;
  const east = from.link.side === 'e', p = clamp((0.004 + from.war * 0.03) * dt);
  const out: number[] = [];
  for (const w of from.workers) {
    if (w.at !== 'arena' || w.path.length || w.carry || w.fight || w.haul || w.caste === 'gine' || w.caste === 'macho') continue;
    if (east ? w.x < ARENA.x1 - 70 : w.x > ARENA.x0 + 70) continue;
    if (rand(from) < p) out.push(w.id);
  }
  for (const id of out) {
    const w = from.workers.find(x => x.id === id)!; from.workers = from.workers.filter(x => x.id !== id);
    const edge: 'w' | 'e' = east ? 'w' : 'e', x = edge === 'w' ? ARENA.x0 + 12 : ARENA.x1 - 12, y = w.y;
    const maxHp = Math.max(1.5, 3 * (w.mm / 4) ** 2.2 * (0.4 + 0.6 * w.health));
    const it: Intruder = { id: to.nextId++, type: 'rival', hp: maxHp, maxHp, mm: w.mm, state: 'merodea', age: 0, hit: 0, kills: 0, species: from.species, worker: w, homeUid: from.uid, edge, raids: to.war > 0.5, x, y, tx: x, ty: y, heading: edge === 'w' ? 0 : Math.PI, at: 'arena', path: [], pause: 0 };
    to.intruders.push(it); to.trophy.invaders++;
    log(to, 'combate', `Una obrera de «${from.name}» (${SPECIES[from.species].name}, ${w.mm.toFixed(1)} mm) ha cruzado el puente${it.raids ? ' y busca el nido' : ''}.`);
    log(from, 'combate', `Una obrera (#${w.id}) ha cruzado el puente hacia «${to.name}».`);
  }
}
/** Se llama tras cada avance de las colonias enlazadas. */
export function stepLinks(cols: State[], dt: number) {
  processMail(cols);
  for (const a of cols) {
    if (!a.link) continue;
    const b = cols.find(c => c.uid === a.link!.uid);
    if (!b || !b.link) { a.link = null; continue; }
    cross(a, b, dt);
  }
}
