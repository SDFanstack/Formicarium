import type { Chamber, Mobile, State } from './types';
export const NEST_W = 1200, W = 1560, H = 760, ARENA = { x0: 30, y0: 30, x1: 1170, y1: 220 }, ENTRY = { x: 160, y: 205 };
export const PX_PER_MM = 3, CELL = 20, GW = Math.ceil(W / CELL), GH = Math.ceil(ARENA.y1 / CELL);

import { HABITATS, type HabitatId } from '../data/habitats';
export const layoutOf = (h: HabitatId) => HABITATS[h].layout;
export function makeChamber(h: HabitatId, i: number, temp: number): Chamber {
  const [id, name, kind, x, y, rx, ry, links] = layoutOf(h)[i];
  return { id, name, kind, x, y, rx, ry, links: [...links], temp, hum: kind === 'humeda' ? 65 : 52, moisture: kind === 'humeda' ? 0.7 : 0.5, air: 1 };
}
export const isAnnex = (id: string) => id.length > 1 && id[0] === 'x' && id !== 'xxx';
/** Ruta por el grafo de galerías. 'arena' conecta con la entrada. */
export function route(s: State, from: string, to: string): string[] {
  if (from === to) return [];
  const nb = (id: string) => {
    if (id === 'arena') return ['ent'];
    const out: string[] = [];
    for (const c of s.chambers) { if (c.id === id) out.push(...c.links); else if (c.links.includes(id)) out.push(c.id); }
    if (id === 'ent') out.push('arena');
    return out;
  };
  const prev = new Map<string, string>([[from, from]]), q = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const n of nb(cur)) if (!prev.has(n)) {
      prev.set(n, cur); q.push(n);
      if (n === to) { const p = [n]; let c = cur; while (c !== from) { p.unshift(c); c = prev.get(c)!; } return p; }
    }
  }
  return [];
}
export function pointIn(c: Chamber, rnd: () => number) {
  const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.85;
  return { x: c.x + Math.cos(a) * c.rx * r, y: c.y + Math.sin(a) * c.ry * r };
}
export function setWaypoint(s: State, m: Mobile, rnd: () => number) {
  const next = m.path[0] ?? m.at;
  const c = s.chambers.find(c => c.id === next);
  if (!c) { m.tx = ENTRY.x + (rnd() - 0.5) * 30; m.ty = ENTRY.y - 15; return; }
  const p = pointIn(c, rnd); m.tx = p.x; m.ty = p.y;
}
export function goTo(s: State, m: Mobile, dest: string, rnd: () => number) {
  if ((m.path.length ? m.path[m.path.length - 1] : m.at) === dest) return;
  // a mitad de galería: termina el tramo actual antes de cambiar de ruta
  m.path = m.path.length ? [m.path[0], ...route(s, m.path[0], dest)] : route(s, m.at, dest);
  setWaypoint(s, m, rnd);
}
