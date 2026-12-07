import { FOODS } from '../data/foods';
import { SPECIES } from '../data/species';
import { log } from './log';
import type { FoodItem, Resource, State, Worker } from './types';

export function acceptance(s: State, type: string): number {
  const f = FOODS[type], sp = SPECIES[s.species];
  if (f.cat === 'Semillas') return sp.granivore ? 1 : 0;
  if (f.cat === 'Carbohidratos') return sp.granivore ? 0.15 : 1;
  if (f.cat === 'Agua') return 1;
  return type === 'gelatina' && sp.granivore ? 0.3 : 0.95;
}
export const resourceOf = (type: string): Resource => {
  const c = FOODS[type].cat;
  return c === 'Semillas' ? 'seed' : c === 'Carbohidratos' ? 'carb' : c === 'Agua' ? 'water' : 'protein';
};
export function storeCapacity(s: State, k: Resource): number {
  const n = s.workers.length;
  if (k === 'seed') return 200 + s.chambers.filter(c => c.kind === 'granero').length * 4000;
  // líquidos y proteína: se guardan en el buche de las obreras y en las larvas
  return 20 + n * (k === 'carb' ? 2 : 1);
}
export const wants = (s: State, type: string) => acceptance(s, type) > 0 && s.stores[resourceOf(type)] < storeCapacity(s, resourceOf(type));
/** La obrera toma un fragmento físico del alimento; la cantidad depende de su tamaño. */
export function collect(s: State, w: Worker, f: FoodItem, trips = 1) {
  if (w.carry || !wants(s, f.type)) return;
  const mg = Math.min(f.mg, (w.mm / 5) ** 2 * 1.5 * trips * acceptance(s, f.type));
  if (mg <= 0) return;
  f.mg -= mg; w.carry = { kind: resourceOf(f.type), mg, food: f.type }; w.memory = { x: f.x, y: f.y };
  if (f.mg <= 0.05) {
    s.foods = s.foods.filter(x => x !== f);
    log(s, 'forrajeo', `Se ha agotado: ${FOODS[f.type].name}.`);
    if (FOODS[f.type].cat === 'Proteínas') s.stores.waste += f.initialMg * 0.05;
  }
}
export function deliver(s: State, w: Worker) {
  const c = w.carry; if (!c) return;
  const def = FOODS[c.food];
  if (c.kind === 'seed') s.stores.seed += c.mg;
  else if (c.kind === 'water') s.stores.water += c.mg;
  else {
    // el alimento fresco se asimila en materia útil (proteína/azúcar) y agua
    s.stores.protein += c.mg * def.protein * 2; s.stores.carb += c.mg * (def.carb + def.fat) * 2; s.stores.water += c.mg * def.water * 0.5;
  }
  w.carry = null; w.trips++;
}
