import { SPECIES } from '../data/species';
import { upgrade } from '../sim/upgrade';
import type { State } from '../sim/types';
export interface Save { v: 2; cols: State[]; active: number }
const DB = 'formicarium', STORE = 'saves';
export type Slot = 'actual' | 'copia_hora' | 'copia_dia';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((res, rej) => {
    const t = db.transaction(STORE, mode), r = f(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(r.result); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
/** Comprueba estructura e identificadores únicos antes de aceptar una partida. */
export function validate(x: unknown): State {
  if (!x || typeof x !== 'object') throw new Error('No es una partida de FORMICARIUM compatible.');
  const s = upgrade(x as State);
  if (!s || s.version !== 1 || !SPECIES[s.species]) throw new Error('No es una partida de FORMICARIUM compatible.');
  for (const k of ['queens', 'workers', 'brood', 'chambers', 'foods', 'events', 'samples', 'corpses', 'pheromone'] as const)
    if (!Array.isArray(s[k])) throw new Error('Partida dañada: falta ' + k);
  if (![s.t, s.founded, s.savedAt, s.nextId, s.rng].every(Number.isFinite) || !s.stores || !s.controls || !s.acc || !s.totals || !s.chambers.length) throw new Error('Partida dañada: valores no válidos.');
  const ids = [...s.queens, ...s.workers, ...s.brood].map(i => i.id);
  if (new Set(ids).size !== ids.length) throw new Error('Partida dañada: identificadores duplicados.');
  return s;
}
export const put = (slot: Slot | 'ilegible', s: unknown) => tx('readwrite', o => o.put(s, slot));
export const clearAll = () => tx('readwrite', o => o.clear());
/** Devuelve la copia válida más reciente. Nunca borra datos ilegibles. */
export async function load(): Promise<{ save: Save | null; recovered: Slot | null; broken: boolean }> {
  let broken = false;
  for (const slot of ['actual', 'copia_hora', 'copia_dia'] as Slot[]) {
    const raw = await tx('readonly', o => o.get(slot));
    if (!raw) continue;
    try { return { save: validateSave(raw), recovered: broken ? slot : null, broken }; }
    catch { broken = true; await put('ilegible', raw); }
  }
  return { save: null, recovered: null, broken };
}

/** Acepta una colección (v2) o una colonia suelta de versiones anteriores. */
export function validateSave(x: unknown): Save {
  const r = x as Partial<Save>;
  if (r && r.v === 2 && Array.isArray(r.cols) && r.cols.length) {
    const cols = r.cols.map(validate), uids = new Set<number>();
    for (const c of cols) { while (uids.has(c.uid)) c.uid++; uids.add(c.uid); }
    return { v: 2, cols, active: Math.min(Math.max(0, r.active ?? 0), cols.length - 1) };
  }
  return { v: 2, cols: [validate(x)], active: 0 };
}
