import { rand } from './rng';
import { CELL, GH, GW, pointIn, setWaypoint } from './world';
import type { Mobile, State } from './types';
export const cell = (x: number, y: number) => {
  const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
  return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i;
};
/** Avanza hacia el punto de paso actual; devuelve true al llegar sin más ruta. */
export function move(s: State, m: Mobile, speed: number, dt: number): boolean {
  const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy), step = speed * dt;
  if (d <= step || d < 0.5) {
    m.x = m.tx; m.y = m.ty;
    if (m.path.length) { m.at = m.path.shift()!; if (m.path.length) setWaypoint(s, m, () => rand(s)); return false; }
    return true;
  }
  m.heading = Math.atan2(dy, dx); m.x += dx / d * step; m.y += dy / d * step;
  return false;
}
export function wander(s: State, m: Mobile, dt: number, restlessness: number) {
  const c = s.chambers.find(c => c.id === m.at);
  if (!c) return;
  m.pause -= dt;
  if (m.pause <= 0) { const p = pointIn(c, () => rand(s)); m.tx = p.x; m.ty = p.y; m.pause = (3 + rand(s) * 20) / restlessness; }
}
