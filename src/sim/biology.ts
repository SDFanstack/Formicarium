/** Motor biológico: se ejecuta en pasos fijos de BIO_DT, independiente de FPS y animaciones. */
import { SPECIES, type SpeciesId } from '../data/species';
import { newBrood, newWorker } from './create';
import { DAY, clamp, daylight, inDiapause } from './environment';
import { alertOnce, log } from './log';
import { collect, deliver, wants } from './resources';
import { rand } from './rng';
import { HABITATS } from '../data/habitats';
import { stepMigration } from './migration';
import { isAnnex, layoutOf, makeChamber, pointIn } from './world';
import type { Brood, Chamber, Queen, State, Task, Worker } from './types';

export const BIO_DT = 300;

/** Velocidad relativa de desarrollo: modelo lineal de grados-día con penalización por exceso de calor. */
export function devRate(species: SpeciesId, temp: number): number {
  const sp = SPECIES[species];
  if (temp <= sp.devMinTemp) return 0;
  const r = Math.min(1.35, (temp - sp.devMinTemp) / (sp.devRefTemp - sp.devMinTemp));
  const hot = sp.tempOpt[1] + 4;
  return temp > hot ? Math.max(0, r * (1 - (temp - hot) / 6)) : r;
}
const outside = (v: number, [lo, hi]: [number, number]) => v < lo ? lo - v : v > hi ? v - hi : 0;

export function die(s: State, ant: { x: number; y: number; at: string; id: number }, cause: string, what: string) {
  s.totals.deaths++; s.acc.deaths++;
  s.totals.causes[cause] = (s.totals.causes[cause] ?? 0) + 1;
  s.corpses.push({ id: ant.id, x: ant.x, y: ant.y, at: ant.at, age: 0 });
  log(s, 'muerte', `${what} #${ant.id} ha muerto (${cause}).`);
}

export function activityLevel(s: State): number {
  const sp = SPECIES[s.species], light = daylight(s);
  let a = sp.activity === 'diurna' ? 0.15 + light * 0.85 : sp.activity === 'nocturna' ? 1 - light * 0.75 : 0.85;
  if (inDiapause(s)) a *= 0.08;
  return a * clamp((s.chambers[0].temp - sp.tempTol[0]) / 12, 0.05, 1);
}

/** Estímulos de la colonia: la demanda de cada tarea surge de las necesidades actuales. */
function stimuli(s: State): Record<Task, number> {
  const n = Math.max(1, s.workers.length), sp = SPECIES[s.species];
  const fuel = sp.granivore ? s.stores.seed / (n * 10) : s.stores.carb / (n * 1.5);
  const hunger = clamp(1 - Math.min(fuel, s.stores.protein / (n * 0.6)));
  const available = s.foods.some(f => wants(s, f.type));
  return {
    descanso: 0.25,
    cuidado_prole: clamp(0.2 + s.brood.length / n * 0.5),
    atender_reina: 0.12,
    limpieza: 0.15 + clamp(s.stores.waste / 200) * 0.3,
    residuos: clamp(s.corpses.length / 5 + s.stores.waste / 300),
    galerias: 0.1,
    exploracion: 0.12 + hunger * 0.5,
    forrajeo: available ? clamp(0.35 + hunger * 0.65 + s.routeStrength * 0.3) : 0.05,
    defensa: 0.06,
    mudanza: s.migration && s.brood.some(b => isAnnex(b.chamber) && !b.carriedBy) ? 0.9 : 0,
  };
}
/** Umbrales de respuesta individuales + polietismo por edad. Ninguna tarea es permanente. */
function chooseTask(s: State, w: Worker, st: Record<Task, number>, activity: number) {
  if (w.carry) return;
  const age = (s.t - w.born) / DAY, maturity = clamp(age / (SPECIES[s.species].workerLifeDays * 0.25));
  const outsideW = 0.12 + maturity * 1.4, insideW = 1.5 - maturity;
  let total = 0;
  const weights: [Task, number][] = (Object.keys(st) as Task[]).map(task => {
    let v = (st[task] / w.genome.threshold) ** 2;
    // con hambre en la colonia, incluso obreras jóvenes pasan a forrajear
    if (task === 'forrajeo' || task === 'exploracion') v *= (outsideW + st.exploracion * 1.5) * activity * (age < 2 ? 0 : 1);
    if (task === 'cuidado_prole' || task === 'atender_reina' || task === 'mudanza') v *= insideW;
    if (task === 'defensa') v *= w.caste === 'mayor' ? 4 : 0.5;
    if (task === 'descanso') v *= 1 + (1 - w.energy) * 3 + (1 - activity) * 2;
    if (w.caste === 'gine' || w.caste === 'macho') v = task === 'descanso' ? 1 : 0;
    total += v; return [task, v];
  });
  let r = rand(s) * total;
  for (const [task, v] of weights) if ((r -= v) <= 0) { w.task = task; break; }
  w.taskUntil = s.t + (20 + rand(s) * 70) * 60_000;
}

function chamberScore(s: State, c: Chamber, b: Brood): number {
  const sp = SPECIES[s.species];
  if (c.kind === 'basurero' || c.kind === 'entrada') return -1000;
  const hum: [number, number] = b.stage === 'pupa' ? [sp.humOpt[0] - 10, sp.humOpt[1] - 5] : sp.humOpt;
  return -outside(c.temp, sp.tempOpt) * 3 - outside(c.hum, hum) * 0.4 + (c.kind === 'cria' ? 3 : 0) - (s.controls.cover || HABITATS[s.habitat].opaque ? 0 : daylight(s) * sp.lightSensitivity * (c.y < 420 ? 6 : 1)) - (s.migration && isAnnex(c.id) ? 1000 : 0);
}

export function stepBiology(s: State, abstractForaging: boolean) {
  const sp = SPECIES[s.species], dt = BIO_DT, days = dt / 86400, dia = inDiapause(s);
  const R = () => rand(s);
  const meanT = s.chambers.reduce((a, c) => a + c.temp, 0) / s.chambers.length;
  const metab = (dia ? 0.12 : 1) * clamp(0.4 + (meanT - 10) / 20, 0.2, 1.6);
  const activity = activityLevel(s);
  const st = stimuli(s);
  const chambers = new Map(s.chambers.map(c => [c.id, c]));
  const crowd = s.workers.length / HABITATS[s.habitat].capacity;
  alertOnce(s, 'crowd', crowd > 0.9, 'colonia', `La colonia ocupa casi todo el hormiguero «${HABITATS[s.habitat].name}» (${s.workers.length} obreras para unas ${HABITATS[s.habitat].capacity} cómodas): conviene un hormiguero mayor.`);
  alertOnce(s, 'crowd2', crowd > 1.15, 'colonia', 'Hacinamiento: la puesta baja y las obreras sufren estrés hasta que haya más espacio.');

  // --- obreras ---
  let nurses = 0, tenders = 0, cleaners = 0, porters = 0;
  const survivors: Worker[] = [];
  for (const w of s.workers) {
    if (s.t >= w.taskUntil) chooseTask(s, w, st, activity);
    const mass = (w.mm / 5) ** 2;
    w.energy -= days * 0.22 * metab * (w.task === 'descanso' ? 0.6 : 1);
    const c = chambers.get(w.at);
    w.hydration -= days * 0.3 * metab * clamp(1.6 - (c?.hum ?? 45) / 90, 0.5, 1.5);
    if (w.energy < 0.7) {
      const need = (0.9 - w.energy) * mass;
      let got = Math.min(need, s.stores.carb); s.stores.carb -= got;
      if (got < need && sp.granivore) { const g = Math.min(need - got, s.stores.seed); s.stores.seed -= g; s.stores.waste += g * 0.15; got += g; }
      if (got < need) { const p = Math.min(need - got, s.stores.protein * 0.1); s.stores.protein -= p; got += p; }
      w.energy += got / mass; s.acc.eaten += got;
    }
    if (w.hydration < 0.7) {
      const need = (0.95 - w.hydration) * mass * 0.6, got = Math.min(need, s.stores.water);
      s.stores.water -= got; w.hydration += got / (mass * 0.6); s.acc.eaten += got;
      if (s.reservoir > 0) w.hydration = Math.max(w.hydration, 0.65); // beben del sustrato humedecido
    }
    w.energy = clamp(w.energy); w.hydration = clamp(w.hydration);
    const temp = c?.temp ?? meanT;
    let dmg = 0, cause = 'estrés ambiental';
    if (w.energy <= 0.02) { dmg += days / 6; cause = 'inanición'; }
    if (w.hydration <= 0.05) { dmg += days / 2.5; cause = 'deshidratación'; }
    dmg += outside(temp, sp.tempTol) * days * 0.15;
    if (crowd > 1.15) { dmg += (crowd - 1.15) * days * 0.05; if (dmg > 0 && cause === 'estrés ambiental') cause = 'hacinamiento'; }
    if (c && c.air < 0.35) dmg += days * 0.05;
    // enfermedad: riesgo ligado a residuos acumulados y humedad excesiva
    if (c && c.hum > 78 && s.stores.waste > 60 && R() < days * 0.02) { dmg += 0.4; cause = 'enfermedad'; }
    w.health = clamp(w.health - dmg + (dmg === 0 ? days * 0.05 : 0));
    if (w.health <= 0) { die(s, w, cause, 'La obrera'); continue; }
    if ((s.t - w.born) / DAY >= w.lifeDays) { die(s, w, 'envejecimiento', 'La obrera'); continue; }
    survivors.push(w);
    if (w.task === 'cuidado_prole') nurses++;
    else if (w.task === 'atender_reina') tenders++;
    else if (w.task === 'limpieza') cleaners++;
    else if (w.task === 'residuos') porters++;
  }
  s.workers = survivors;

  for (const q of [...s.queens]) stepQueen(s, q, dt, metab, tenders, dia);

  // --- prole ---
  const founding = s.workers.length === 0;
  let careSlots = founding ? s.queens.length * sp.foundingEggs * 2 : nurses * 4 + s.workers.length * 0.4;
  const kept: Brood[] = [];
  let hatched = 0, pupated = 0;
  for (const b of s.brood) {
    const c = chambers.get(b.chamber)!;
    const cared = careSlots > 0; if (cared) careSlots--;
    let rate = devRate(s.species, c.temp) * (dia ? 0.05 : 1);
    let dmg = outside(c.temp, [sp.tempTol[0] + 2, sp.tempTol[1] - 4]) * days * 0.12;
    const dry = sp.humOpt[0] - 12 - c.hum, wet = c.hum - (sp.humOpt[1] + 18);
    if (b.stage !== 'pupa' || !sp.cocoon) dmg += Math.max(0, dry) * days * 0.012;
    dmg += Math.max(0, wet) * days * 0.008;
    if (!cared) dmg += days * 0.08;
    const dur = sp.devDays[b.stage];
    if (b.stage === 'larva') {
      // una larva solo avanza tanto como ha sido alimentada
      const step = (days / dur) * rate;
      if (cared && b.fed < b.progress + 0.1) {
        const portion = Math.max(step, 0.005);
        if (founding) {
          const q = s.queens[0];
          if (q && q.reserves > 0.05) { b.fed += portion; q.reserves -= portion * 0.012; }
        } else {
          const prot = portion * 0.6 * (sp.workerMm[1] / 6);
          if (s.stores.protein >= prot) { s.stores.protein -= prot; b.fed += portion; s.acc.eaten += prot; }
          else if (sp.granivore && s.stores.seed >= prot * 2.5) { s.stores.seed -= prot * 2.5; s.stores.waste += prot * 0.3; b.fed += portion; s.acc.eaten += prot * 2.5; }
        }
      }
      if (b.fed < b.progress + step) { rate = 0; if (b.fed < b.progress) dmg += days * 0.04; }
    }
    b.progress += (days / dur) * rate;
    b.health = clamp(b.health - dmg);
    const label = b.stage === 'egg' ? 'Un huevo' : b.stage === 'larva' ? 'Una larva' : 'Una pupa';
    if (b.health <= 0) {
      s.totals.causes['desarrollo fallido'] = (s.totals.causes['desarrollo fallido'] ?? 0) + 1;
      s.stores.waste += 0.2; s.totals.deaths++; s.acc.deaths++;
      log(s, 'muerte', `${label} (#${b.id}) no ha sobrevivido.`);
      continue;
    }
    if (b.progress >= 1) {
      if (b.stage === 'egg') { b.stage = 'larva'; hatched++; b.progress = 0; b.fed = 0; b.stageStart = s.t; }
      else if (b.stage === 'larva') { b.stage = 'pupa'; pupated++; b.progress = 0; b.stageStart = s.t; }
      else {
        // el adulto conserva el identificador que tenía como huevo
        const w = newWorker(s, b.id, b.motherId, b.genome, clamp(b.health), b.chamber, b.haploid);
        s.workers.push(w); s.totals.births++; s.acc.births++;
        log(s, 'nacimiento', w.caste === 'gine' ? `Ha emergido una princesa alada (#${w.id}).` : w.caste === 'macho' ? `Ha emergido un macho alado (#${w.id}).` : `Ha nacido una obrera ${w.caste} (#${w.id}, ${w.mm.toFixed(1)} mm).`);
        continue;
      }
    }
    // traslado de la prole hacia mejores condiciones
    if (!founding && nurses > 0 && !isAnnex(b.chamber) && !b.carriedBy && R() < dt / 7200 * Math.min(1, nurses * 4 / s.brood.length)) {
      let best = c, bs = chamberScore(s, c, b) + 2;
      for (const o of s.chambers) { const v = chamberScore(s, o, b); if (v > bs) { best = o; bs = v; } }
      b.chamber = best.id;
    }
    kept.push(b);
  }
  s.brood = kept;
  if (hatched) log(s, 'desarrollo', `${hatched} huevo(s) han eclosionado: comienza la fase larvaria.`);
  if (pupated) log(s, 'desarrollo', `${pupated} larva(s) han pupado.`);

  // --- higiene y cadáveres ---
  let carry = porters * dt / 3600;
  s.corpses = s.corpses.filter(c => {
    c.age += dt;
    if (c.at !== 'bas' && carry > 0) { carry--; c.at = 'bas'; const p = pointIn(chambers.get('bas')!, R); c.x = p.x; c.y = p.y; s.stores.waste += 1; }
    return c.age < 14 * 86400;
  });
  s.stores.waste = Math.max(0, s.stores.waste - (cleaners + porters) * days * 0.8 - s.stores.waste * days * 0.03);
  s.stores.protein *= 1 - days * 0.02; s.stores.carb *= 1 - days * 0.003;

  stepMigration(s, dt, !abstractForaging);
  if (abstractForaging) abstractForage(s, activity);

  if (!s.migration && s.workers.length + s.brood.length > s.chambers.length * 60) expandNest(s);

  const larvae = s.brood.some(b => b.stage === 'larva');
  alertOnce(s, 'seedLow', sp.granivore && s.workers.length > 0 && s.stores.seed < s.workers.length * 1.5, 'reserva', 'Las reservas de semillas están disminuyendo.');
  alertOnce(s, 'protLow', s.workers.length > 0 && larvae && s.stores.protein < 0.5, 'reserva', 'No queda proteína para las larvas.');
  alertOnce(s, 'carbLow', !sp.granivore && s.workers.length > 0 && s.stores.carb < s.workers.length * 0.2, 'reserva', 'Las reservas de azúcares están disminuyendo.');
  alertOnce(s, 'resEmpty', s.reservoir <= 1, 'ambiente', 'El depósito de hidratación está vacío.');
  for (const c of s.chambers) {
    alertOnce(s, 'dry_' + c.id, c.kind !== 'basurero' && c.hum < sp.humOpt[0] - 12, 'ambiente', `${c.name}: humedad demasiado baja (${c.hum.toFixed(0)} %).`);
    alertOnce(s, 'hot_' + c.id, c.temp > sp.tempOpt[1] + 4, 'ambiente', `${c.name}: temperatura excesiva (${c.temp.toFixed(1)} °C).`);
  }
  alertOnce(s, 'diapause', dia, 'colonia', 'La colonia entra en reposo invernal (diapausa).');
}

function stepQueen(s: State, q: Queen, dt: number, metab: number, tenders: number, dia: boolean) {
  const sp = SPECIES[s.species], days = dt / 86400, c = s.chambers.find(c => c.id === q.at) ?? s.chambers[1];
  const founding = s.workers.length === 0;
  q.energy -= days * 0.12 * metab; q.hydration -= days * 0.15 * metab; q.protein -= days * 0.01 * metab;
  if (founding) {
    // fundación claustral: vive de sus reservas (musculatura alar y cuerpo graso)
    if (s.species !== 'formica_rufa') { const use = Math.min(1 - q.energy, q.reserves); q.energy += use; q.reserves -= use * 0.02; }
    if (s.reservoir > 0) q.hydration = Math.max(q.hydration, 0.8);
  } else {
    const care = Math.min(1, tenders + s.workers.length * 0.05);
    if (q.energy < 0.9) {
      const need = (0.95 - q.energy) * 3 * care;
      const a = Math.min(need, s.stores.carb); s.stores.carb -= a;
      const b = sp.granivore ? Math.min(need - a, s.stores.seed) : 0; s.stores.seed -= b;
      q.energy += (a + b) / 3; s.acc.eaten += a + b;
    }
    if (q.protein < 0.9) {
      const g = Math.min((1 - q.protein) * 2, s.stores.protein) * care; s.stores.protein -= g; q.protein += g / 2; s.acc.eaten += g;
      if (sp.granivore && g < 0.01 && s.stores.seed > 1) { s.stores.seed -= days * 2; q.protein += days * 0.15; }
    }
    if (q.hydration < 0.9) { const g = Math.min((1 - q.hydration) * 2, s.stores.water); s.stores.water -= g; q.hydration += g / 2; if (s.reservoir > 0) q.hydration = Math.max(q.hydration, 0.7); }
  }
  q.energy = clamp(q.energy); q.hydration = clamp(q.hydration); q.protein = clamp(q.protein);
  let dmg = outside(c.temp, sp.tempTol) * days * 0.08;
  if (q.energy < 0.02) dmg += days / 20;
  if (q.hydration < 0.05) dmg += days / 6;
  q.health = clamp(q.health - dmg + (dmg === 0 ? days * 0.02 : 0));
  const age = (s.t - q.born) / DAY;
  if (q.health <= 0 || age > q.lifeDays) {
    die(s, q, q.cod ?? (age > q.lifeDays ? 'envejecimiento' : q.hydration < 0.1 ? 'deshidratación' : q.energy < 0.1 ? 'inanición' : 'estrés ambiental'), 'La reina');
    s.queens = s.queens.filter(x => x !== q); return;
  }
  // puesta: limitada por fisiología, temperatura, nutrición, edad y capacidad de cuidado
  let rate: number;
  if (founding) rate = s.brood.length < sp.foundingEggs && s.species !== 'formica_rufa' ? 1.5 * q.reserves : 0;
  else {
    const care = clamp((s.workers.length * 2.5 - s.brood.length) / Math.max(4, s.workers.length * 2.5));
    rate = sp.maxEggsPerDay * Math.min(1, 0.05 + s.workers.length / 600) * care * clamp(1.8 - s.workers.length / HABITATS[s.habitat].capacity, 0.1, 1) * clamp(q.protein * 1.3 - 0.1) * clamp(q.energy * 1.3);
  }
  rate *= clamp(devRate(s.species, c.temp)) * (age > q.lifeDays * 0.8 ? 0.4 : 1) * q.health * (dia ? 0 : 1);
  q.eggAcc += rate * days;
  let n = 0;
  while (q.eggAcc >= 1) { q.eggAcc--; s.brood.push(newBrood(s, q, c.id)); n++; q.eggsLaid++; q.protein = clamp(q.protein - 0.012); }
  if (n) {
    s.totals.laid += n; s.acc.laid += n;
    const day = Math.floor(s.t / DAY), last = q.layLog[q.layLog.length - 1];
    if (last?.day === day) last.n += n;
    else { q.layLog.push({ day, n }); if (q.layLog.length > 365) q.layLog.shift(); log(s, 'puesta', 'La reina ha realizado una puesta.'); }
  }
}

/** Nivel de detalle reducido (ausencia): viajes estadísticos en lugar de trayectorias. */
function abstractForage(s: State, activity: number) {
  const out = s.workers.filter(w => w.task === 'forrajeo' || w.task === 'exploracion');
  for (const w of out) if (w.carry) deliver(s, w);
  for (const f of s.foods) if (!f.found && rand(s) < 1 - Math.exp(-out.length * activity * BIO_DT / 3600)) { f.found = true; log(s, 'forrajeo', `Las exploradoras han encontrado alimento.`); }
  const any = s.foods.some(f => f.found);
  s.routeStrength = any ? Math.min(1, s.routeStrength + 0.2) : s.routeStrength * 0.7;
  if (!any) return;
  for (const w of out) {
    const useful = s.foods.filter(f => f.found && wants(s, f.type));
    if (!useful.length) break;
    if (rand(s) > activity) continue;
    collect(s, w, useful[Math.floor(rand(s) * useful.length)], 1.2); // ≈ un viaje cada 5 min
    deliver(s, w);
  }
}

export function expandNest(s: State): boolean {
  const h = HABITATS[s.habitat], L = layoutOf(s.habitat);
  if (!h.expandable) return false;
  const next = L.findIndex(l => (l[2] !== 'granero' || SPECIES[s.species].granivore) && !s.chambers.some(c => c.id === l[0]) && l[7].every(id => s.chambers.some(c => c.id === id)));
  if (next < 0) return false;
  s.chambers.push(makeChamber(s.habitat, next, s.chambers[0].temp));
  log(s, 'colonia', `Se ha abierto una nueva cámara: ${L[next][1]}.`);
  return true;
}
