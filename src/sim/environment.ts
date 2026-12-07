import { SPECIES } from '../data/species';
import { HABITATS } from '../data/habitats';
import { isAnnex } from './world';
import type { State } from './types';
export const DAY = 86400_000, HOUR = 3600_000;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const simDate = (s: State) => new Date(s.founded + s.t);
export const seasonDate = (s: State) => new Date(s.founded + s.t + s.seasonOffset);
export function inDiapause(s: State): boolean {
  if (!s.controls.followDiapause) return false;
  const { startMonth, endMonth } = SPECIES[s.species].diapause;
  const m = seasonDate(s).getMonth() + 1;
  return startMonth > endMonth ? m >= startMonth || m <= endMonth : m >= startMonth && m <= endMonth;
}
export function daylight(s: State): number {
  const d = simDate(s), h = d.getHours() + d.getMinutes() / 60;
  return clamp(Math.sin(((h - 7) / 13) * Math.PI) * 1.4);
}
export function ambientTemp(s: State): number {
  const d = simDate(s), h = d.getHours() + d.getMinutes() / 60;
  const base = inDiapause(s) ? SPECIES[s.species].diapause.temp : s.controls.roomTemp;
  return base + Math.cos(((h - 16) / 24) * Math.PI * 2) * s.controls.dailySwing / 2;
}
/** Modelo por cámara: inercia térmica, calefactor lateral, evaporación, capilaridad y ventilación. */
export function stepEnvironment(s: State, dt: number) {
  const hours = dt / 3600, amb = ambientTemp(s), c0 = s.controls, dia = inDiapause(s), hab = HABITATS[s.habitat];
  const k = (rate: number) => 1 - Math.exp(-rate * hours), kt = (rate: number) => k(rate / hab.thermal);
  const occupancy = new Map<string, number>();
  for (const w of s.workers) occupancy.set(w.at, (occupancy.get(w.at) ?? 0) + 1);
  for (const c of s.chambers) {
    // calefacción (apagada en reposo invernal) más intensa a la derecha; la profundidad amortigua
    const heat = dia || isAnnex(c.id) ? 0 : c0.heater * clamp((c.x - 100) / 1000);
    const target = amb + heat - clamp((c.y - 250) / 500) * 1.2;
    c.temp += (target - c.temp) * kt(0.5 + c0.ventilation * 0.5);
    const wicks = c.kind === 'humeda' ? 1 : c.kind === 'entrada' || c.kind === 'basurero' ? 0 : hab.wick;
    if (wicks > 0 && s.reservoir > 0) {
      const add = (0.9 - c.moisture) * k(0.25) * wicks;
      if (add > 0) { c.moisture += add; s.reservoir = Math.max(0, s.reservoir - add * 4 * hab.drain); }
    }
    for (const id of c.links) {
      const o = s.chambers.find(x => x.id === id);
      if (o) { const f = (o.moisture - c.moisture) * k(0.06); c.moisture += f; o.moisture -= f; }
    }
    const evap = 0.002 * (0.3 + c0.ventilation) * Math.max(0.2, c.temp / 22) * (1 - c0.roomHum / 120);
    c.moisture = clamp(c.moisture - evap * hours * c.moisture * 2);
    const targetHum = (30 + c.moisture * 55) * (1 - c0.ventilation * 0.35) + c0.roomHum * c0.ventilation * 0.35;
    c.hum += (targetHum - c.hum) * k(1.5);
    const load = (occupancy.get(c.id) ?? 0) / (hab.capacity * 0.4) + (c.kind === 'basurero' ? s.stores.waste / 600 : 0);
    c.air += (clamp(1 - load * (1.2 - c0.ventilation)) - c.air) * k(1);
  }
}
