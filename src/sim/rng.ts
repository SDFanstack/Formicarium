import type { State } from './types';
/** mulberry32 con el estado guardado en la partida: misma partida + mismos pasos = mismo resultado. */
export function rand(s: State): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const gauss = (s: State, sd: number) => (rand(s) + rand(s) + rand(s) - 1.5) * 2 * sd;
