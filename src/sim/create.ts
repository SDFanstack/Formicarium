import { SPECIES, type SpeciesId } from '../data/species';
import { DAY } from './environment';
import { founderGenome, inherit } from './genetics';
import { log } from './log';
import { gauss, rand } from './rng';
import { HABITATS, type HabitatId } from '../data/habitats';
import { GH, GW, layoutOf, makeChamber, pointIn } from './world';
import type { Brood, Genome, Queen, Stage, State, Worker } from './types';

export interface NewGame { species: SpeciesId; name: string; workers: number; seed?: number; now?: number; seasonFromSpring: boolean; habitat?: HabitatId; uid?: number }

export function newWorker(s: State, id: number, motherId: number, genome: Genome, nutrition: number, chamber: string, haploid = false): Worker {
  const sp = SPECIES[s.species], [lo, hi] = sp.workerMm, colony = s.workers.length;
  let caste: Worker['caste'] = 'menor', mm: number;
  const gyneOK = colony >= sp.alateMinWorkers && s.t > 700 * DAY && nutrition > 0.85;
  if (haploid) { caste = 'macho'; mm = sp.queenMm * 0.6; }
  else if (gyneOK && rand(s) < 0.04) { caste = 'gine'; mm = sp.queenMm * 0.95; }
  else if (!sp.polymorphic) mm = (lo + (hi - lo) * Math.min(1, 0.2 + nutrition * 0.6)) * genome.size + gauss(s, 0.2);
  else {
    // colonias jóvenes: obreras pequeñas; las mayores exigen colonia grande y buena nutrición
    const pMajor = colony < 30 ? 0 : Math.min(0.15, colony / 3000) * nutrition;
    if (rand(s) < pMajor) { caste = 'mayor'; mm = sp.majorFrom + rand(s) * (hi - sp.majorFrom); }
    else { mm = lo + rand(s) ** 2 * (sp.majorFrom - lo) * Math.min(1, 0.4 + colony / 200) * nutrition; caste = mm > (lo + sp.majorFrom) / 2 ? 'media' : 'menor'; }
  }
  mm = Math.max(lo * 0.85, mm);
  const p = pointIn(s.chambers.find(c => c.id === chamber)!, () => rand(s));
  return {
    id, born: s.t, mm, caste, health: 1, energy: 0.85, hydration: 0.9, genome, motherId,
    lifeDays: sp.workerLifeDays * genome.longevity * Math.max(0.4, 1 + gauss(s, 0.18)) * (haploid ? 0.15 : 1),
    task: 'descanso', taskUntil: 0, carry: null, memory: null, trips: 0,
    x: p.x, y: p.y, tx: p.x, ty: p.y, heading: rand(s) * 6.28, at: chamber, path: [], pause: 0,
  };
}
export function newBrood(s: State, q: Queen, chamber: string, stage: Stage = 'egg', progress = 0): Brood {
  const mature = s.workers.length >= SPECIES[s.species].alateMinWorkers && s.t > 700 * DAY;
  const haploid = mature && rand(s) < 0.03;
  return { id: s.nextId++, stage, born: s.t, stageStart: s.t, progress, fed: stage === 'larva' ? progress : 0, health: 1, chamber, genome: inherit(s, q.genome, haploid ? null : q.mate), haploid, motherId: q.id };
}
export function createGame(o: NewGame): State {
  const sp = SPECIES[o.species], now = o.now ?? Date.now(), seed = o.seed ?? (now & 0x7fffffff);
  const d = new Date(now);
  const spring = new Date(d.getFullYear(), 3, 15, d.getHours(), d.getMinutes()).getTime();
  const s: State = {
    version: 1, species: o.species, name: o.name || 'Mi colonia', seed, rng: seed, nextId: 1,
    founded: now, t: 0, seasonOffset: o.seasonFromSpring ? spring - now : 0, speed: 1, paused: false, offlineUsesSpeed: false, savedAt: now,
    queens: [], workers: [], brood: [], corpses: [], chambers: [],
    stores: { protein: 6, carb: 15, seed: sp.granivore ? 80 : 0, water: 15, waste: 0 }, reservoir: 100, foods: [],
    controls: { roomTemp: 23, dailySwing: 3, roomHum: 45, ventilation: 0.3, heater: 1, cover: true, followDiapause: true },
    pheromone: new Array(GW * GH).fill(0), routeStrength: 0, events: [], samples: [],
    acc: { bio: 0, sample: 0, births: 0, deaths: 0, laid: 0, eaten: 0 },
    totals: { births: 0, deaths: 0, laid: 0, causes: {} }, flags: {},
    uid: o.uid ?? (seed % 1_000_000) + 1, habitat: o.habitat ?? 'acrilico', intruders: [], decor: [], war: 0, link: null, migration: null,
    trophy: { kills: 0, losses: 0, invaders: 0 }, mail: [],
  };
  const wanted = HABITATS[s.habitat].initial(sp.granivore);
  layoutOf(s.habitat).forEach((l, i) => { if (wanted.includes(l[0])) s.chambers.push(makeChamber(s.habitat, i, 23)); });
  s.chambers.sort((a, b) => (a.id === 'ent' ? -1 : 0) - (b.id === 'ent' ? -1 : 0));
  const c = s.chambers.find(x => x.id === 'rei')!, genome = founderGenome(s);
  const q: Queen = {
    id: s.nextId++, born: -300 * DAY, mm: sp.queenMm, health: 1, energy: 0.95, hydration: 1, protein: 0.8, reserves: 1,
    eggsLaid: 0, eggAcc: 0, lifeDays: sp.queenLifeYears * 365 * genome.longevity, genome, mate: founderGenome(s), layLog: [],
    x: c.x, y: c.y, tx: c.x, ty: c.y, heading: 0, at: 'rei', path: [], pause: 0,
  };
  s.queens.push(q);
  for (let i = 0; i < o.workers; i++) {
    const w = newWorker(s, s.nextId++, q.id, inherit(s, q.genome, q.mate), 0.8, i % 2 ? 'cri' : 'rei');
    w.born = -rand(s) * 60 * DAY; s.workers.push(w);
  }
  if (o.workers > 0) {
    for (let i = 0; i < Math.ceil(o.workers * 0.5); i++) s.brood.push(newBrood(s, q, 'cri', i % 3 === 0 ? 'egg' : i % 3 === 1 ? 'larva' : 'pupa', rand(s) * 0.8));
  }
  log(s, 'colonia', `Se instala la colonia de ${sp.name} en «${HABITATS[s.habitat].name}»: 1 reina, ${o.workers} obreras y ${s.brood.length} crías.`);
  return s;
}
