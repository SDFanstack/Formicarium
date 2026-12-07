/** Web Worker: único propietario de las partidas. La interfaz solo envía órdenes y recibe instantáneas de la colonia activa. */
import { clearAll, load, put, validate, validateSave, type Save } from '../persist/db';
import { activityLevel } from './biology';
import { alarmMap } from './combat';
import { createGame, type NewGame } from './create';
import { advance, apply, offlineSeconds, sample, type Command } from './engine';
import { daylight, inDiapause } from './environment';
import { linkColonies, stepLinks, unlink } from './links';
import { log } from './log';
import type { State } from './types';

export type ToWorker =
  | { type: 'init' } | { type: 'new'; options: NewGame } | { type: 'add'; options: NewGame } | { type: 'command'; command: Command }
  | { type: 'switch'; index: number } | { type: 'remove'; index: number } | { type: 'link'; a: number; b: number } | { type: 'unlink'; uid: number }
  | { type: 'save' } | { type: 'export' } | { type: 'import'; json: string } | { type: 'reset' };

let cols: State[] = [], active = 0, last = Date.now(), lastSave = 0, hourly = 0, daily = 0, busy = false, lastSnap = 0, histKey = '';
const pending = new Map<number, number>();
let s: State | null = null;
const sync = () => { s = cols[active] ?? null; };
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
const record = (): Save => ({ v: 2, cols, active });

async function save() {
  if (!cols.length || busy) return;
  for (const c of cols) c.savedAt = last; // instante real hasta el que está simulada cada partida
  try {
    const now = Date.now();
    await put('actual', record()); lastSave = now;
    if (now - hourly > 3600_000) { await put('copia_hora', record()); hourly = now; }
    if (now - daily > 86400_000) { await put('copia_dia', record()); daily = now; }
    post({ type: 'saved', at: now });
  } catch (e) { post({ type: 'error', msg: 'No se pudo guardar: ' + (e as Error).message + '. Exporta la partida a un archivo.' }); }
}
function snapshot() {
  if (!s) return;
  lastSnap = Date.now();
  const key = s.uid + ':' + s.events.length + ':' + s.events[s.events.length - 1]?.t + ':' + s.samples.length;
  const history = key === histKey ? null : { events: s.events, samples: s.samples };
  histKey = key;
  const colonies = cols.map((c, i) => ({ i, uid: c.uid, name: c.name, species: c.species, habitat: c.habitat, workers: c.workers.length, queens: c.queens.length, link: c.link, intruders: c.intruders.length, migrating: !!c.migration }));
  post({ type: 'state', state: { ...s, events: [], samples: [] }, history, colonies, active, derived: { daylight: daylight(s), diapause: inDiapause(s), activity: activityLevel(s), alarm: Object.fromEntries(alarmMap(s)) } });
}
/** Simula el tiempo transcurrido sin la página, en bloques para informar del progreso. */
async function resume() {
  if (!cols.length) return;
  const now = Date.now(); last = now;
  busy = true;
  const before = cols.map(c => ({ b: c.totals.births, d: c.totals.deaths, l: c.totals.laid }));
  let report = 0;
  for (let k = 0; k < cols.length; k++) {
    const c = cols[k], total = offlineSeconds(c, now);
    let done = 0;
    while (done < total) {
      const chunk = Math.min(12 * 3600, total - done);
      advance(c, chunk, false); done += chunk;
      if (total > 86400) { post({ type: 'progress', fraction: (k + done / total) / cols.length }); await new Promise(r => setTimeout(r)); }
    }
    if (k === active) report = total;
    c.savedAt = now;
  }
  stepLinks(cols, 0);
  busy = false;
  if (report > 300 && s) post({ type: 'report', seconds: report, births: s.totals.births - before[active].b, deaths: s.totals.deaths - before[active].d, laid: s.totals.laid - before[active].l });
  await save(); snapshot();
}
async function loop() {
  if (!cols.length || busy) return;
  const now = Date.now(), real = Math.max(0, (now - last) / 1000);
  if (real > 30) { for (const c of cols) c.savedAt = last; await resume(); return; } // equipo suspendido o pestaña congelada
  last = now;
  cols.forEach((c, i) => {
    if (c.paused) return;
    const sec = real * c.speed;
    if (i === active || c.link) advance(c, sec, true, Math.min(6, Math.max(1, c.speed / 10)), c.speed > 10 ? performance.now() + 55 : Infinity);
    else { const p = (pending.get(c.uid) ?? 0) + sec; if (p >= 180) { advance(c, p, false); pending.set(c.uid, 0); } else pending.set(c.uid, p); } // las no observadas avanzan en modo estadístico
  });
  const linked = cols.filter(c => c.link); if (linked.length) stepLinks(cols, real * (s?.speed ?? 1));
  if (now - lastSave > 10_000) await save();
  if (s && now - lastSnap >= Math.min(500, 90 + s.workers.length / 5)) snapshot();
}
const uniqueUid = (want: number) => { let u = want; while (cols.some(c => c.uid === u)) u++; return u; };
self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      histKey = '';
      const r = await load();
      if (r.recovered) post({ type: 'error', msg: 'La partida principal estaba dañada; se ha recuperado la copia «' + r.recovered + '».' });
      else if (r.broken) post({ type: 'error', msg: 'La partida guardada no se puede leer. Se conserva en el almacén «ilegible».' });
      if (r.save) { cols = r.save.cols; active = r.save.active; sync(); await resume(); } else post({ type: 'empty' });
      setInterval(loop, 100);
    } else if (m.type === 'new') {
      cols = [createGame(m.options)]; active = 0; sync(); sample(s!); last = Date.now(); hourly = daily = 0; await save(); snapshot();
    } else if (m.type === 'add' && !busy) {
      const c = createGame({ ...m.options, uid: uniqueUid(((m.options.seed ?? Date.now()) % 1_000_000) + 1) }); sample(c);
      cols.push(c); active = cols.length - 1; histKey = ''; sync(); await save(); snapshot();
    } else if (m.type === 'switch' && !busy && cols[m.index]) {
      active = m.index; histKey = ''; sync(); await save(); snapshot();
    } else if (m.type === 'remove' && !busy && cols.length > 1 && cols[m.index]) {
      const gone = cols[m.index]; if (gone.link) unlink(cols, gone.uid);
      cols.splice(m.index, 1); active = Math.min(active > m.index ? active - 1 : active, cols.length - 1); histKey = ''; sync(); await save(); snapshot();
    } else if (m.type === 'link' && !busy) {
      const a = cols.find(c => c.uid === m.a), b = cols.find(c => c.uid === m.b);
      const err = a && b ? linkColonies(a, b) : 'Colonia no encontrada.';
      if (err) { if (s) log(s, 'combate', err); }
      await save(); snapshot();
    } else if (m.type === 'unlink' && !busy) { unlink(cols, m.uid); await save(); snapshot(); }
    else if (m.type === 'command' && s && !busy) { apply(s, m.command); await save(); snapshot(); }
    else if (m.type === 'save') await save();
    else if (m.type === 'export' && cols.length) post({ type: 'export', json: JSON.stringify(record()), name: cols.length > 1 ? 'colecion' : s!.name });
    else if (m.type === 'import' && !busy) {
      const raw = JSON.parse(m.json) as { v?: number };
      if (cols.length) await put('copia_dia', record()); // copia de lo sustituido o ampliado
      if (raw && raw.v === 2) { const sv = validateSave(raw); cols = sv.cols; active = sv.active; }
      else { const c = validate(raw); c.uid = uniqueUid(c.uid); cols.push(c); active = cols.length - 1; }
      sync(); hourly = daily = Date.now(); histKey = ''; await resume();
    } else if (m.type === 'reset' && !busy) { cols = []; s = null; await clearAll(); post({ type: 'empty' }); }
  } catch (err) { busy = false; post({ type: 'error', msg: (err as Error).message }); }
};
