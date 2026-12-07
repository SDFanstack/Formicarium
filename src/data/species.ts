/** Parámetros por especie. TODOS son configurables.
 *  Fiabilidad: 'divulgacion' = enciclopedia; 'criador' = ficha comercial de cría (no revisada por pares);
 *  'estimado' = valor aproximado elegido para el modelo, sin fuente directa. */
export type Confidence = 'divulgacion' | 'criador' | 'estimado';
export type SpeciesId = 'messor_barbarus' | 'lasius_niger' | 'camponotus_ligniperda' | 'formica_rufa';
export interface Species {
  id: SpeciesId; name: string; common: string; description: string;
  devDays: { egg: number; larva: number; pupa: number }; devRefTemp: number; devMinTemp: number;
  tempOpt: [number, number]; tempTol: [number, number];
  humOpt: [number, number]; arenaHum: [number, number];
  workerMm: [number, number]; queenMm: number; polymorphic: boolean; majorFrom: number;
  workerLifeDays: number; queenLifeYears: number;
  maxEggsPerDay: number; foundingEggs: number;
  queens: string; maxColony: number; cocoon: boolean;
  granivore: boolean; diet: string;
  activity: 'diurna' | 'nocturna' | 'ambas'; lightSensitivity: number;
  speedMmS: number; trailStrength: number;
  diapause: { startMonth: number; endMonth: number; temp: number };
  alateMinWorkers: number; reproduction: string; behaviour: string;
  color: { body: number; head: number; legs: number };
  evidence: { param: string; confidence: Confidence; source?: string }[];
}

const ANTSTORE_MB = 'https://www.antstore.net/shop/en/ants/Ants-from-South-Europe/Messor-barbarus.html';
const ANTSTORE_LN = 'https://www.antstore.net/shop/en/ants/Ants-from-Central-Europe/Lasius-niger--Black-Garden-Ant-.html';
const ANTSTORE_CL = 'https://www.antstore.net/shop/en/ants/Ants-from-Central-Europe/Camponotus-ligniperda.html';
const WIKI_LN = 'https://en.wikipedia.org/wiki/Black_garden_ant';
const WIKI_FR = 'https://en.wikipedia.org/wiki/Formica_rufa';

export const SPECIES: Record<SpeciesId, Species> = {
  messor_barbarus: {
    id: 'messor_barbarus', name: 'Messor barbarus', common: 'Hormiga cosechadora',
    description: 'Granívora mediterránea muy polimórfica. Recolecta semillas, las almacena en graneros y forma columnas de forrajeo.',
    devDays: { egg: 14, larva: 18, pupa: 18 }, devRefTemp: 24, devMinTemp: 14,
    tempOpt: [21, 26], tempTol: [8, 36], humOpt: [50, 70], arenaHum: [30, 50],
    workerMm: [3, 14], queenMm: 16, polymorphic: true, majorFrom: 8,
    workerLifeDays: 420, queenLifeYears: 18, maxEggsPerDay: 25, foundingEggs: 20,
    queens: '1 (monogínica)', maxColony: 10000, cocoon: false,
    granivore: true, diet: 'Semillas (base), insectos como proteína; agua. Azúcares con aceptación baja.',
    activity: 'ambas', lightSensitivity: 0.4, speedMmS: 14, trailStrength: 1.3,
    diapause: { startMonth: 12, endMonth: 2, temp: 15 },
    alateMinWorkers: 2000, reproduction: 'Fundación claustral; vuelo nupcial en otoño.',
    behaviour: 'Rastros de forrajeo marcados; las obreras mayores procesan semillas duras.',
    color: { body: 0x1b1512, head: 0x7a2e1c, legs: 0x2b1d16 },
    evidence: [
      { param: 'Temperatura, humedad, tamaños, monoginia, hibernación (finales de nov. a finales de feb.)', confidence: 'criador', source: ANTSTORE_MB },
      { param: 'Duración de huevo, larva y pupa', confidence: 'estimado' },
      { param: 'Longevidad, ritmo de puesta, velocidad, umbrales de mortalidad', confidence: 'estimado' },
    ],
  },
  lasius_niger: {
    id: 'lasius_niger', name: 'Lasius niger', common: 'Hormiga negra de jardín',
    description: 'Especie pequeña y muy común. Reclutamiento químico intenso y gran afición a los líquidos azucarados.',
    devDays: { egg: 11, larva: 12, pupa: 17 }, devRefTemp: 24, devMinTemp: 12,
    tempOpt: [21, 24], tempTol: [3, 34], humOpt: [50, 60], arenaHum: [30, 50],
    workerMm: [3, 5], queenMm: 9, polymorphic: false, majorFrom: 99,
    workerLifeDays: 380, queenLifeYears: 15, maxEggsPerDay: 30, foundingEggs: 15,
    queens: '1 (monogínica)', maxColony: 40000, cocoon: true,
    granivore: false, diet: 'Melaza/azúcares, insectos; agua. No aprovecha semillas como alimento principal.',
    activity: 'ambas', lightSensitivity: 0.6, speedMmS: 12, trailStrength: 1.5,
    diapause: { startMonth: 11, endMonth: 3, temp: 6 },
    alateMinWorkers: 1500, reproduction: 'Fundación claustral; vuelos nupciales en verano.',
    behaviour: 'Reclutamiento masivo por feromona de rastro.',
    color: { body: 0x1e1b1a, head: 0x151312, legs: 0x3a2d24 },
    evidence: [
      { param: 'Duración por fases (punto medio de 10-12 / 10-14 / 10-24 días), temperatura, humedad, tamaños, hibernación', confidence: 'criador', source: ANTSTORE_LN },
      { param: 'Longevidad de la reina (cifras divergentes entre fuentes)', confidence: 'divulgacion', source: WIKI_LN },
      { param: 'Longevidad de obrera, ritmo de puesta, velocidad, umbrales de mortalidad', confidence: 'estimado' },
    ],
  },
  camponotus_ligniperda: {
    id: 'camponotus_ligniperda', name: 'Camponotus ligniperda', common: 'Hormiga carpintera',
    description: 'Hormiga grande de bosques templados, de desarrollo pausado y colonias moderadas.',
    devDays: { egg: 13, larva: 12, pupa: 17 }, devRefTemp: 24, devMinTemp: 13,
    tempOpt: [21, 24], tempTol: [2, 33], humOpt: [50, 60], arenaHum: [30, 50],
    workerMm: [6, 14], queenMm: 15, polymorphic: true, majorFrom: 10,
    workerLifeDays: 550, queenLifeYears: 15, maxEggsPerDay: 14, foundingEggs: 12,
    queens: '1 (a veces oligogínica; aquí 1)', maxColony: 10000, cocoon: true,
    granivore: false, diet: 'Azúcares e insectos; agua.',
    activity: 'nocturna', lightSensitivity: 0.7, speedMmS: 15, trailStrength: 0.8,
    diapause: { startMonth: 11, endMonth: 3, temp: 6 },
    alateMinWorkers: 1500, reproduction: 'Fundación claustral; los alados suelen hibernar antes de volar.',
    behaviour: 'Actividad sobre todo crepuscular y nocturna.',
    color: { body: 0x1a100d, head: 0x120c0a, legs: 0x6b2c18 },
    evidence: [
      { param: 'Duración por fases, temperatura, humedad, tamaño de colonia, reina, hibernación', confidence: 'criador', source: ANTSTORE_CL },
      { param: 'Longevidad de obrera, ritmo de puesta, actividad, velocidad, mortalidad', confidence: 'estimado' },
    ],
  },
  formica_rufa: {
    id: 'formica_rufa', name: 'Formica rufa', common: 'Hormiga roja de los bosques',
    description: 'Constructora de grandes nidos de acículas. Es difícil de mantener en cautividad y está protegida en varios países.',
    devDays: { egg: 14, larva: 10, pupa: 14 }, devRefTemp: 25, devMinTemp: 12,
    tempOpt: [20, 27], tempTol: [0, 34], humOpt: [50, 70], arenaHum: [40, 60],
    workerMm: [4.5, 9], queenMm: 11, polymorphic: true, majorFrom: 7.5,
    workerLifeDays: 300, queenLifeYears: 15, maxEggsPerDay: 40, foundingEggs: 10,
    queens: 'De 1 a muchas (poligínica); aquí 1', maxColony: 300000, cocoon: true,
    granivore: false, diet: 'Melaza de pulgones sobre todo, además de insectos; agua.',
    activity: 'diurna', lightSensitivity: 0.2, speedMmS: 22, trailStrength: 1.2,
    diapause: { startMonth: 11, endMonth: 2, temp: 6 },
    alateMinWorkers: 3000, reproduction: 'Gemación o parasitismo social temporal: una reina sola NO funda colonia.',
    behaviour: 'Rutas de forrajeo largas y persistentes.',
    color: { body: 0x1c1210, head: 0xa8411f, legs: 0x4a2015 },
    evidence: [
      { param: 'Dieta, poliginia, tamaño de colonia, fundación', confidence: 'divulgacion', source: WIKI_FR },
      { param: 'Duración por fases, temperatura, humedad, longevidades, tamaños, puesta, hibernación', confidence: 'estimado' },
    ],
  },
};
