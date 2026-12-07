import type { SpeciesId } from '../data/species';
import type { HabitatId } from '../data/habitats';
export type Stage = 'egg' | 'larva' | 'pupa';
export type Task = 'descanso' | 'cuidado_prole' | 'atender_reina' | 'limpieza' | 'residuos' | 'galerias' | 'exploracion' | 'forrajeo' | 'defensa' | 'mudanza';
export type ChamberKind = 'reina' | 'cria' | 'almacen' | 'granero' | 'basurero' | 'humeda' | 'entrada';
export type Resource = 'protein' | 'carb' | 'seed' | 'water';
export interface Genome { size: number; speed: number; longevity: number; threshold: number }
export interface Chamber { id: string; name: string; kind: ChamberKind; x: number; y: number; rx: number; ry: number; links: string[]; temp: number; hum: number; moisture: number; air: number }
export interface Mobile { x: number; y: number; heading: number; at: string; path: string[]; tx: number; ty: number; pause: number }
export interface Worker extends Mobile {
  id: number; born: number; mm: number; caste: 'menor' | 'media' | 'mayor' | 'gine' | 'macho';
  health: number; energy: number; hydration: number; genome: Genome; lifeDays: number; motherId: number;
  task: Task; taskUntil: number; carry: null | { kind: Resource; mg: number; food: string };
  memory: { x: number; y: number } | null; trips: number;
  nick?: string; pet?: boolean; story?: [number, string][]; kills?: number; fight?: { target: number; until: number } | null; haul?: number | null; cod?: string; hit?: number; atk?: number;
}
export interface Queen extends Mobile {
  id: number; born: number; mm: number; health: number; energy: number; hydration: number; protein: number;
  reserves: number; eggsLaid: number; eggAcc: number; lifeDays: number; genome: Genome; mate: Genome; layLog: { day: number; n: number }[];
  nick?: string; pet?: boolean; story?: [number, string][]; cod?: string; hit?: number;
}
export interface Brood { id: number; stage: Stage; born: number; stageStart: number; progress: number; fed: number; health: number; chamber: string; genome: Genome; haploid: boolean; motherId: number; carriedBy?: number | null }
export interface FoodItem { id: number; type: string; x: number; y: number; mg: number; initialMg: number; age: number; found: boolean }
export interface Intruder extends Mobile {
  id: number; type: string; hp: number; maxHp: number; mm: number; state: 'merodea' | 'huye' | 'regresa'; age: number; hit: number; kills: number;
  /** rival: obrera de otra colonia que visita este hormiguero */
  species?: SpeciesId; worker?: Worker; homeUid?: number; edge?: 'e' | 'w'; raids?: boolean;
}
export type DecorType = 'piedra' | 'rama' | 'corcho' | 'musgo' | 'planta' | 'monticulo';
export interface Decor { id: number; type: DecorType; x: number; y: number; r: number; rot: number }
export interface Mail { to: number; kind: 'return' | 'dead'; worker: Worker; hp: number; kills: number; by: string }
export interface Corpse { id: number; x: number; y: number; at: string; age: number }
export interface LogEvent { t: number; kind: 'puesta' | 'desarrollo' | 'nacimiento' | 'muerte' | 'forrajeo' | 'reserva' | 'ambiente' | 'colonia' | 'combate'; msg: string }
export interface Sample { t: number; workers: number; eggs: number; larvae: number; pupae: number; births: number; deaths: number; laid: number; eaten: number; protein: number; carb: number; seed: number; water: number; temp: number; hum: number }
export interface Controls { roomTemp: number; dailySwing: number; roomHum: number; ventilation: number; heater: number; cover: boolean; followDiapause: boolean }
export interface State {
  version: 1; species: SpeciesId; name: string; seed: number; rng: number; nextId: number;
  founded: number; /** ms simulados desde la fundación */ t: number; seasonOffset: number;
  speed: number; paused: boolean; offlineUsesSpeed: boolean; savedAt: number;
  queens: Queen[]; workers: Worker[]; brood: Brood[]; corpses: Corpse[]; chambers: Chamber[];
  stores: { protein: number; carb: number; seed: number; water: number; waste: number };
  reservoir: number; foods: FoodItem[]; controls: Controls;
  pheromone: number[]; routeStrength: number;
  events: LogEvent[]; samples: Sample[];
  acc: { bio: number; sample: number; births: number; deaths: number; laid: number; eaten: number };
  totals: { births: number; deaths: number; laid: number; causes: Record<string, number> };
  flags: Record<string, boolean>;
  uid: number; habitat: HabitatId; intruders: Intruder[]; decor: Decor[]; war: number;
  link: null | { uid: number; side: 'e' | 'w' }; migration: null | { from: HabitatId; start: number };
  trophy: { kills: number; losses: number; invaders: number }; mail: Mail[];
}
