/** Intrusos vivos. Todos los valores son aproximaciones del modelo (confianza: estimado), no medidas. */
export interface IntruderDef {
  id: string; name: string; mm: number; hp: number;
  /** daño a la salud de una hormiga por segundo y objetivo */ atk: number; targets: number;
  speed: number; /** mm/s */
  flees: boolean; raids: boolean; armor: number; lifeH: number;
  /** alimento que deja al morir (tipo de FOODS) y mg */ prey?: { food: string; mg: number };
  desc: string;
}
export const INTRUDERS: Record<string, IntruderDef> = {
  grillo: { id: 'grillo', name: 'Grillo vivo', mm: 15, hp: 55, atk: 0.04, targets: 2, speed: 25, flees: true, raids: false, armor: 0.1, lifeH: 72, prey: { food: 'grillo', mg: 300 }, desc: 'Salta y da coces con las patas traseras; suele huir. Solo muere si varias obreras lo inmovilizan.' },
  tenebrio: { id: 'tenebrio', name: 'Larva de tenebrio viva', mm: 18, hp: 30, atk: 0.01, targets: 1, speed: 5, flees: false, raids: false, armor: 0.15, lifeH: 96, prey: { food: 'tenebrio', mg: 120 }, desc: 'Lenta y casi indefensa, con cutícula dura.' },
  mosca: { id: 'mosca', name: 'Mosca', mm: 7, hp: 5, atk: 0, targets: 0, speed: 60, flees: true, raids: false, armor: 0, lifeH: 24, prey: { food: 'mosca', mg: 20 }, desc: 'Muy rápida y difícil de atrapar.' },
  cucaracha: { id: 'cucaracha', name: 'Ninfa de cucaracha viva', mm: 10, hp: 40, atk: 0.012, targets: 1, speed: 20, flees: true, raids: false, armor: 0.2, lifeH: 120, prey: { food: 'cucaracha', mg: 200 }, desc: 'Huye, con caparazón blando de ninfa.' },
  escarabajo: { id: 'escarabajo', name: 'Escarabajo carábido', mm: 12, hp: 90, atk: 0.07, targets: 2, speed: 18, flees: false, raids: true, armor: 0.5, lifeH: 240, prey: { food: 'cucaracha', mg: 220 }, desc: 'Depredador acorazado; las mandíbulas de las hormigas apenas lo dañan.' },
  arana: { id: 'arana', name: 'Araña cazadora', mm: 10, hp: 45, atk: 0.25, targets: 1, speed: 30, flees: false, raids: true, armor: 0.1, lifeH: 240, prey: { food: 'grillo', mg: 120 }, desc: 'Veneno rápido: mata a una obrera en pocos segundos. Cazará dentro del nido si entra.' },
  ciempies: { id: 'ciempies', name: 'Ciempiés', mm: 25, hp: 70, atk: 0.2, targets: 2, speed: 28, flees: false, raids: true, armor: 0.2, lifeH: 240, prey: { food: 'grillo', mg: 220 }, desc: 'Muy peligroso: veneno y movimiento rápido.' },
  rival: { id: 'rival', name: 'Obrera rival', mm: 4, hp: 3, atk: 0.012, targets: 1, speed: 12, flees: false, raids: false, armor: 0, lifeH: 24, desc: 'Obrera de otra colonia enlazada.' },
};
export const RELEASABLE = ['grillo', 'tenebrio', 'mosca', 'cucaracha', 'escarabajo', 'arana', 'ciempies'];
/** Armas por especie (aproximadas). */
export const WEAPONS = {
  messor_barbarus: { bite: 0.35, acid: 0, sting: 0.25, note: 'mandíbulas potentes y aguijón' },
  lasius_niger: { bite: 0.2, acid: 0.3, sting: 0, note: 'ácido fórmico y mordedura débil' },
  camponotus_ligniperda: { bite: 0.45, acid: 0.3, sting: 0, note: 'mandíbulas grandes y ácido' },
  formica_rufa: { bite: 0.3, acid: 0.7, sting: 0, note: 'proyecta ácido fórmico' },
} as const;
