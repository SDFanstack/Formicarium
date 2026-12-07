import { gauss, rand } from './rng';
import type { Genome, State } from './types';
const clamp = (v: number) => Math.max(0.7, Math.min(1.3, v));
export const founderGenome = (s: State): Genome => ({ size: clamp(1 + gauss(s, 0.06)), speed: clamp(1 + gauss(s, 0.06)), longevity: clamp(1 + gauss(s, 0.06)), threshold: clamp(1 + gauss(s, 0.12)) });
/** Haplodiploidía simplificada: hembra = mezcla madre/padre; macho (sin fecundar) = solo madre. */
export function inherit(s: State, mother: Genome, father: Genome | null): Genome {
  const g = {} as Genome;
  for (const k of ['size', 'speed', 'longevity', 'threshold'] as const) {
    const base = father ? (rand(s) < 0.5 ? mother[k] : (mother[k] + father[k]) / 2) : mother[k];
    g[k] = clamp(base + gauss(s, 0.03));
  }
  return g;
}
