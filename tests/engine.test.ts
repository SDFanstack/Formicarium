import { describe, expect, it } from 'vitest';
import { SPECIES, type SpeciesId } from '../src/data/species';
import { validate } from '../src/persist/db';
import { devRate } from '../src/sim/biology';
import { createGame } from '../src/sim/create';
import { advance, apply, offlineSeconds, DAY } from '../src/sim/engine';

const now = new Date(2026, 4, 1, 12).getTime();
const mk = (species: SpeciesId, workers = 20) => createGame({ species, name: 't', workers, seed: 42, now, seasonFromSpring: true });
const keep = (s: ReturnType<typeof mk>, days: number) => {
  for (let d = 0; d < days; d++) {
    s.reservoir = 100;
    if (d % 2 === 0) for (const food of ['agua', SPECIES[s.species].granivore ? 'semillas' : 'miel', 'grillo']) apply(s, { type: 'feed', food });
    advance(s, 86400, false);
  }
};
describe('motor', () => {
  it('es determinista', () => {
    const a = mk('lasius_niger'), b = mk('lasius_niger'); keep(a, 10); keep(b, 10);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('guardar, cargar y continuar da el mismo resultado', () => {
    const a = mk('messor_barbarus'); keep(a, 5);
    const b = validate(JSON.parse(JSON.stringify(a))); keep(a, 5); keep(b, 5);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('fundación: ninguna obrera antes de completar el desarrollo', () => {
    const s = mk('lasius_niger', 0); advance(s, 35 * 86400, false);
    expect(s.workers.length).toBe(0); expect(s.brood.length).toBeGreaterThan(0);
    for (let d = 0; d < 40; d++) { if (d % 2 === 0) for (const food of ['miel', 'mosca']) apply(s, { type: 'feed', food }); advance(s, 86400, false); }
    console.log('fundación: obreras a 75 días', s.workers.length);
    expect(s.workers.length).toBeGreaterThan(0);
  });
  for (const id of Object.keys(SPECIES) as SpeciesId[]) it(`${id}: colonia cuidada, 6 meses`, () => {
    const s = mk(id); const t0 = performance.now(); keep(s, 180);
    console.log(id, 'ms', Math.round(performance.now() - t0), 'obreras', s.workers.length, 'prole', s.brood.length, 'puestos', s.totals.laid, 'nacidas', s.totals.births, JSON.stringify(s.totals.causes), JSON.stringify(Object.fromEntries(Object.entries(s.stores).map(([k, v]) => [k, Math.round(v)]))), 'hum', s.chambers.map(c => Math.round(c.hum)).join(','));
    expect(s.queens.length).toBe(1); expect(s.workers.length).toBeGreaterThan(20);
    validate(s);
    expect(Math.abs(s.t - 180 * DAY)).toBeLessThan(1000);
  }, 120000);
  it('sin agua la colonia sufre deshidratación', () => {
    const s = mk('lasius_niger'); s.reservoir = 0; s.stores.water = 0; advance(s, 20 * 86400, false);
    expect(s.totals.causes['deshidratación']).toBeGreaterThan(0);
  });
  it('el frío detiene el desarrollo', () => expect(devRate('lasius_niger', 8)).toBe(0));
  it('forrajeo detallado: la comida se transporta físicamente', () => {
    const s = mk('lasius_niger', 40); s.stores.carb = 0; s.stores.protein = 0; apply(s, { type: 'feed', food: 'miel' });
    const f = s.foods[0];
    advance(s, 3600 * 3, true);
    const trips = s.workers.reduce((a, w) => a + w.trips, 0);
    console.log('viajes', trips, 'miel restante', f.mg.toFixed(1));
    expect(f.mg).toBeLessThan(140); expect(trips).toBeGreaterThan(0);
  });
  it('la ausencia respeta pausa y velocidad', () => {
    const s = mk('lasius_niger'); s.speed = 10;
    expect(offlineSeconds(s, s.savedAt + 3600_000)).toBe(3600);
    s.offlineUsesSpeed = true; expect(offlineSeconds(s, s.savedAt + 3600_000)).toBe(36000);
    s.paused = true; expect(offlineSeconds(s, s.savedAt + 3600_000)).toBe(0);
    s.paused = false; expect(offlineSeconds(s, s.savedAt - 1000)).toBe(0);
  });
});
