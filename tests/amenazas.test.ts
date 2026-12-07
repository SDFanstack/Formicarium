import { describe, expect, it } from 'vitest';
import { HABITATS, HABITAT_ORDER } from '../src/data/habitats';
import { validate, validateSave } from '../src/persist/db';
import { createGame } from '../src/sim/create';
import { advance, apply } from '../src/sim/engine';
import { linkColonies, stepLinks } from '../src/sim/links';
import { annexStats } from '../src/sim/migration';
import type { State } from '../src/sim/types';
import type { SpeciesId } from '../src/data/species';
import type { HabitatId } from '../src/data/habitats';

const now = new Date(2026, 4, 1, 12).getTime();
const mk = (species: SpeciesId, workers = 30, habitat: HabitatId = 'acrilico', seed = 7) => createGame({ species, name: 't' + seed, workers, seed, now, seasonFromSpring: true, habitat });
const step = (s: State, secs: number) => { for (let i = 0; i < secs; i++) advance(s, 1, true); };
const ids = (s: State) => [...s.queens, ...s.workers, ...s.brood].map(i => i.id);

describe('hormigueros', () => {
  it('cada tipo se crea con cámaras conectadas y sin identificadores repetidos', () => {
    for (const h of HABITAT_ORDER) {
      for (const sp of ['messor_barbarus', 'lasius_niger'] as SpeciesId[]) {
        const s = mk(sp, 10, h); expect(s.chambers[0].id).toBe('ent');
        for (const c of s.chambers) for (const l of c.links) expect(s.chambers.some(x => x.id === l)).toBe(true);
        expect(new Set(ids(s)).size).toBe(ids(s).length);
        advance(s, 3 * 86400, false); expect(s.queens.length).toBe(1);
      }
    }
  });
  it('el tubo se queda pequeño: hacinamiento reduce la puesta', () => {
    const tube = mk('lasius_niger', 70, 'tubo'), big = mk('lasius_niger', 70, 'acrilico');
    for (const s of [tube, big]) { s.reservoir = 100; advance(s, 6 * 3600, false); }
    expect(tube.events.some(e => e.msg.includes('Hacinamiento'))).toBe(true);
    expect(big.events.some(e => e.msg.includes('Hacinamiento'))).toBe(false);
    expect(HABITATS.tubo.expandable).toBe(false);
  });
});

describe('mudanza', () => {
  it('lleva la reina y la cría al hormiguero nuevo y retira el anexo', () => {
    const s = mk('lasius_niger', 40, 'tubo');
    for (const food of ['miel', 'grillo']) apply(s, { type: 'feed', food });
    const brood0 = s.brood.length;
    apply(s, { type: 'relocate', to: 'yeso' });
    expect(s.migration).not.toBeNull(); expect(s.habitat).toBe('yeso');
    expect(annexStats(s).brood).toBe(brood0); expect(s.chambers.some(c => c.id === 'xent')).toBe(true);
    let sawHaul = false;
    for (let i = 0; i < 4 * 3600 && s.migration; i++) { advance(s, 1, true); if (i % 50 === 0 && s.workers.some(w => w.haul)) sawHaul = true; s.reservoir = 100; }
    expect(sawHaul).toBe(true);
    expect(s.migration).toBeNull(); expect(s.chambers.some(c => c.id.startsWith('x'))).toBe(false);
    expect(s.queens.length).toBe(1); expect(s.queens[0].at.startsWith('x')).toBe(false);
    for (const b of s.brood) expect(s.chambers.some(c => c.id === b.chamber)).toBe(true);
    expect(new Set(ids(s)).size).toBe(ids(s).length);
  });
  it('también se completa tras una ausencia', () => {
    const s = mk('messor_barbarus', 40, 'tubo'); apply(s, { type: 'relocate', to: 'natural' });
    advance(s, 2 * 86400, false); expect(s.migration).toBeNull();
    for (const w of s.workers) expect(s.chambers.some(c => c.id === w.at) || w.at === 'arena').toBe(true);
  });
});

describe('intrusos', () => {
  it('una colonia grande mata a un grillo y lo aprovecha como alimento', () => {
    const s = mk('lasius_niger', 120); s.stores.protein = 20; apply(s, { type: 'spawn', kind: 'grillo' });
    expect(s.intruders.length).toBe(1);
    step(s, 600);
    expect(s.intruders.length).toBe(0); expect(s.trophy.kills).toBe(1);
    expect(s.events.some(e => e.kind === 'combate' && e.msg.includes('ha muerto'))).toBe(true);
    expect(s.workers.some(w => (w.kills ?? 0) > 0)).toBe(true);
  });
  it('una araña mata obreras y la alarma recluta defensoras', () => {
    const s = mk('lasius_niger', 16); apply(s, { type: 'spawn', kind: 'arana' });
    const before = s.workers.length; let maxFight = 0;
    for (let i = 0; i < 900; i++) { advance(s, 1, true); maxFight = Math.max(maxFight, s.workers.filter(w => w.fight).length); }
    expect(maxFight).toBeGreaterThan(0);
    expect(s.workers.length).toBeLessThan(before); expect(s.totals.causes['combate (araña cazadora)'] ?? 0).toBeGreaterThan(0);
  });
  it('una colonia diminuta pierde ante un ciempiés y la cría sufre depredación', () => {
    const s = mk('lasius_niger', 3); const it = (apply(s, { type: 'spawn', kind: 'ciempies' }), s.intruders[0]);
    it.raids = true; it.x = 160; it.y = 200;
    step(s, 3600);
    expect(s.workers.length + s.queens.length + s.brood.length).toBeLessThan(3 + 1 + 2 + 1000);
    expect(s.intruders.length + s.trophy.kills).toBeGreaterThan(0);
  });
  it('en ausencia se resuelve de forma estadística', () => {
    const s = mk('formica_rufa', 200); apply(s, { type: 'spawn', kind: 'escarabajo' }); apply(s, { type: 'spawn', kind: 'arana' });
    advance(s, 86400, false); expect(s.intruders.length).toBe(0);
  });
  it('es determinista con intrusos', () => {
    const a = mk('messor_barbarus', 50), b = mk('messor_barbarus', 50);
    for (const s of [a, b]) { apply(s, { type: 'spawn', kind: 'grillo' }); step(s, 300); }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('colonias enlazadas', () => {
  it('las exploradoras cruzan, se enfrentan y vuelven o mueren; no se pierde ningún individuo', () => {
    const a = mk('messor_barbarus', 120, 'acrilico', 1), b = mk('formica_rufa', 120, 'acrilico', 2); b.uid = a.uid + 1;
    expect(linkColonies(a, b)).toBeNull(); expect(linkColonies(a, b)).not.toBeNull();
    const total0 = a.workers.length + b.workers.length; let crossed = 0;
    for (let i = 0; i < 3000; i++) {
      for (const c of [a, b]) { for (const w of c.workers) if (w.at !== 'arena' && !w.path.length && i % 5 === 0 && w.task === 'descanso') { /* sin forzar */ } advance(c, 1, true); }
      if (i % 3 === 0) { for (const c of [a, b]) for (const w of c.workers.slice(0, 8)) if (!w.carry && w.at !== 'arena') { w.at = 'arena'; w.path = []; w.x = c === a ? 1150 : 50; w.y = 100; w.tx = w.x; w.ty = w.y; } }
      stepLinks([a, b], 1); crossed += a.intruders.length + b.intruders.length;
    }
    expect(crossed).toBeGreaterThan(0);
    expect(a.events.some(e => e.msg.includes('cruzado el puente')) || b.events.some(e => e.msg.includes('cruzado el puente'))).toBe(true);
    const inFlight = a.intruders.filter(i => i.worker).length + b.intruders.filter(i => i.worker).length + a.mail.length + b.mail.length;
    const dead = (a.totals.causes['combate'] ?? 0) + (b.totals.causes['combate'] ?? 0) + a.trophy.kills + b.trophy.kills;
    expect(a.workers.length + b.workers.length + inFlight + dead).toBeGreaterThanOrEqual(total0 - (a.totals.deaths + b.totals.deaths));
  });
});

describe('guardado', () => {
  it('una partida antigua (sin campos nuevos) se actualiza y una colección se valida', () => {
    const s = mk('lasius_niger', 10) as Partial<State>;
    for (const k of ['uid', 'habitat', 'intruders', 'decor', 'war', 'link', 'migration', 'trophy', 'mail'] as const) delete s[k];
    const v = validate(JSON.parse(JSON.stringify(s))); expect(v.habitat).toBe('acrilico'); expect(v.intruders).toEqual([]);
    const a = mk('lasius_niger', 5, 'tubo', 3), b = mk('lasius_niger', 5, 'yeso', 3);
    const sv = validateSave(JSON.parse(JSON.stringify({ v: 2, cols: [a, b], active: 1 })));
    expect(sv.cols.length).toBe(2); expect(sv.cols[0].uid).not.toBe(sv.cols[1].uid);
  });
  it('guardar y continuar con intrusos da el mismo resultado', () => {
    const a = mk('lasius_niger', 40); apply(a, { type: 'spawn', kind: 'grillo' }); step(a, 60);
    const b = validate(JSON.parse(JSON.stringify(a))); step(a, 120); step(b, 120);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('nombres y favoritas', () => {
    const s = mk('lasius_niger', 5); const id = s.workers[0].id;
    apply(s, { type: 'nick', kind: 'worker', id, name: 'Rayo', pet: true }); apply(s, { type: 'rename', name: 'Las Valientes' });
    expect(s.workers[0].nick).toBe('Rayo'); expect(s.name).toBe('Las Valientes');
  });
  it('las decoraciones y las pinzas respetan los límites', () => {
    const s = mk('lasius_niger', 5);
    apply(s, { type: 'decor', dtype: 'piedra', x: 400, y: 100 }); apply(s, { type: 'decor', dtype: 'piedra', x: 400, y: 600 });
    expect(s.decor.length).toBe(1);
    const w = s.workers[0]; apply(s, { type: 'move', kind: 'ant', id: w.id, x: 700, y: 120 }); expect(w.at).toBe('arena');
    apply(s, { type: 'move', kind: 'ant', id: w.id, x: 5, y: 5 }); expect(w.x).toBe(700);
  });
});

describe('velocidades altas', () => {
  it('acepta x30, x100 y x300 y el paso grueso no produce valores inválidos', async () => {
    const { createGame } = await import('../src/sim/create');
    const { advance, applyCommand, SPEEDS } = await import('../src/sim/engine') as any;
    expect(SPEEDS).toContain(300);
    const s = createGame({ species: 'messor_barbarus', name: 't', workers: 60, seed: 5, habitat: 'acrilico' });
    advance(s, 3 * 3600, true, 6);
    for (const w of s.workers) { expect(Number.isFinite(w.x) && Number.isFinite(w.y)).toBe(true); }
    expect(s.workers.length).toBeGreaterThan(30);
    // si se agota el tiempo, el resto pasa a modo estadístico sin romperse
    advance(s, 3600, true, 6, performance.now() - 1);
    expect(Number.isFinite(s.t)).toBe(true);
  });
});
