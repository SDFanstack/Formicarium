import type { State } from './types';
/** Completa los campos añadidos en versiones posteriores para que las partidas antiguas sigan funcionando. */
export function upgrade(s: State): State {
  s.uid ??= (s.seed % 1_000_000) + 1; s.habitat ??= 'acrilico'; s.intruders ??= []; s.decor ??= []; s.war ??= 0;
  s.link ??= null; s.migration ??= null; s.trophy ??= { kills: 0, losses: 0, invaders: 0 }; s.mail ??= [];
  return s;
}
