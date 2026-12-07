/** Tipos de hormiguero. Capacidades y propiedades de los materiales son valores orientativos del modelo (confianza: estimado). */
import type { ChamberKind } from '../sim/types';
export type HabitatId = 'tubo' | 'yeso' | 'ytong' | 'acrilico' | 'tierra' | 'natural';
export type Def = [string, string, ChamberKind, number, number, number, number, string[]];
export interface Habitat {
  id: HabitatId; name: string; desc: string;
  /** obreras que caben con comodidad antes de que aparezca hacinamiento */
  capacity: number; expandable: boolean;
  /** 0..1: cuánta humedad reparte el material a todas las cámaras desde el depósito */
  wick: number; /** consumo relativo del depósito de agua */ drain: number;
  /** 1 = inercia térmica normal; menor = cambia más rápido de temperatura */ thermal: number;
  /** opaco: oscuridad natural (no hace falta cubrirlo) */ opaque: boolean;
  initial: (granivore: boolean) => string[];
  layout: Def[];
  theme: { base: string; light: string; speck: string; wall: string };
  note: string;
}
const BASE: Def[] = [
  ['ent', 'Entrada', 'entrada', 160, 290, 55, 28, []],
  ['rei', 'Cámara real', 'reina', 330, 400, 85, 44, ['ent']],
  ['cri', 'Cámara de cría', 'cria', 570, 350, 100, 46, ['rei']],
  ['alm', 'Almacén', 'almacen', 150, 500, 85, 42, ['ent']],
  ['bas', 'Basurero', 'basurero', 1050, 310, 75, 36, ['cri']],
  ['hum', 'Cámara húmeda', 'humeda', 450, 570, 100, 46, ['rei']],
  ['gra', 'Granero', 'granero', 210, 660, 105, 46, ['alm']],
  ['cr2', 'Cría II', 'cria', 790, 450, 105, 48, ['cri']],
  ['al2', 'Almacén II', 'almacen', 720, 640, 110, 46, ['hum']],
  ['cr3', 'Cría III', 'cria', 1010, 580, 110, 52, ['cr2']],
];
/** Variante determinista del plano base: escala respecto al centro, tamaño de cámaras y desorden. */
function variant(sx: number, sy: number, rs: number, jit: number, seed: number): Def[] {
  let t = seed; const r = () => { t = (t * 16807) % 2147483647; return t / 2147483647 - 0.5; };
  return BASE.map(([id, name, kind, x, y, rx, ry, l], i) => i === 0 ? [id, name, kind, x, y, rx * rs, ry * rs, l] as Def
    : [id, name, kind, Math.round(600 + (x - 600) * sx + r() * jit), Math.round(500 + (y - 500) * sy + r() * jit), Math.round(rx * rs), Math.round(ry * rs), l] as Def);
}
const std = (g: boolean) => g ? ['ent', 'rei', 'cri', 'alm', 'bas', 'hum', 'gra'] : ['ent', 'rei', 'cri', 'alm', 'bas', 'hum'];
export const HABITATS: Record<HabitatId, Habitat> = {
  tubo: {
    id: 'tubo', name: 'Tubo de ensayo', capacity: 40, expandable: false, wick: 0, drain: 2.2, thermal: 0.7, opaque: false,
    desc: 'Inicio de toda colonia: la reina fundadora con algodón húmedo tras un tapón. Muy poco espacio: con unas decenas de obreras queda pequeño.',
    initial: () => ['ent', 'bas', 'alm', 'cri', 'rei', 'hum'],
    layout: [
      ['ent', 'Boca del tubo', 'entrada', 150, 470, 60, 56, []],
      ['bas', 'Zona de residuos', 'basurero', 285, 470, 65, 50, ['ent']],
      ['alm', 'Zona de reservas', 'almacen', 435, 470, 80, 50, ['bas']],
      ['cri', 'Zona de cría', 'cria', 615, 470, 95, 52, ['alm']],
      ['rei', 'Zona de la reina', 'reina', 795, 470, 85, 52, ['cri']],
      ['hum', 'Junto al algodón', 'humeda', 915, 470, 40, 52, ['rei']],
    ],
    theme: { base: '#2a2f33', light: '#41484d', speck: '#5b666d', wall: '#161a1d' },
    note: 'Es el recipiente de las fundaciones reales. El depósito de agua (tras el algodón) se agota antes que en otros hormigueros.',
  },
  yeso: {
    id: 'yeso', name: 'Yeso', capacity: 400, expandable: true, wick: 0.6, drain: 1.1, thermal: 1.1, opaque: true,
    desc: 'Cámaras talladas en un bloque de yeso poroso que reparte la humedad desde un depósito. Oscuro y estable.',
    initial: std, layout: variant(0.82, 0.85, 0.85, 20, 11),
    theme: { base: '#cfc8b8', light: '#e5dfd0', speck: '#a89f8a', wall: '#7a705d' },
    note: 'La humedad llega por capilaridad a todas las cámaras; el material es opaco.',
  },
  ytong: {
    id: 'ytong', name: 'Ytong (hormigón celular)', capacity: 650, expandable: true, wick: 0.45, drain: 0.9, thermal: 1.4, opaque: true,
    desc: 'Bloque de hormigón celular con cámaras excavadas. Mayor inercia térmica y humedad más lenta de repartir.',
    initial: std, layout: variant(0.9, 0.92, 0.95, 26, 29),
    theme: { base: '#b9b8b0', light: '#d3d2ca', speck: '#8d8c85', wall: '#5e5d58' },
    note: 'Porosidad y aislamiento térmico mayores que el yeso.',
  },
  acrilico: {
    id: 'acrilico', name: 'Acrílico 2D', capacity: 1500, expandable: true, wick: 0, drain: 1, thermal: 1, opaque: false,
    desc: 'Nido plano entre láminas transparentes: permite observar casi todo. La luz las incomoda si no se cubre.',
    initial: std, layout: BASE,
    theme: { base: '#8a6f4e', light: '#a98d66', speck: '#c9ae82', wall: '#3a2a18' },
    note: 'Es el modelo de las versiones anteriores.',
  },
  tierra: {
    id: 'tierra', name: 'Tierra y arena', capacity: 1100, expandable: true, wick: 0.25, drain: 0.8, thermal: 1.2, opaque: false,
    desc: 'Sustrato de arena y tierra compactada entre cristales: galerías irregulares y humedad más estable.',
    initial: std, layout: variant(1, 1, 1, 70, 53),
    theme: { base: '#5c4630', light: '#7a5f41', speck: '#9a7d59', wall: '#24170c' },
    note: 'La humedad del sustrato amortigua los cambios.',
  },
  natural: {
    id: 'natural', name: 'Terrario naturalista', capacity: 6000, expandable: true, wick: 0.3, drain: 0.7, thermal: 1.6, opaque: false,
    desc: 'Terrario grande con sustrato natural, corteza y raíces. Cabe una colonia numerosa.',
    initial: std, layout: variant(1.05, 1.05, 1.15, 50, 77),
    theme: { base: '#4a3a24', light: '#69533a', speck: '#8a7048', wall: '#1d1408' },
    note: 'Mayor volumen y aislamiento, con un coste de espacio.',
  },
};
export const HABITAT_ORDER: HabitatId[] = ['tubo', 'yeso', 'ytong', 'acrilico', 'tierra', 'natural'];
