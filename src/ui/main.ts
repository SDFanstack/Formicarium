import './style.css';
import { Chart, registerables } from 'chart.js';
import Phaser from 'phaser';
import { FOODS } from '../data/foods';
import { SPECIES, type SpeciesId } from '../data/species';
import { HABITATS, HABITAT_ORDER, type HabitatId } from '../data/habitats';
import { INTRUDERS, RELEASABLE, WEAPONS } from '../data/intruders';
import { NestScene } from '../render/scene';
import { PX_PER_MM } from '../sim/world';
import SimWorker from '../sim/worker?worker&inline';
import type { ToWorker } from '../sim/worker';
import type { Command } from '../sim/engine';
import type { DecorType, LogEvent, Sample, State } from '../sim/types';
Chart.register(...registerables);
Chart.defaults.color = '#a9ae98'; Chart.defaults.borderColor = '#3a4434';

const $ = <T extends HTMLElement = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector(q) as T;
/** evita reconstruir el DOM (y perder clics) si no ha cambiado nada */
const lastHtml = new WeakMap<Element, string>();
const setHTML = (el: HTMLElement, html: string) => { if (lastHtml.get(el) !== html) { lastHtml.set(el, html); el.innerHTML = html; } };
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const DAY = 86400_000;
const fmtDate = (t: number) => new Date(t).toLocaleString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtAge = (ms: number) => ms < 3600_000 ? `${Math.floor(ms / 60_000)} min` : ms < DAY ? `${Math.floor(ms / 3600_000)} h ${Math.floor(ms % 3600_000 / 60_000)} min` : ms < 120 * DAY ? `${Math.floor(ms / DAY)} d ${Math.floor(ms % DAY / 3600_000)} h` : `${Math.floor(ms / DAY / 30.44)} meses`;
const pct = (v: number) => `<div class="bar" title="${(v * 100).toFixed(0)} %"><i style="width:${Math.max(0, Math.min(100, v * 100))}%"></i></div>`;
const TASKS: Record<string, string> = { descanso: 'Descanso', cuidado_prole: 'Cuidado de la prole', atender_reina: 'Atender a la reina', limpieza: 'Limpieza', residuos: 'Gestión de residuos', galerias: 'Mantenimiento de galerías', exploracion: 'Exploración', forrajeo: 'Forrajeo', defensa: 'Defensa' };
const STAGE = { egg: 'Huevo', larva: 'Larva', pupa: 'Pupa' };

let state: State | null = null, events: LogEvent[] = [], samples: Sample[] = [];
let derived = { daylight: 1, diapause: false, activity: 1, alarm: {} as Record<string, number> };
interface ColInfo { i: number; uid: number; name: string; species: SpeciesId; habitat: HabitatId; workers: number; queens: number; link: { uid: number; side: string } | null; intruders: number; migrating: boolean }
let colonies: ColInfo[] = [], activeIdx = 0;
let savedAt = 0, tab = 'Hormiguero', lastPanel = 0, lastEventT = Infinity;
const scene = new NestScene();
new Phaser.Game({ type: Phaser.AUTO, parent: 'stage', backgroundColor: '#1d221c', scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' }, scene, banner: false });

const worker = new SimWorker();
const send = (m: ToWorker) => worker.postMessage(m);
const cmd = (command: Command) => send({ type: 'command', command });

function toast(msg: string, ms = 5000) {
  const d = document.createElement('div'); d.textContent = msg; $('#toast').append(d);
  while ($('#toast').children.length > 4) $('#toast').firstChild!.remove();
  setTimeout(() => d.remove(), ms);
}
function modal(html: string) { const m = $('#modal'); m.innerHTML = `<div>${html}</div>`; m.hidden = false; return m; }
const closeModal = () => { $('#modal').hidden = true; };

worker.onmessage = e => {
  const m = e.data;
  if (m.type === 'state') {
    const first = !state || state.uid !== m.state.uid;
    state = m.state; colonies = m.colonies ?? []; activeIdx = m.active ?? 0;
    if (m.history) {
      events = m.history.events; samples = m.history.samples;
      if (!first) for (const ev of events.filter(x => x.t > lastEventT && x.kind !== 'nacimiento').slice(-3)) toast(ev.msg);
      lastEventT = events.length ? events[events.length - 1].t : 0;
    }
    derived = m.derived;
    if (!['report', 'form'].includes($('#modal').dataset.kind ?? '')) closeModal();
    if (scene.sys?.isActive()) scene.sync(state!, derived.daylight, derived.alarm);
    header(); camHud();
    if (first) openTab(tab); else if (performance.now() - lastPanel > 1000) updatePanel();
  } else if (m.type === 'empty') { state = null; colonies = []; newGame(); }
  else if (m.type === 'saved') savedAt = m.at;
  else if (m.type === 'error') toast(m.msg, 15000);
  else if (m.type === 'progress') { $('#modal').dataset.kind = ''; modal(`<h2>Recuperando el tiempo transcurrido…</h2><div class="bar"><i style="width:${m.fraction * 100}%"></i></div><p class="mut">Se está simulando todo lo ocurrido en tu ausencia.</p>`); }
  else if (m.type === 'report') {
    const el = modal(`<h2>Mientras no estabas</h2><p>Han pasado <b>${fmtAge(m.seconds * 1000)}</b> de tiempo simulado.</p><table><tr><td>Huevos puestos</td><td>${m.laid}</td></tr><tr><td>Obreras nacidas</td><td>${m.births}</td></tr><tr><td>Muertes</td><td>${m.deaths}</td></tr></table><p><button id="ok">Ver el hormiguero</button></p>`);
    el.dataset.kind = 'report';
    $('#ok').onclick = () => { el.dataset.kind = ''; closeModal(); };
  }
};

function newGame(add = false) {
  if (!add) { $('#panel').hidden = true; $('#panel').innerHTML = ''; $('#card').hidden = true; charts.forEach(c => c.destroy()); charts = []; scene.selected = null; tab = 'Hormiguero'; }
  const el = modal(`<h2>${add ? 'Añadir otra colonia' : 'Nueva colonia'}</h2>
  <p class="row"><label>Especie <select id="sp">${Object.values(SPECIES).map(s => `<option value="${s.id}">${s.name} — ${s.common}</option>`).join('')}</select></label></p>
  <p class="mut" id="spd"></p>
  <p class="row"><label>Nombre <input type="text" id="nm" value="Mi colonia" maxlength="40"></label></p>
  <p class="row"><label>Inicio <select id="wk"><option value="20">Colonia joven: reina y 20 obreras</option><option value="60">Colonia establecida: reina y 60 obreras</option><option value="0">Fundación: solo la reina</option></select></label></p>
  <p class="row"><label>Hormiguero <select id="hb">${HABITAT_ORDER.map(h => `<option value="${h}">${HABITATS[h].name} — hasta ≈ ${HABITATS[h].capacity} obreras</option>`).join('')}</select></label></p>
  <p class="mut" id="hbd"></p>
  <p class="row"><label><input type="checkbox" id="spring" checked> La estación biológica empieza en primavera</label></p>
  <p class="mut">Si lo desmarcas, la colonia sigue el calendario real y puede empezar en reposo invernal, con muy poca actividad durante meses.</p>
  <p class="row"><button id="go" class="on">Instalar la colonia</button>${add ? '<button id="cancel">Cancelar</button>' : ''}<button id="imp">Importar partida…</button></p>`);
  const sel = $<HTMLSelectElement>('#sp', el), wk = $<HTMLSelectElement>('#wk', el);
  el.dataset.kind = 'form';
  const hb = $<HTMLSelectElement>('#hb', el), hdesc = () => { $('#hbd').textContent = HABITATS[hb.value as HabitatId].desc + ' ' + HABITATS[hb.value as HabitatId].note; };
  hb.onchange = hdesc; hb.value = 'tubo'; hdesc();
  $('#wk', el).addEventListener('change', () => { hb.value = +wk.value === 0 ? 'tubo' : +wk.value <= 20 ? 'yeso' : 'acrilico'; hdesc(); });
  if (add) $('#cancel', el).onclick = () => { el.dataset.kind = ''; closeModal(); };
  const desc = () => {
    const sp = SPECIES[sel.value as SpeciesId];
    $('#spd').textContent = sp.description + (sp.id === 'formica_rufa' ? ' Una reina sola no funda colonia: empieza con obreras.' : '');
    wk.options[2].disabled = sp.id === 'formica_rufa'; if (wk.selectedOptions[0].disabled) wk.value = '20';
  };
  sel.onchange = desc; desc();
  $('#go').onclick = () => {
    send({ type: add ? 'add' : 'new', options: { species: sel.value as SpeciesId, name: $<HTMLInputElement>('#nm').value.trim(), workers: +wk.value, seasonFromSpring: $<HTMLInputElement>('#spring').checked, habitat: hb.value as HabitatId } });
    el.dataset.kind = ''; closeModal();
    navigator.storage?.persist?.();
  };
  $('#imp', el).onclick = () => { el.dataset.kind = ''; importFile(); };
}
function importFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => { const f = i.files?.[0]; if (f) send({ type: 'import', json: await f.text() }); };
  i.click();
}

function header() {
  const s = state!;
  $('#colony').textContent = `${s.name} · ${SPECIES[s.species].name}`;
  $('#date').textContent = fmtDate(s.founded + s.t);
  $('#age').textContent = `antigüedad ${fmtAge(s.t)}${derived.diapause ? ' · reposo invernal' : derived.daylight > 0.1 ? ' · día' : ' · noche'}`;
  document.querySelectorAll<HTMLButtonElement>('.speed button').forEach(b => b.classList.toggle('on', b.dataset.speed ? !s.paused && s.speed === +b.dataset.speed : s.paused));
  const n = (st: string) => s.brood.filter(b => b.stage === st).length;
  const avg = (k: 'temp' | 'hum') => s.chambers.reduce((a, c) => a + c[k], 0) / s.chambers.length;
  const q = s.queens[0];
  const chips: [string, string][] = [
    ['Población', String(s.workers.length + s.queens.length)], ['Reina', q ? `${Math.round(q.health * 100)} %` : 'muerta'], ['Huevos', String(n('egg'))], ['Larvas', String(n('larva'))], ['Pupas', String(n('pupa'))],
    ['Temp. media', avg('temp').toFixed(1) + ' °C'], ['Humedad media', avg('hum').toFixed(0) + ' %'], ['Agua', `${s.stores.water.toFixed(0)} mg · depósito ${s.reservoir.toFixed(0)} %`],
    ['Alimento', SPECIES[s.species].granivore ? `${s.stores.seed.toFixed(0)} mg semillas · ${s.stores.protein.toFixed(0)} prot.` : `${s.stores.carb.toFixed(0)} azúc. · ${s.stores.protein.toFixed(0)} prot.`],
  ];
  $('#hud').innerHTML = chips.map(([k, v]) => `<div class="chip"><small>${k}</small><b>${v}</b></div>`).join('');
  updateCard();
}

function individualBase(id: number): string {
  const s = state!;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const where = (at: string) => at === 'arena' ? 'Zona de forrajeo' : s.chambers.find(c => c.id === at)?.name ?? at;
  const age = (born: number) => fmtAge(s.t - born);
  const g = (x: { size: number; speed: number; longevity: number; threshold: number }) => row('Genética', `talla ${x.size.toFixed(2)} · veloc. ${x.speed.toFixed(2)} · longev. ${x.longevity.toFixed(2)} · umbral ${x.threshold.toFixed(2)}`);
  const q = s.queens.find(q => q.id === id);
  if (q) return `<h2>Reina #${q.id}</h2><table>${row('Edad', fmtAge(s.t - q.born))}${row('Salud', pct(q.health))}${row('Energía', pct(q.energy))}${row('Hidratación', pct(q.hydration))}${row('Nutrición proteica', pct(q.protein))}${row('Reservas de fundación', pct(q.reserves))}${row('Estado reproductivo', derived.diapause ? 'Puesta detenida (reposo)' : s.workers.length === 0 ? 'Fundación claustral' : 'Fecundada, en puesta según condiciones')}${row('Huevos puestos', String(q.eggsLaid))}${row('Puesta últimos 7 días', String(q.layLog.filter(l => l.day > s.t / DAY - 7).reduce((a, l) => a + l.n, 0)))}${row('Esperanza de vida modelada', (q.lifeDays / 365).toFixed(1) + ' años')}${row('Ubicación', where(q.at))}${g(q.genome)}</table>`;
  const w = s.workers.find(w => w.id === id);
  if (w) return `<h2>${w.caste === 'gine' ? 'Princesa' : w.caste === 'macho' ? 'Macho' : 'Obrera ' + w.caste} #${w.id}</h2><table>${row('Edad', age(w.born))}${row('Tamaño', w.mm.toFixed(1) + ' mm')}${row('Salud', pct(w.health))}${row('Energía', pct(w.energy))}${row('Hambre', pct(1 - w.energy))}${row('Hidratación', pct(w.hydration))}${row('Tarea actual', TASKS[w.task])}${row('Actividad', w.path.length ? 'Desplazándose' : w.task === 'descanso' ? 'En reposo' : 'Activa')}${row('Carga', w.carry ? `${w.carry.mg.toFixed(1)} mg de ${FOODS[w.carry.food].name}` : '—')}${row('Ubicación', where(w.at))}${row('Viajes con carga', String(w.trips))}${row('Madre', '#' + w.motherId)}${g(w.genome)}</table>`;
  const b = s.brood.find(b => b.id === id);
  if (b) return `<h2>${STAGE[b.stage]} #${b.id}</h2><table>${row('Edad total', age(b.born))}${row('En esta fase', age(b.stageStart))}${row('Desarrollo de la fase', pct(b.progress) + (b.progress * 100).toFixed(0) + ' %')}${row('Duración de referencia', `${SPECIES[s.species].devDays[b.stage]} días a ${SPECIES[s.species].devRefTemp} °C`)}${row('Salud', pct(b.health))}${b.stage === 'larva' ? row('Alimentación', b.fed >= b.progress ? 'Suficiente' : '<span class="warn">Falta proteína</span>') : ''}${row('Cámara', where(b.chamber))}${row('Madre', '#' + b.motherId)}${g(b.genome)}</table>`;
  return `<p>El individuo #${id} ya no está vivo.</p>`;
}
const dstr = (t: number) => fmtDate(t);
function storyHtml(a: { story?: [number, string][] }) {
  const st = a.story ?? [];
  return st.length ? `<h3>Historia</h3><ul class="story">${[...st].reverse().map(([t, m]) => `<li><small>${dstr(t)}</small> ${esc(m)}</li>`).join('')}</ul>` : '<p class="mut">Sin hechos destacados registrados todavía. Se anotan los de las favoritas y las que tienen nombre.</p>';
}
function individual(id: number): string {
  const s = state!, row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const it = s.intruders.find(i => i.id === id);
  if (it) {
    const d = INTRUDERS[it.type], where = it.at === 'arena' ? 'Zona de forrajeo' : s.chambers.find(c => c.id === it.at)?.name ?? it.at;
    const rival = it.type === 'rival' && it.species ? `${row('Procede de', 'colonia vecina (' + SPECIES[it.species].name + ')')}` : '';
    return `<h2>${esc(d.name)} #${it.id}</h2><p>${esc(d.desc)}</p><table>${row('Vida', pct(it.hp / it.maxHp))}${row('Estado', it.state === 'huye' ? 'Huyendo' : it.state === 'regresa' ? 'Regresando a su territorio' : 'Merodeando')}${row('Lugar', where)}${row('Tamaño', it.mm.toFixed(1) + ' mm')}${row('Tiempo en el terrario', fmtAge(it.age * 1000))}${row('Bajas causadas', String(it.kills))}${rival}${row('Ataque / blindaje', it.type === 'rival' ? 'según el tamaño y las armas de su especie' : `${d.atk} / ${Math.round(d.armor * 100)} % <span class="mut">(aproximado)</span>`)}</table>`;
  }
  const dc = s.decor.find(d => d.id === id);
  if (dc) return `<h2>${{ piedra: 'Piedra', rama: 'Rama', corcho: 'Corteza de corcho', musgo: 'Musgo', planta: 'Planta', monticulo: 'Montículo de arena' }[dc.type]} #${dc.id}</h2><p class="mut">${['piedra', 'rama', 'monticulo'].includes(dc.type) ? 'Obstáculo: las obreras y los intrusos la rodean.' : 'Elemento decorativo: no altera el comportamiento de la colonia.'}</p>`;
  let h = individualBase(id);
  const a = s.queens.find(q => q.id === id) ?? s.workers.find(w => w.id === id);
  if (a) {
    const w = s.workers.find(w => w.id === id);
    h += `<table>${a.nick ? row('Nombre', esc(a.nick) + (a.pet ? ' ★ favorita' : '')) : ''}${w ? row('Bajas causadas', String(w.kills ?? 0)) : ''}${w?.fight ? row('Ahora', 'defendiendo la colonia') : ''}${w?.haul ? row('Ahora', 'transportando una cría en la mudanza') : ''}</table>` + storyHtml(a);
  }
  return h;
}
let cardFor: number | null = null;
function updateCard() {
  const c = $('#card'), id = scene.selected;
  c.hidden = id === null || !state;
  if (c.hidden) { cardFor = null; return; }
  if (cardFor !== id || !$('#cardbody', c)) {
    cardFor = id;
    const s = state!, a = s.queens.find(q => q.id === id) ?? s.workers.find(w => w.id === id), it = s.intruders.find(i => i.id === id), dc = s.decor.find(d => d.id === id);
    c.innerHTML = `<div class="row"><button id="follow">Seguir</button><button id="lupa">Lupa</button><button id="close">Cerrar</button></div><div id="cardedit">${
      a ? `<div class="row"><input id="nick" maxlength="24" placeholder="Ponle un nombre" value="${esc(a.nick ?? '')}"><label><input type="checkbox" id="petck" ${a.pet ? 'checked' : ''}> Favorita</label><button id="nicksave">Guardar</button></div>`
      : it && it.at === 'arena' && it.type !== 'rival' ? '<div class="row"><button id="rmi">Retirar con las pinzas</button></div>' : dc ? '<div class="row"><button id="rmd">Quitar</button></div>' : ''}</div><div id="cardbody"></div>`;
    $('#follow').onclick = () => { scene.follow = !scene.follow; if (scene.follow) scene.cameras.main.setZoom(Math.max(3, scene.cameras.main.zoom)); };
    $('#lupa').onclick = () => { const o = scene.positionOf(id!); if (o) scene.focusOn(o.x, o.y, 8); };
    $('#close').onclick = () => { scene.selected = null; updateCard(); };
    if (a) $('#nicksave').onclick = () => cmd({ type: 'nick', kind: s.queens.some(q => q.id === id) ? 'queen' : 'worker', id: id!, name: $<HTMLInputElement>('#nick').value, pet: $<HTMLInputElement>('#petck').checked || !!$<HTMLInputElement>('#nick').value.trim() });
    if (it) $('#rmi')?.addEventListener('click', () => { cmd({ type: 'removeIntruder', id: id! }); scene.selected = null; updateCard(); });
    if (dc) $('#rmd').onclick = () => { cmd({ type: 'removeDecor', id: id! }); scene.selected = null; updateCard(); };
  }
  $('#follow').classList.toggle('on', scene.follow);
  setHTML($('#cardbody'), individual(id!));
}
scene.onSelect = () => updateCard();

/* ---------- paneles: build() crea controles una vez; update() refresca datos ---------- */
type Panel = { build(el: HTMLElement): void; update?(el: HTMLElement): void };
let charts: Chart[] = [];
const slider = (key: string, label: string, min: number, max: number, step: number, value: number, unit: string) =>
  `<label class="slider"><span>${label}</span><output>${value}${unit}</output><input type="range" data-ctl="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
let filter = { stage: 'obreras', task: '', q: '' }, range = 7, compare = false, evKind = '';

const PANELS: Record<string, Panel> = {
  Colonia: {
    build(el) {
      const sp = SPECIES[state!.species];
      el.innerHTML = `<h2>Censo de la colonia</h2><div id="census"></div><h3>Ficha: ${sp.name}</h3><p>${sp.description}</p><table>${[
        ['Desarrollo (huevo / larva / pupa)', `${sp.devDays.egg} / ${sp.devDays.larva} / ${sp.devDays.pupa} días a ${sp.devRefTemp} °C`], ['Obreras / reina', `${sp.workerMm[0]}–${sp.workerMm[1]} mm / ${sp.queenMm} mm`],
        ['Temperatura óptima', sp.tempOpt.join('–') + ' °C'], ['Humedad del nido', sp.humOpt.join('–') + ' %'], ['Alimentación', sp.diet], ['Actividad', sp.activity === 'ambas' ? 'Diurna y nocturna' : sp.activity],
        ['Comportamiento', sp.behaviour], ['Tamaño máximo de colonia', '≈ ' + sp.maxColony.toLocaleString('es-ES')], ['Reinas', sp.queens], ['Reproducción', sp.reproduction], ['Pupa', sp.cocoon ? 'En capullo' : 'Desnuda'],
        ['Reposo invernal', `meses ${sp.diapause.startMonth}–${sp.diapause.endMonth}, ≈ ${sp.diapause.temp} °C`], ['Vida (obrera / reina)', `≈ ${sp.workerLifeDays} días / ≈ ${sp.queenLifeYears} años`],
      ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table><h3>Fiabilidad de los datos</h3><table>${sp.evidence.map(e => `<tr><td>${e.param}</td><td class="${e.confidence === 'estimado' ? 'warn' : ''}">${e.confidence === 'criador' ? 'ficha de criador' : e.confidence === 'divulgacion' ? 'enciclopedia' : 'estimado'}${e.source ? ` · <a href="${e.source}" target="_blank" rel="noopener">fuente</a>` : ''}</td></tr>`).join('')}</table>
      <p class="mut">Ninguna cifra procede de una revisión científica propia. Las reglas de tareas, feromonas, mortalidad y ambiente son hipótesis simplificadas.</p>`;
    },
    update(el) {
      const s = state!, count = <T>(a: T[], f: (x: T) => string) => a.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>);
      const table = (title: string, data: Record<string, number>) => `<h3>${title}</h3><table>${Object.entries(data).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('') || '<tr><td class="mut">Ninguno</td></tr>'}</table>`;
      $('#census', el).innerHTML = table('Población', { Reinas: s.queens.length, Obreras: s.workers.length, ...count(s.brood, b => STAGE[b.stage] + 's') }) + table('Tareas ahora', count(s.workers, w => TASKS[w.task])) + table('Tamaños', count(s.workers, w => w.caste)) +
        table('Registro total', { 'Huevos puestos': s.totals.laid, 'Adultos nacidos': s.totals.births, Muertes: s.totals.deaths }) + table('Causas de muerte', s.totals.causes);
    },
  },
  Colonias: {
    build(el) {
      el.innerHTML = `<h2>Mis colonias</h2><div id="clist"></div><div class="row"><button id="addc" class="on">Añadir otra colonia…</button></div>
      <h3>Nombre de la colonia activa</h3><div class="row"><input id="rn" maxlength="40" value="${esc(state!.name)}"><button id="rnb">Cambiar nombre</button></div>
      <h3>Duelo entre colonias</h3><div id="duel"></div>
      <p class="mut">Las colonias que no estás mirando siguen su vida de forma estadística (sin movimiento individual). Las enlazadas por un puente se simulan con detalle las dos.</p>`;
      $('#addc', el).onclick = () => newGame(true);
      $('#rnb', el).onclick = () => cmd({ type: 'rename', name: $<HTMLInputElement>('#rn', el).value });
      $('#clist', el).onclick = e => {
        const t = e.target as HTMLElement, i = t.dataset.open, r = t.dataset.del;
        if (i !== undefined) send({ type: 'switch', index: +i });
        if (r !== undefined) { if (t.dataset.sure) send({ type: 'remove', index: +r }); else { t.dataset.sure = '1'; t.textContent = '¿Seguro?'; setTimeout(() => { delete t.dataset.sure; t.textContent = 'Quitar'; }, 4000); } }
      };
    },
    update(el) {
      const s = state!;
      setHTML($('#clist', el), `<table><tr><th></th><th>Colonia</th><th>Hormiguero</th><th>Pobl.</th><th></th></tr>${colonies.map(c => `<tr class="${c.i === activeIdx ? 'sel' : ''}"><td>${c.i === activeIdx ? '●' : ''}</td><td>${esc(c.name)}<br><small>${SPECIES[c.species].name}${c.link ? ' · enlazada' : ''}${c.migrating ? ' · en mudanza' : ''}${c.intruders ? ' · ' + c.intruders + ' intruso(s)' : ''}</small></td><td>${HABITATS[c.habitat].name}</td><td>${c.workers}</td><td>${c.i === activeIdx ? '' : `<button data-open="${c.i}">Abrir</button>`}${colonies.length > 1 ? `<button data-del="${c.i}">Quitar</button>` : ''}</td></tr>`).join('')}</table>`);
      const me = colonies.find(c => c.i === activeIdx), partner = colonies.find(c => c.uid === s.link?.uid), free = colonies.filter(c => c.i !== activeIdx && !c.link);
      setHTML($('#duel', el), s.link && partner ? `<p>Puente tendido con <b>${esc(partner.name)}</b> (${SPECIES[partner.species].name}). Tensión: ${(s.war * 100).toFixed(0)} % ${pct(s.war)}</p><table><tr><td>Bajas enemigas</td><td>${s.trophy.kills}</td></tr><tr><td>Bajas propias en combate</td><td>${s.trophy.losses}</td></tr><tr><td>Visitantes recibidos</td><td>${s.trophy.invaders}</td></tr></table><div class="row"><button id="unl">Retirar el puente</button></div>`
        : !me || me.link ? '' : free.length ? `<p class="mut">Un puente une la zona de forrajeo de dos colonias: las exploradoras cruzan, se encuentran y pueden pelear, regresar heridas o morir. Cuantas más peleas, más tensión y más obreras cruzan.</p><div class="row"><select id="partner">${free.map(c => `<option value="${c.uid}">${esc(c.name)} — ${SPECIES[c.species].name}</option>`).join('')}</select><button id="lnk">Tender puente</button></div>` : '<p class="mut">Necesitas al menos otra colonia sin enlazar. Añade una desde el botón de arriba.</p>');
      const l = $('#lnk', el); if (l) l.onclick = () => send({ type: 'link', a: s.uid, b: +$<HTMLSelectElement>('#partner', el).value });
      const u = $('#unl', el); if (u) u.onclick = () => send({ type: 'unlink', uid: s.uid });
    },
  },
  Terrario: {
    build(el) {
      el.innerHTML = `<h2>Terrario</h2><div id="hab"></div><h3>Cambiar de hormiguero (mudanza real)</h3><div id="moves"></div>
      <h3>Decoración de la zona de forrajeo</h3><div class="grid" id="dec">${([['piedra', 'Piedra'], ['rama', 'Rama'], ['corcho', 'Corteza de corcho'], ['musgo', 'Musgo'], ['planta', 'Planta'], ['monticulo', 'Montículo de arena']] as [DecorType, string][]).map(([k, n]) => `<button data-dec="${k}">${n}</button>`).join('')}</div>
      <p class="mut">Pulsa un elemento y haz clic en la zona de forrajeo para colocarlo (máximo 24). Piedras, ramas y montículos son obstáculos reales para las hormigas y los intrusos; el resto es solo decorativo. Para quitarlos, selecciónalos y pulsa «Quitar».</p>
      <h3>Herramientas</h3><p class="mut"><b>Pinzas</b> (barra bajo el hormiguero): clic en un alimento, una obrera, una cría o un intruso para cogerlo y clic en otro lugar para soltarlo. Solo se admite soltar dentro de la zona de forrajeo o de una cámara. <b>Lupa</b> (en la ficha de un individuo) acerca la cámara. <b>Foto</b> guarda la vista actual como imagen.</p>`;
      el.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach(b => b.onclick = () => {
        setTool('sel'); scene.placing = scene.placing === b.dataset.dec ? null : b.dataset.dec as DecorType; modeLabel();
        if (scene.placing && innerWidth < 900) $('#panel').hidden = true;
      });
      $('#moves', el).onclick = e => { const t = (e.target as HTMLElement).dataset.to; if (t) { cmd({ type: 'relocate', to: t as HabitatId }); setTimeout(updatePanel, 200); } };
    },
    update(el) {
      const s = state!, h = HABITATS[s.habitat], ratio = s.workers.length / h.capacity, row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
      const mig = s.migration ? (() => { const left = s.brood.filter(b => b.chamber.startsWith('x')).length, q = s.queens.some(q => q.at.startsWith('x')); return `<p class="warn">Mudanza en curso desde «${HABITATS[s.migration.from].name}»: quedan ${left} crías por trasladar, ${q ? 'la reina sigue en el hormiguero antiguo' : 'la reina ya está en el nuevo'} y ${s.workers.filter(w => w.haul).length} obreras están transportando cría ahora.</p>`; })() : '';
      setHTML($('#hab', el), `<p><b>${h.name}</b>. ${h.desc}</p>${mig}<table>${row('Ocupación', `${s.workers.length} de ≈ ${h.capacity} obreras cómodas ${pct(Math.min(1, ratio))}${ratio > 1.15 ? '<span class="warn"> hacinamiento</span>' : ratio > 0.9 ? '<span class="warn"> casi lleno</span>' : ''}`)}${row('Humedad por el material', h.wick ? Math.round(h.wick * 100) + ' % repartida a todas las cámaras' : 'solo en la cámara húmeda')}${row('Consumo del depósito de agua', 'x' + h.drain)}${row('Inercia térmica', 'x' + h.thermal)}${row('Material', h.opaque ? 'opaco (oscuridad natural)' : 'transparente')}${row('Cámaras', `${s.chambers.filter(c => !c.id.startsWith('x')).length}${h.expandable ? '' : ' (no se pueden ampliar)'}`)}${row('Elementos de decoración', `${s.decor.length} / 24`)}</table><p class="mut">${h.note} Capacidades y propiedades son valores orientativos del modelo (confianza: estimado).</p>`);
      setHTML($('#moves', el), HABITAT_ORDER.filter(x => x !== s.habitat).map(x => `<div class="hab"><b>${HABITATS[x].name}</b> <small>hasta ≈ ${HABITATS[x].capacity} obreras</small><br><span class="mut">${HABITATS[x].desc}</span><br><button data-to="${x}" ${s.migration ? 'disabled' : ''}>Mudar la colonia aquí</button></div>`).join('') + '<p class="mut">Al mudarse, el hormiguero actual queda como anexo conectado: las obreras recogen la cría una a una, la reina se traslada cuando casi toda está en el nuevo y el anexo desaparece al quedar vacío.</p>');
      el.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach(b => b.classList.toggle('on', scene.placing === b.dataset.dec));
    },
  },
  Amenazas: {
    build(el) {
      el.innerHTML = `<h2>Amenazas e intrusos</h2><p class="mut">Los intrusos son animales vivos con vida, tamaño y ataque propios. Las obreras los detectan, dan la alarma y se reclutan según el nivel de amenaza, la distancia y su umbral de respuesta. Si vencen, el cuerpo se aprovecha; si pierden, hay bajas y pueden perderse crías o la reina. Todos los valores son aproximados.</p>
      <div class="grid" id="rel">${RELEASABLE.map(k => `<button data-rel="${k}">${INTRUDERS[k].name}<small>${INTRUDERS[k].mm} mm · vida ${INTRUDERS[k].hp} · ${INTRUDERS[k].raids ? 'ataca el nido' : INTRUDERS[k].flees ? 'tiende a huir' : 'defensivo'}</small></button>`).join('')}</div>
      <h3>Ahora mismo</h3><div id="intr"></div><h3>Defensa de la colonia</h3><div id="defn"></div>`;
      el.querySelectorAll<HTMLButtonElement>('[data-rel]').forEach(b => b.onclick = () => { cmd({ type: 'spawn', kind: b.dataset.rel! }); setTimeout(updatePanel, 200); });
      $('#intr', el).onclick = e => { const t = e.target as HTMLElement; if (t.dataset.rm) cmd({ type: 'removeIntruder', id: +t.dataset.rm }); if (t.dataset.go) { scene.selected = +t.dataset.go; scene.follow = true; scene.cameras.main.setZoom(3); updateCard(); if (innerWidth < 900) $('#panel').hidden = true; } };
    },
    update(el) {
      const s = state!, where = (at: string) => at === 'arena' ? 'Zona de forrajeo' : s.chambers.find(c => c.id === at)?.name ?? at;
      setHTML($('#intr', el), s.intruders.length ? `<table><tr><th>Intruso</th><th>Vida</th><th>Lugar</th><th>Bajas</th><th></th></tr>${s.intruders.map(i => `<tr><td>${esc(INTRUDERS[i.type].name)}${i.type === 'rival' ? ' <small>(colonia vecina)</small>' : ''}</td><td>${Math.round(i.hp / i.maxHp * 100)} %</td><td>${where(i.at)}</td><td>${i.kills}</td><td><button data-go="${i.id}">Ver</button>${i.at === 'arena' && i.type !== 'rival' ? `<button data-rm="${i.id}">Retirar</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="mut">No hay intrusos.</p>');
      const wp = WEAPONS[s.species], def = s.workers.filter(w => w.fight).length, al = Object.entries(derived.alarm).filter(([, v]) => v >= 0.1);
      setHTML($('#defn', el), `<table><tr><td>Defensoras en combate o acudiendo</td><td>${def} de ${s.workers.length}</td></tr><tr><td>Alarma</td><td>${al.length ? al.map(([k, v]) => `${k === 'arena' ? 'zona de forrajeo' : s.chambers.find(c => c.id === k)?.name ?? k} ${Math.round(Math.min(1, v) * 100)} %`).join(' · ') : 'sin alarma'}</td></tr><tr><td>Armas de ${SPECIES[s.species].name}</td><td>${wp.note} <span class="mut">(aproximado)</span></td></tr><tr><td>Intrusos abatidos</td><td>${s.trophy.kills}</td></tr><tr><td>Obreras caídas en combate</td><td>${s.trophy.losses}</td></tr><tr><td>Intrusos recibidos</td><td>${s.trophy.invaders}</td></tr></table>`);
    },
  },
  'Alimentación': {
    build(el) {
      const cats = ['Proteínas', 'Carbohidratos', 'Semillas', 'Agua'] as const;
      el.innerHTML = `<h2>Alimentación y agua</h2><p class="mut">El alimento se coloca en la zona de forrajeo. Las obreras deben encontrarlo y transportarlo.</p>` +
        cats.map(c => `<h3>${c}</h3><div class="grid">${Object.entries(FOODS).filter(([, f]) => f.cat === c).map(([k, f]) => `<button data-feed="${k}">${f.name}<small>${f.mg} mg · P ${Math.round(f.protein * 100)} G ${Math.round(f.fat * 100)} C ${Math.round(f.carb * 100)} A ${Math.round(f.water * 100)} % · dura ${f.spoilHours >= 72 ? Math.round(f.spoilHours / 24) + ' d' : f.spoilHours + ' h'}</small><small data-acc="${k}"></small></button>`).join('')}</div>`).join('') +
        '<h3>En la zona de forrajeo</h3><div id="foods"></div><h3>Reservas del nido</h3><div id="stores"></div>';
      for (const k in FOODS) {
        const sp = state!.species === 'messor_barbarus', c = FOODS[k].cat;
        const a = c === 'Semillas' ? (sp ? 'Alta' : 'No las consume') : c === 'Carbohidratos' ? (sp ? 'Baja' : 'Alta') : c === 'Agua' ? 'Alta' : k === 'gelatina' && sp ? 'Baja' : 'Alta';
        $(`[data-acc="${k}"]`, el).textContent = 'Aceptación: ' + a;
      }
      el.querySelectorAll<HTMLButtonElement>('[data-feed]').forEach(b => b.onclick = () => { cmd({ type: 'feed', food: b.dataset.feed! }); setTimeout(updatePanel, 150); });
      $('#foods', el).onpointerdown = e => { const id = (e.target as HTMLElement).dataset.rm; if (id) cmd({ type: 'removeFood', id: +id }); };
    },
    update(el) {
      const s = state!;
      setHTML($('#foods', el), s.foods.length ? `<table>${s.foods.map(f => `<tr><td>${FOODS[f.type].name}</td><td>${f.mg.toFixed(0)}/${f.initialMg} mg</td><td>${f.found ? 'localizado' : 'sin descubrir'}</td><td>${fmtAge(f.age * 1000)}</td><td><button data-rm="${f.id}">Retirar</button></td></tr>`).join('')}</table>` : '<p class="mut">Vacía.</p>');
      $('#stores', el).innerHTML = `<table>${[['Proteína', s.stores.protein], ['Azúcares y grasas', s.stores.carb], ['Semillas', s.stores.seed], ['Agua', s.stores.water], ['Residuos', s.stores.waste]].map(([k, v]) => `<tr><td>${k}</td><td>${(v as number).toFixed(1)} mg</td></tr>`).join('')}</table>`;
    },
  },
  Ambiente: {
    build(el) {
      const c = state!.controls;
      el.innerHTML = `<h2>Ambiente</h2><div id="chambers"></div>
      <h3>Sala</h3>${slider('roomTemp', 'Temperatura de la sala', 10, 32, 0.5, c.roomTemp, ' °C')}${slider('heater', 'Manta térmica (lado derecho)', 0, 8, 0.5, c.heater, ' °C')}${slider('dailySwing', 'Oscilación diaria', 0, 8, 0.5, c.dailySwing, ' °C')}${slider('roomHum', 'Humedad de la sala', 20, 80, 1, c.roomHum, ' %')}${slider('ventilation', 'Ventilación', 0, 1, 0.05, c.ventilation, '')}
      <div class="row"><label><input type="checkbox" id="cover" ${c.cover ? 'checked' : ''}> Cubierta roja (protege de la luz)</label></div>
      <div class="row"><label><input type="checkbox" id="dia" ${c.followDiapause ? 'checked' : ''}> Reposo invernal estacional</label></div>
      <h3>Acciones</h3><div class="row"><button id="refill">Rellenar depósito de agua</button><button id="clean">Limpiar basurero</button><button id="expand">Abrir nueva cámara</button></div>
      <div class="row"><select id="mch">${state!.chambers.map(x => `<option value="${x.id}">${x.name}</option>`).join('')}</select><button id="mist">Humedecer cámara</button></div>`;
      el.querySelectorAll<HTMLInputElement>('[data-ctl]').forEach(i => {
        i.oninput = () => { (i.parentElement!.querySelector('output')!).textContent = i.value + i.dataset.unit; };
        i.onchange = () => cmd({ type: 'controls', patch: { [i.dataset.ctl!]: +i.value } });
      });
      $<HTMLInputElement>('#cover', el).onchange = e => cmd({ type: 'controls', patch: { cover: (e.target as HTMLInputElement).checked } });
      $<HTMLInputElement>('#dia', el).onchange = e => cmd({ type: 'controls', patch: { followDiapause: (e.target as HTMLInputElement).checked } });
      $('#refill', el).onclick = () => cmd({ type: 'refill' });
      $('#clean', el).onclick = () => cmd({ type: 'clean' });
      if (!HABITATS[state!.habitat].expandable) { const x = $<HTMLButtonElement>('#expand', el); x.disabled = true; x.title = 'Este hormiguero no se puede ampliar: hay que mudarse (panel Terrario).'; }
      $('#expand', el).onclick = () => { cmd({ type: 'expand' }); setTimeout(() => openTab('Ambiente'), 300); };
      $('#mist', el).onclick = () => cmd({ type: 'mist', chamber: $<HTMLSelectElement>('#mch', el).value });
    },
    update(el) {
      const s = state!, sp = SPECIES[s.species];
      const mark = (v: number, [a, b]: [number, number], d: number) => `<span class="${v < a - d || v > b + d ? 'warn' : ''}">${v.toFixed(d > 2 ? 0 : 1)}</span>`;
      $('#chambers', el).innerHTML = `<table><tr><th>Cámara</th><th>°C</th><th>HR %</th><th>Sustrato</th><th>Aire</th></tr>${s.chambers.map(c => `<tr><td>${c.name}</td><td>${mark(c.temp, sp.tempOpt, 1)}</td><td>${mark(c.hum, sp.humOpt, 5)}</td><td>${pct(c.moisture)}</td><td>${pct(c.air)}</td></tr>`).join('')}</table><p class="mut">Óptimo: ${sp.tempOpt.join('–')} °C, ${sp.humOpt.join('–')} % HR. Depósito de agua: ${s.reservoir.toFixed(0)} %. Luz: ${(derived.daylight * 100).toFixed(0)} %.</p>`;
    },
  },
  'Estadísticas': {
    build(el) {
      el.innerHTML = `<h2>Estadísticas</h2><div class="row"><select id="range">${[[1, '24 horas'], [7, '7 días'], [30, '30 días'], [365, '1 año'], [0, 'Todo']].map(([v, l]) => `<option value="${v}" ${range === v ? 'selected' : ''}>${l}</option>`).join('')}</select><label><input type="checkbox" id="cmp" ${compare ? 'checked' : ''}> Comparar con el periodo anterior</label></div><p class="mut">Una muestra cada 6 horas simuladas.</p><div id="summary"></div><div id="charts"></div>`;
      $<HTMLSelectElement>('#range', el).onchange = e => { range = +(e.target as HTMLSelectElement).value; openTab(tab); };
      $<HTMLInputElement>('#cmp', el).onchange = e => { compare = (e.target as HTMLInputElement).checked; openTab(tab); };
      const defs: [string, [keyof Sample, string][], 'line' | 'bar'][] = [
        ['Población', [['workers', 'Obreras']], 'line'], ['Prole', [['eggs', 'Huevos'], ['larvae', 'Larvas'], ['pupae', 'Pupas']], 'line'],
        ['Nacimientos y muertes', [['births', 'Nacimientos'], ['deaths', 'Muertes']], 'bar'], ['Puesta', [['laid', 'Huevos']], 'bar'], ['Consumo (mg)', [['eaten', 'Consumido']], 'bar'],
        ['Reservas (mg)', [['protein', 'Proteína'], ['carb', 'Azúcares'], ['seed', 'Semillas'], ['water', 'Agua']], 'line'], ['Temperatura (°C)', [['temp', 'Media del nido']], 'line'], ['Humedad (%)', [['hum', 'Media del nido']], 'line'],
      ];
      const colors = ['#b9d17a', '#e3a24b', '#6fb7d8', '#d98b8b'];
      const now = state!.founded + state!.t, span = range ? range * DAY : state!.t + DAY;
      const cur = samples.filter(x => x.t > now - span), prev = compare && range ? samples.filter(x => x.t <= now - span && x.t > now - 2 * span) : [];
      for (const [title, series, type] of defs) {
        const box = document.createElement('div'); box.innerHTML = `<h3>${title}</h3><div class="chart"><canvas></canvas></div>`; $('#charts', el).append(box);
        const datasets = series.map(([k, label], i) => ({ label, data: cur.map(x => x[k]), borderColor: colors[i], backgroundColor: colors[i], borderWidth: 1.5, pointRadius: 0, borderDash: [] as number[] }));
        if (prev.length) series.forEach(([k, label], i) => datasets.push({ label: label + ' (anterior)', data: cur.map((_, j) => prev[j - (cur.length - prev.length)]?.[k] as number), borderColor: colors[i], backgroundColor: colors[i] + '55', borderWidth: 1, pointRadius: 0, borderDash: [4, 4] }));
        charts.push(new Chart($<HTMLCanvasElement>('canvas', box), { type, data: { labels: cur.map(x => new Date(x.t).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })), datasets }, options: { animation: false, maintainAspectRatio: false, scales: { x: { ticks: { maxTicksLimit: 7 } } }, plugins: { legend: { labels: { boxWidth: 10 } } } } }));
      }
      const sum = (a: Sample[], k: 'births' | 'deaths' | 'laid' | 'eaten') => a.reduce((t, x) => t + x[k], 0);
      $('#summary', el).innerHTML = `<table><tr><th></th><th>Periodo</th>${prev.length ? '<th>Anterior</th>' : ''}</tr>${([['births', 'Nacimientos'], ['deaths', 'Muertes'], ['laid', 'Huevos puestos'], ['eaten', 'Consumo (mg)']] as const).map(([k, l]) => `<tr><td>${l}</td><td>${sum(cur, k).toFixed(0)}</td>${prev.length ? `<td>${sum(prev, k).toFixed(0)}</td>` : ''}</tr>`).join('')}</table>${compare && !prev.length ? '<p class="mut">Aún no hay un periodo anterior completo con datos.</p>' : ''}`;
    },
  },
  Individuos: {
    build(el) {
      el.innerHTML = `<h2>Individuos</h2><div class="row"><select id="st">${[['obreras', 'Obreras'], ['reina', 'Reina'], ['egg', 'Huevos'], ['larva', 'Larvas'], ['pupa', 'Pupas']].map(([v, l]) => `<option value="${v}" ${filter.stage === v ? 'selected' : ''}>${l}</option>`).join('')}</select><select id="tk"><option value="">Todas las tareas</option>${Object.entries(TASKS).map(([v, l]) => `<option value="${v}" ${filter.task === v ? 'selected' : ''}>${l}</option>`).join('')}</select><input type="number" id="qid" placeholder="ID" value="${filter.q}" style="width:90px"></div><div id="list"></div>`;
      $<HTMLSelectElement>('#st', el).onchange = e => { filter.stage = (e.target as HTMLSelectElement).value; updatePanel(); };
      $<HTMLSelectElement>('#tk', el).onchange = e => { filter.task = (e.target as HTMLSelectElement).value; updatePanel(); };
      $<HTMLInputElement>('#qid', el).oninput = e => { filter.q = (e.target as HTMLInputElement).value; updatePanel(); };
      $('#list', el).onpointerdown = e => { const tr = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]'); if (tr) { scene.selected = +tr.dataset.id!; scene.follow = true; scene.cameras.main.setZoom(3.5); updateCard(); if (innerWidth < 900) openTab('Hormiguero'); } };
    },
    update(el) {
      const s = state!;
      const rows: [number, string, string, string][] = filter.stage === 'reina' ? s.queens.map(q => [q.id, 'Reina', fmtAge(s.t - q.born), `${Math.round(q.health * 100)} %`])
        : filter.stage === 'obreras' ? s.workers.filter(w => !filter.task || w.task === filter.task).map(w => [w.id, TASKS[w.task], fmtAge(s.t - w.born), `${Math.round(w.health * 100)} %`])
        : s.brood.filter(b => b.stage === filter.stage).map(b => [b.id, `${Math.round(b.progress * 100)} % de la fase`, fmtAge(s.t - b.born), `${Math.round(b.health * 100)} %`]);
      const found = rows.filter(r => !filter.q || String(r[0]).startsWith(filter.q));
      setHTML($('#list', el), `<p class="mut">${found.length} individuos${found.length > 200 ? ' (se muestran 200; filtra por ID)' : ''}</p><table><tr><th>ID</th><th>Estado</th><th>Edad</th><th>Salud</th></tr>${found.slice(0, 200).map(r => `<tr data-id="${r[0]}"><td>#${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table>`);
    },
  },
  Historial: {
    build(el) {
      el.innerHTML = `<h2>Historial</h2><select id="kind"><option value="">Todo</option>${['puesta', 'desarrollo', 'nacimiento', 'muerte', 'forrajeo', 'reserva', 'ambiente', 'colonia', 'combate'].map(k => `<option ${evKind === k ? 'selected' : ''}>${k}</option>`).join('')}</select><div id="log"></div>`;
      $<HTMLSelectElement>('#kind', el).onchange = e => { evKind = (e.target as HTMLSelectElement).value; updatePanel(); };
    },
    update(el) {
      const list = events.filter(e => !evKind || e.kind === evKind).slice(-300).reverse();
      setHTML($('#log', el), `<table>${list.map(e => `<tr><th>${fmtDate(e.t)}</th><td>${esc(e.msg)}</td></tr>`).join('')}</table>`);
    },
  },
  'Configuración': {
    build(el) {
      el.innerHTML = `<h2>Configuración</h2><div class="row"><label><input type="checkbox" id="off" ${state!.offlineUsesSpeed ? 'checked' : ''}> Aplicar también la velocidad elegida mientras la web está cerrada</label></div><p class="mut">Sin marcar, la ausencia transcurre a x1. En pausa no transcurre nada.</p>
      <h3>Partida</h3><div class="row"><button id="exp">Exportar a JSON</button><button id="imp">Importar JSON</button></div><p class="mut" id="saved"></p><p class="mut">El navegador puede borrar sus datos (limpieza, modo privado, cambio de equipo). Exporta una copia con regularidad.</p>
      <h3>Reiniciar</h3><div class="row"><button id="reset">Borrar y empezar otra colonia</button></div>`;
      $<HTMLInputElement>('#off', el).onchange = e => cmd({ type: 'offlineSpeed', value: (e.target as HTMLInputElement).checked });
      $('#exp', el).onclick = () => send({ type: 'export' });
      $('#imp', el).onclick = importFile;
      const r = $<HTMLButtonElement>('#reset', el);
      r.onclick = () => { if (r.dataset.sure) send({ type: 'reset' }); else { r.dataset.sure = '1'; r.textContent = 'Pulsa otra vez: se borrará la colonia'; setTimeout(() => { delete r.dataset.sure; r.textContent = 'Borrar y empezar otra colonia'; }, 4000); } };
    },
    update(el) { $('#saved', el).textContent = savedAt ? 'Último guardado: ' + fmtDate(savedAt) : 'Sin guardar todavía.'; },
  },
};
function openTab(name: string) {
  if (name !== tab && (scene.placing)) { scene.placing = null; modeLabel(); }
  tab = name;
  document.querySelectorAll<HTMLButtonElement>('#nav button').forEach(b => b.classList.toggle('on', b.textContent === name));
  charts.forEach(c => c.destroy()); charts = [];
  const el = $('#panel'), p = PANELS[name];
  el.hidden = !p || !state; el.innerHTML = '';
  if (p && state) { p.build(el); p.update?.(el); el.scrollTop = 0; }
}
function updatePanel() { lastPanel = performance.now(); if (state && !$('#panel').hidden) PANELS[tab]?.update?.($('#panel')); }

$('#nav').innerHTML = ['Hormiguero', ...Object.keys(PANELS)].map(n => `<button>${n}</button>`).join('');
$('#nav').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (b) openTab(b.textContent!); };
$('.speed').onclick = e => {
  const b = (e.target as HTMLElement).closest('button'); if (!b || !state) return;
  if (b.dataset.speed) cmd({ type: 'speed', speed: +b.dataset.speed }); else cmd({ type: 'pause', paused: !state.paused });
};
$('#zin').onclick = () => scene.zoomBy(1.35); $('#zout').onclick = () => scene.zoomBy(0.74); $('#zfit').onclick = () => scene.fit();
$<HTMLInputElement>('#labels').onchange = e => { scene.showLabels = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('#fx').onchange = e => { scene.fx = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('#trails').onchange = e => { scene.showTrails = (e.target as HTMLInputElement).checked; };

function setTool(t: 'sel' | 'pinzas') { scene.tool = t; scene.held = null; scene.placing = null; $('#tsel').classList.toggle('on', t === 'sel'); $('#tpin').classList.toggle('on', t === 'pinzas'); modeLabel(); }
function modeLabel() {
  const m = $('#mode'), p = scene.placing;
  m.hidden = !(p || scene.tool === 'pinzas');
  m.textContent = p ? `Colocando ${p} · clic en la zona de forrajeo · Esc cancela` : scene.tool === 'pinzas' ? 'Pinzas: clic para coger, clic para soltar · Esc cancela' : '';
}
$('#tsel').onclick = () => setTool('sel'); $('#tpin').onclick = () => setTool('pinzas');
addEventListener('keydown', e => { if (e.key === 'Escape' && (scene.placing || scene.held || scene.tool === 'pinzas')) setTool('sel'); });
scene.onCommand = c => cmd(c as Command);
$('#tfoto').onclick = async () => {
  const b = await scene.photo(`${state?.name ?? ''} · ${fmtDate(state?.t ?? 0)}`);
  if (!b) { toast('No se pudo hacer la foto.', 5000); return; }
  await saveBlob(`formicarium ${(state?.name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '')} ${new Date().toISOString().slice(0, 10)}.png`, b);
};
const colsel = $<HTMLSelectElement>('#colsel');
colsel.onchange = () => send({ type: 'switch', index: +colsel.value });
function refreshColsel() {
  colsel.hidden = colonies.length < 2;
  const sig = colonies.map(c => c.i + c.name).join('|') + activeIdx;
  if (colsel.dataset.sig === sig) return; colsel.dataset.sig = sig;
  colsel.innerHTML = colonies.map(c => `<option value="${c.i}" ${c.i === activeIdx ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
setInterval(refreshColsel, 700);

type Saver = { save(f: { filename: string; data: Blob }): Promise<unknown> };
/** Dentro de claude.ai las descargas pasan por el visor; en local, por un enlace normal. */
async function saveFile(filename: string, json: string) { return saveBlob(filename, new Blob([json], { type: 'application/json' })); }
async function saveBlob(filename: string, data: Blob) {
  const host = (window as unknown as { claude?: { use(n: string): Promise<Saver | null> } }).claude;
  if (host) {
    const downloads = await host.use('downloads');
    if (!downloads) { toast('Esta vista no permite descargar archivos.', 8000); return; }
    try { await downloads.save({ filename, data }); } catch { toast('La exportación no se ha completado.', 8000); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data); a.download = filename;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const prevHandler = worker.onmessage!;
worker.onmessage = function (e) {
  if (e.data.type === 'export') saveFile(`formicarium ${e.data.name.replace(/[^\p{L}\p{N} _-]/gu, '')} ${new Date().toISOString().slice(0, 10)}.json`, e.data.json);
  else prevHandler.call(this, e);
};
worker.onerror = e => toast('Error en la simulación: ' + e.message, 20000);
document.addEventListener('visibilitychange', () => { if (document.hidden) send({ type: 'save' }); });
addEventListener('pagehide', () => send({ type: 'save' }));

// Una sola pestaña puede simular y guardar a la vez
if (navigator.locks) navigator.locks.request('formicarium', { ifAvailable: true }, lock => {
  if (!lock) { modal('<h2>FORMICARIUM ya está abierto</h2><p>Cierra la otra pestaña y recarga esta para evitar que dos simulaciones sobrescriban la partida.</p>'); return; }
  send({ type: 'init' });
  return new Promise(() => {});
});
else send({ type: 'init' });

/** Marco de cámara: aumento y escala calculados a partir de la escala real del modelo (PX_PER_MM) y el zoom actual. */
function camHud() {
  if (!state || !scene.sys?.isActive()) return;
  const z = scene.cameras.main.zoom, pxmm = PX_PER_MM * z;
  const steps = [0.5, 1, 2, 5, 10, 20, 50, 100], mm = steps.find(v => v * pxmm >= 60) ?? 100;
  $('#bar').style.width = mm * pxmm + 'px'; $('#barl').textContent = mm >= 10 ? mm / 10 + ' cm' : mm + ' mm';
  const temp = state.chambers.length ? state.chambers.reduce((a, c) => a + c.temp, 0) / state.chambers.length : undefined;
  $('#camtop').textContent = `CAM 01 · ×${(z).toFixed(2)}\n${$('#date').textContent}${temp !== undefined ? ' · ' + temp.toFixed(1) + ' °C' : ''}\nLUZ ${Math.round((derived?.daylight ?? 1) * 100)} %`;
}
