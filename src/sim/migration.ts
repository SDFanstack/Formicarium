/** Mudanza entre hormigueros: el hormiguero antiguo pasa a ser un módulo anexo conectado al nuevo; las obreras transportan la cría. */
import { HABITATS, type HabitatId } from '../data/habitats';
import { log } from './log';
import { rand } from './rng';
import { H, isAnnex, makeChamber, pointIn } from './world';
import type { State } from './types';

const AX = 1385, AY = Math.round(H * 0.66);
export function relocate(s: State, to: HabitatId): string | null {
  if (s.migration || s.chambers.some(c => isAnnex(c.id))) return 'Ya hay una mudanza en curso.';
  if (to === s.habitat) return 'La colonia ya vive en ese hormiguero.';
  const old = s.chambers;
  const x0 = Math.min(...old.map(c => c.x - c.rx)), x1 = Math.max(...old.map(c => c.x + c.rx));
  const y0 = Math.min(...old.map(c => c.y - c.ry)), y1 = Math.max(...old.map(c => c.y + c.ry));
  const sc = Math.min(320 / (x1 - x0), 440 / (y1 - y0), 0.62), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const ids = new Set(old.map(c => c.id)), mapId = (id: string) => ids.has(id) ? 'x' + id : id;
  const mx = (x: number) => AX + (x - cx) * sc, my = (y: number) => AY + (y - cy) * sc;
  const temp = old.reduce((a, c) => a + c.temp, 0) / old.length;
  s.chambers = old.map(c => ({ ...c, id: 'x' + c.id, x: mx(c.x), y: my(c.y), rx: c.rx * sc, ry: c.ry * sc, links: c.links.map(mapId) }));
  s.chambers.find(c => c.id === 'xent')!.links.push('ent');
  const fix = (m: { x: number; y: number; tx: number; ty: number; at: string; path: string[] }) => {
    if (!ids.has(m.at) && !m.path.some(p => ids.has(p))) return;
    if (ids.has(m.at)) { m.x = mx(m.x); m.y = my(m.y); }
    m.tx = mx(m.tx); m.ty = my(m.ty); m.at = mapId(m.at); m.path = m.path.map(mapId);
  };
  s.workers.forEach(fix); s.queens.forEach(fix); s.intruders.forEach(fix);
  for (const b of s.brood) b.chamber = mapId(b.chamber);
  for (const c of s.corpses) if (ids.has(c.at)) { c.x = mx(c.x); c.y = my(c.y); c.at = mapId(c.at); }
  const from = s.habitat, h = HABITATS[to];
  s.habitat = to;
  const wanted = h.initial(false);
  h.layout.forEach((l, i) => { if (wanted.includes(l[0]) || (l[2] === 'granero' && s.stores.seed > 0)) s.chambers.push(makeChamber(to, i, temp)); });
  s.chambers.sort((a, b) => (isAnnex(a.id) ? 1 : 0) - (isAnnex(b.id) ? 1 : 0));
  s.migration = { from, start: s.t };
  log(s, 'colonia', `Comienza la mudanza al hormiguero «${h.name}». El antiguo («${HABITATS[from].name}») queda conectado como anexo mientras las obreras trasladan la cría y la reina.`);
  return null;
}
const toMain = (s: State, m: { x: number; y: number; tx: number; ty: number; at: string; path: string[] }, id = 'rei') => {
  const c = s.chambers.find(c => c.id === id) ?? s.chambers[0], p = pointIn(c, () => rand(s));
  m.at = c.id; m.path = []; m.x = m.tx = p.x; m.y = m.ty = p.y;
};
export const annexStats = (s: State) => ({
  brood: s.brood.filter(b => isAnnex(b.chamber)).length,
  queen: s.queens.some(q => isAnnex(q.at) || q.path.some(isAnnex)),
  workers: s.workers.filter(w => isAnnex(w.at) || w.path.some(isAnnex)).length,
});
export function stepMigration(s: State, dt: number, detailed: boolean) {
  const m = s.migration; if (!m) return;
  const hours = (s.t - m.start) / 3_600_000, dest = s.chambers.find(c => c.id === 'cri')?.id ?? 'rei';
  const left = s.brood.filter(b => isAnnex(b.chamber));
  if (!detailed) {
    const cap = Math.max(1, Math.ceil(s.workers.length * 0.5 * dt / 3600 * 2));
    for (const b of left.slice(0, cap)) { b.chamber = dest; b.carriedBy = null; }
    if (hours >= 4 || left.length <= cap) for (const q of s.queens) if (isAnnex(q.at)) toMain(s, q);
    if (!annexStats(s).brood && !annexStats(s).queen) for (const w of s.workers) if (isAnnex(w.at)) toMain(s, w);
  }
  if (hours > 72) { for (const b of left) { b.chamber = dest; b.carriedBy = null; } for (const q of s.queens) if (isAnnex(q.at)) toMain(s, q); for (const w of s.workers) if (isAnnex(w.at)) toMain(s, w); }
  const st = annexStats(s);
  if (!st.brood && !st.queen && !st.workers && !s.intruders.some(i => isAnnex(i.at))) {
    s.chambers = s.chambers.filter(c => !isAnnex(c.id));
    s.corpses = s.corpses.filter(c => !isAnnex(c.at));
    s.migration = null;
    log(s, 'colonia', `La mudanza ha terminado tras ${hours < 1 ? Math.round(hours * 60) + ' min' : hours.toFixed(1) + ' h'}: la colonia vive ahora en «${HABITATS[s.habitat].name}».`);
  }
}
