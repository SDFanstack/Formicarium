import type { LogEvent, State } from './types';
export function log(s: State, kind: LogEvent['kind'], msg: string) {
  s.events.push({ t: s.founded + s.t, kind, msg });
  if (s.events.length > 2000) s.events.splice(0, s.events.length - 2000);
}
/** Registra solo al cambiar de estado, para no repetir avisos. */
export function alertOnce(s: State, key: string, active: boolean, kind: LogEvent['kind'], msg: string) {
  if (active && !s.flags[key]) log(s, kind, msg);
  s.flags[key] = active;
}
