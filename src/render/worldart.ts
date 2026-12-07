/** Mundo procedural: sustrato, galerías con volumen, humedad, gotas y acrílico. */
import { blob, css, cv, droplet, lit, prng, softShadow, type C } from './paint';
import type { State } from '../sim/types';
import { HABITATS, type Habitat } from '../data/habitats';
import { ARENA, ENTRY, H, NEST_W, W, isAnnex } from '../sim/world';
import { rgb, mix } from './paint';

export const K = 2; // resolución de las capas horneadas respecto al mundo

const GRAIN = ['#c8ad82', '#8d7350', '#d9c29a', '#6e5a3f', '#b49a70', '#e2cfa8', '#7a6445', '#a58a62'];
const grainOf = (th: Habitat['theme']) => [th.speck, th.light, th.base, th.wall, th.speck, th.light].map(h => '#' + h.replace('#', ''));
const PEBBLE: C[] = [[150, 144, 134], [182, 160, 120], [208, 198, 178], [120, 106, 88], [168, 120, 80]];

/** Suelo: arena y arcilla con granos iluminados, guijarros y vetas. La arena de la zona de forrajeo es más fina y clara. */
export function soil(th: Habitat['theme'] = HABITATS.acrilico.theme): HTMLCanvasElement {
  const c = cv(W * K, H * K), g = c.getContext('2d')!, r = prng(11);
  g.scale(K, K);
  const base = g.createLinearGradient(0, 0, 0, H); base.addColorStop(0, th.light); base.addColorStop(1, th.base);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { // moteado a gran escala
    const x = r() * W, y = r() * H, R = 30 + r() * 120, d = r() > 0.5;
    const s = g.createRadialGradient(x, y, 0, x, y, R); s.addColorStop(0, d ? 'rgba(60,40,20,.10)' : 'rgba(255,235,190,.08)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const y = ARENA.y1 + 30 + r() * (H - ARENA.y1 - 50); g.strokeStyle = r() > 0.5 ? 'rgba(70,48,24,.10)' : 'rgba(240,220,170,.09)'; g.lineWidth = 2 + r() * 5; g.beginPath(); g.moveTo(10, y); for (let x = 10; x < W - 10; x += 60) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 7 + (r() - 0.5) * 6); g.stroke(); }
  for (let i = 0; i < 32000; i++) {
    const x = 12 + r() * (W - 24), y = 12 + r() * (H - 24), s = 0.4 + r() ** 2 * 1.9;
    g.fillStyle = 'rgba(30,18,6,.45)'; g.beginPath(); g.arc(x + s * 0.35, y + s * 0.45, s * 0.9, 0, 7); g.fill();
    g.fillStyle = (th === HABITATS.acrilico.theme ? GRAIN : grainOf(th))[Math.floor(r() * GRAIN.length)]; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    if (s > 1) { g.fillStyle = 'rgba(255,248,225,.55)'; g.fillRect(x - s * 0.5, y - s * 0.55, s * 0.5, s * 0.35); }
  }
  for (let i = 0; i < 300; i++) { const rr = 1.6 + r() ** 2 * 5.5; blob(g, 14 + r() * (W - 28), 14 + r() * (H - 28), rr, rr * (0.7 + r() * 0.3), PEBBLE[Math.floor(r() * PEBBLE.length)], { gloss: 0.3, rot: r() * 3, rim: 0.7 }); }
  // zona de forrajeo: arena fina clara
  g.save(); g.beginPath(); g.rect(ARENA.x0 - 16, ARENA.y0 - 14, ARENA.x1 - ARENA.x0 + 32, ARENA.y1 - ARENA.y0 + 30); g.clip();
  const ar = g.createLinearGradient(0, ARENA.y0, 0, ARENA.y1); ar.addColorStop(0, '#cdb88f'); ar.addColorStop(1, '#dac7a0'); g.fillStyle = ar; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { const x = ARENA.x0 + r() * (ARENA.x1 - ARENA.x0), y = ARENA.y0 + r() * (ARENA.y1 - ARENA.y0), s = 0.3 + r() * 0.9; g.fillStyle = r() > 0.5 ? 'rgba(120,95,60,.55)' : 'rgba(255,250,232,.7)'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  for (let i = 0; i < 26; i++) { const rr = 2 + r() * 4; blob(g, ARENA.x0 + r() * (ARENA.x1 - ARENA.x0), ARENA.y0 + r() * (ARENA.y1 - ARENA.y0), rr, rr * 0.8, PEBBLE[Math.floor(r() * 5)], { gloss: 0.35, rot: r() * 3 }); }
  const sh = g.createLinearGradient(0, ARENA.y0, 0, ARENA.y0 + 45); sh.addColorStop(0, 'rgba(30,20,8,.35)'); sh.addColorStop(1, 'rgba(30,20,8,0)'); g.fillStyle = sh; g.fillRect(0, ARENA.y0 - 14, W, 60);
  g.restore();
  // tabique de acrílico entre arena y nido
  g.fillStyle = 'rgba(50,38,24,.5)'; g.fillRect(ARENA.x0 - 16, ARENA.y1 + 14, ARENA.x1 - ARENA.x0 + 32, 3);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(ARENA.x0 - 16, ARENA.y1 + 12, ARENA.x1 - ARENA.x0 + 32, 1.2);
  // mesa de laboratorio bajo los módulos anexos
  const tx = NEST_W + 14;
  const tb = g.createLinearGradient(tx, 0, W, H); tb.addColorStop(0, '#2b3034'); tb.addColorStop(1, '#1b1f23'); g.fillStyle = tb; g.fillRect(tx, 0, W - tx, H);
  for (let i = 0; i < 120; i++) { g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.14)'; g.lineWidth = 0.6 + r() * 1.4; const y = r() * H; g.beginPath(); g.moveTo(tx, y); g.bezierCurveTo(tx + 90, y + (r() - 0.5) * 12, tx + 220, y + (r() - 0.5) * 12, W, y + (r() - 0.5) * 8); g.stroke(); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.2)'; g.fillRect(tx + r() * (W - tx), r() * H, 1, 1); }
  const ed = g.createLinearGradient(tx - 14, 0, tx + 28, 0); ed.addColorStop(0, 'rgba(0,0,0,.75)'); ed.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ed; g.fillRect(tx - 14, 0, 42, H);
  return c;
}

/** Textura de detalle que se mezcla al hacer zoom macro. */
export function grain(): HTMLCanvasElement {
  const c = cv(256, 256), g = c.getContext('2d')!, r = prng(5);
  g.fillStyle = '#e6e0d4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const x = r() * 256, y = r() * 256, s = 0.6 + r() * 1.8; g.fillStyle = r() > 0.55 ? 'rgba(60,40,20,.6)' : 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.fillStyle = 'rgba(50,30,10,.5)'; g.beginPath(); g.arc(x + s * 0.4, y + s * 0.5, s * 0.8, 0, 7); g.fill(); }
  return c;
}

type Shape = (ctx: CanvasRenderingContext2D, grow: number) => void;
function shapes(s: State): Shape {
  return (ctx, grow) => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 22 + grow * 2;
    const main = s.chambers.filter(c => !isAnnex(c.id)), ent = main[0];
    if (s.habitat === 'tubo') { // tubo de cristal: una sola cavidad cilíndrica con su manguera de entrada
      ctx.lineWidth = 14 + grow * 2; ctx.beginPath(); ctx.moveTo(ENTRY.x, ARENA.y1 + 16); ctx.lineTo(ENTRY.x, ent.y - 30); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(96 - grow, 404 - grow, 1066 + grow * 2, 132 + grow * 2, 66 + grow); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(ENTRY.x, ARENA.y1 + 16); ctx.lineTo(ENTRY.x, ent.y); ctx.stroke();
      for (const c of main) for (const id of c.links) { const o = s.chambers.find(x => x.id === id); if (o && !isAnnex(o.id)) { ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(o.x, o.y); ctx.stroke(); } }
      for (const c of main) { ctx.beginPath(); ctx.ellipse(c.x, c.y, c.rx + grow, c.ry + grow, 0, 0, 7); ctx.fill(); }
    }
    // módulo anexo (hormiguero anterior) y manguera de unión
    for (const c of s.chambers) if (isAnnex(c.id)) {
      ctx.lineWidth = Math.max(6, c.ry * 0.5) + grow * 2;
      for (const id of c.links) { const o = s.chambers.find(x => x.id === id); if (o) { ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(o.x, o.y); ctx.stroke(); } }
      ctx.beginPath(); ctx.ellipse(c.x, c.y, c.rx + grow, c.ry + grow, 0, 0, 7); ctx.fill();
    }
  };
}
/** Algodón húmedo y columna de agua al final del tubo. */
function tubeEnd(g: CanvasRenderingContext2D, s: State) {
  const r = prng(99), wet = s.chambers.find(c => c.kind === 'humeda')?.moisture ?? 0.5, lvl = Math.max(0, Math.min(1, s.reservoir / 100));
  g.save(); g.beginPath(); g.roundRect(96, 404, 1066, 132, 66); g.clip();
  // agua
  const wx = 1052, ww = 110, wl = ww * (0.15 + 0.85 * lvl);
  const wg = g.createLinearGradient(0, 404, 0, 536); wg.addColorStop(0, 'rgba(150,200,226,.55)'); wg.addColorStop(0.5, 'rgba(110,170,208,.62)'); wg.addColorStop(1, 'rgba(70,128,170,.7)');
  g.fillStyle = wg; g.fillRect(wx + (ww - wl), 404, wl, 132);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(wx + (ww - wl), 412, wl, 3); g.fillStyle = 'rgba(190,225,245,.7)'; g.fillRect(wx + (ww - wl) - 1.5, 404, 2, 132);
  // tapón de algodón
  const cx0 = 968, cw = 86, cot = g.createLinearGradient(cx0, 0, cx0 + cw, 0), tone = 245 - (1 - wet) * 0 - wet * 30;
  cot.addColorStop(0, `rgb(${tone - 12},${tone - 8},${tone - 2})`); cot.addColorStop(0.5, `rgb(${tone},${tone},${tone - 4})`); cot.addColorStop(1, `rgb(${tone - 22},${tone - 20},${tone - 14})`);
  g.fillStyle = cot; g.beginPath(); g.moveTo(cx0, 410); g.quadraticCurveTo(cx0 - 14, 470, cx0, 530); g.lineTo(cx0 + cw, 536); g.lineTo(cx0 + cw, 404); g.closePath(); g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) { const x = cx0 + r() * cw, y = 408 + r() * 124, L = 5 + r() * 14, a = r() * 6.28; g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.35 + r() * 0.4})` : `rgba(150,146,130,${0.2 + r() * 0.3})`; g.lineWidth = 0.5 + r() * 0.9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 + 3, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
  const wetg = g.createLinearGradient(cx0 + cw, 0, cx0, 0); wetg.addColorStop(0, `rgba(110,160,190,${0.15 + wet * 0.4})`); wetg.addColorStop(1, 'rgba(110,160,190,0)'); g.fillStyle = wetg; g.fillRect(cx0, 404, cw, 132);
  g.restore();
}
/** Reflejo de cristal curvo: brillo superior, sombra inferior y bordes del tubo. */
function glassTube(g: CanvasRenderingContext2D) {
  g.save(); g.beginPath(); g.roundRect(96, 404, 1066, 132, 66); g.clip();
  const v = g.createLinearGradient(0, 404, 0, 536); v.addColorStop(0, 'rgba(255,255,255,.28)'); v.addColorStop(0.18, 'rgba(255,255,255,.06)'); v.addColorStop(0.7, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.3)');
  g.fillStyle = v; g.fillRect(96, 404, 1066, 132);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.roundRect(150, 414, 760, 6, 3); g.fill();
  g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(150, 524, 640, 3, 2); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(210,235,240,.6)'; g.lineWidth = 3; g.beginPath(); g.roundRect(96, 404, 1066, 132, 66); g.stroke();
  g.strokeStyle = 'rgba(0,10,20,.4)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(93, 401, 1072, 138, 69); g.stroke();
}
/** Capa del nido: halos de humedad, bordes, plano posterior iluminado, sombras interiores, arena del suelo y gotas. */
export function nest(s: State, out: HTMLCanvasElement) {
  const w = W * K, h = H * K, sh = shapes(s), th = HABITATS[s.habitat].theme, tube = s.habitat === 'tubo';
  const g = out.getContext('2d')!; g.clearRect(0, 0, w, h);
  const mask = cv(w, h), mg = mask.getContext('2d')!; mg.scale(K, K); mg.fillStyle = mg.strokeStyle = '#fff'; sh(mg, 0);
  // 1) humedad del sustrato alrededor de cada cámara
  g.save(); g.scale(K, K);
  for (const c of s.chambers) {
    const R = Math.max(c.rx, c.ry) * 1.9, m = c.moisture;
    const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, R); gr.addColorStop(0, `rgba(58,36,18,${m * 0.5})`); gr.addColorStop(0.6, `rgba(58,36,18,${m * 0.26})`); gr.addColorStop(1, 'rgba(58,36,18,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(c.x, c.y, R, R * 0.8, 0, 0, 7); g.fill();
  }
  // 2) labio del suelo y borde oscuro
  g.fillStyle = g.strokeStyle = css(lit(rgb(parseInt(th.light.slice(1), 16)), 0.45), 0.5); sh(g, 7);
  g.shadowColor = 'rgba(10,4,0,.7)'; g.shadowBlur = 9 * K; g.fillStyle = g.strokeStyle = th.wall; sh(g, 4); g.shadowBlur = 0;
  g.restore();
  // 3) plano posterior (lo que se ve al fondo de la cavidad)
  const V = cv(w, h), vg = V.getContext('2d')!; vg.scale(K, K); const r = prng(77);
  const back = vg.createLinearGradient(0, 200, 0, H); back.addColorStop(0, css(mix(rgb(parseInt(th.base.slice(1), 16)), [255, 255, 255], 0.12))); back.addColorStop(1, css(mix(rgb(parseInt(th.light.slice(1), 16)), [255, 255, 255], 0.2))); vg.fillStyle = back; vg.fillRect(0, 0, W, H);
  for (let i = 0; i < 120; i++) { const x = r() * W, y = r() * H, R = 20 + r() * 60, d = r() > 0.5; const q = vg.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, d ? 'rgba(70,50,26,.10)' : 'rgba(255,240,200,.12)'); q.addColorStop(1, 'rgba(0,0,0,0)'); vg.fillStyle = q; vg.fillRect(x - R, y - R, R * 2, R * 2); }
  for (let i = 0; i < 7000; i++) { const x = r() * W, y = r() * H, sz = 0.3 + r() * 0.9; vg.fillStyle = r() > 0.5 ? 'rgba(80,58,30,.28)' : 'rgba(255,245,220,.30)'; vg.beginPath(); vg.arc(x, y, sz, 0, 7); vg.fill(); }
  // suelo de arena acumulada en cada cámara y túnel
  for (const c of s.chambers) {
    const fl = vg.createRadialGradient(c.x, c.y + c.ry * 0.62, 2, c.x, c.y + c.ry * 0.62, c.rx * 0.95);
    fl.addColorStop(0, 'rgba(206,184,140,.9)'); fl.addColorStop(1, 'rgba(206,184,140,0)'); vg.fillStyle = fl; vg.beginPath(); vg.ellipse(c.x, c.y + c.ry * 0.6, c.rx, c.ry * 0.5, 0, 0, 7); vg.fill();
    const n = Math.round(c.rx * c.ry / 7), rr = prng(c.x * 3 + c.y);
    for (let i = 0; i < n; i++) { const a = rr() * 6.28, d = Math.sqrt(rr()), x = c.x + Math.cos(a) * c.rx * 0.9 * d, y = c.y + c.ry * 0.5 + Math.sin(a) * c.ry * 0.42 * d, sz = 0.4 + rr() * 1.1; vg.fillStyle = 'rgba(60,40,18,.4)'; vg.beginPath(); vg.arc(x + 0.4, y + 0.5, sz, 0, 7); vg.fill(); vg.fillStyle = GRAIN[Math.floor(rr() * 8)]; vg.beginPath(); vg.arc(x, y, sz, 0, 7); vg.fill(); }
    if (c.kind === 'humeda') { const wet = vg.createLinearGradient(0, c.y + c.ry * 0.3, 0, c.y + c.ry); wet.addColorStop(0, 'rgba(70,52,30,0)'); wet.addColorStop(1, `rgba(60,44,24,${0.25 + c.moisture * 0.35})`); vg.fillStyle = wet; vg.beginPath(); vg.ellipse(c.x, c.y + c.ry * 0.5, c.rx, c.ry * 0.55, 0, 0, 7); vg.fill(); }
  }
  vg.globalCompositeOperation = 'destination-in'; vg.setTransform(1, 0, 0, 1, 0, 0); vg.drawImage(mask, 0, 0);
  g.drawImage(V, 0, 0);
  // 4) sombras interiores (luz desde arriba) y oclusión ambiental
  const F = cv(w, h), fg = F.getContext('2d')!; fg.fillStyle = '#000'; fg.fillRect(0, 0, w, h); fg.globalCompositeOperation = 'destination-out'; fg.drawImage(mask, 0, 0);
  const S = cv(w, h), sg = S.getContext('2d')!;
  sg.shadowColor = 'rgba(24,12,2,.92)'; sg.shadowBlur = 30 * K; sg.shadowOffsetY = 12 * K; sg.drawImage(F, 0, 0);
  sg.shadowBlur = 16 * K; sg.shadowOffsetY = 0; sg.shadowColor = 'rgba(24,12,2,.6)'; sg.drawImage(F, 0, 0);
  sg.shadowColor = 'transparent'; sg.globalCompositeOperation = 'destination-in'; sg.drawImage(mask, 0, 0);
  g.drawImage(S, 0, 0);
  if (tube) { g.save(); g.scale(K, K); tubeEnd(g, s); glassTube(g); g.restore(); }
  // 5) gotas de condensación en techos y paredes
  g.save(); g.scale(K, K);
  for (const c of s.chambers) {
    const n = Math.max(0, Math.min(26, Math.round((c.hum - 58) * 0.7 + c.moisture * 9))), rr = prng(c.x * 7 + c.y * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.PI + rr() * Math.PI * 1.15, rad = 0.78 + rr() * 0.17;
      droplet(g, c.x + Math.cos(a) * c.rx * rad, c.y + Math.sin(a) * c.ry * rad, 0.9 + rr() * 1.8, [190, 215, 232], 0.85);
    }
  }
  g.restore();
}

/** Acrílico: bisel, franja cromática, arañazos, polvo, huellas y reflejos. */
export function acrylic(): HTMLCanvasElement {
  const c = cv(W * K, H * K), g = c.getContext('2d')!, r = prng(3);
  g.scale(K, K); g.lineCap = 'round';
  const rr = (inset: number, color: string, lw: number, dx = 0, dy = 0) => { g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); g.roundRect(inset + dx, inset + dy, NEST_W - inset * 2, H - inset * 2, 18); g.stroke(); };
  rr(9, 'rgba(120,200,210,.35)', 1.2, 1.4, 0); rr(9, 'rgba(230,110,120,.28)', 1.2, -1.4, 0);
  rr(10, 'rgba(235,248,248,.55)', 5);
  rr(14, 'rgba(255,255,255,.5)', 1.2, -0.8, -0.8); rr(14, 'rgba(0,10,20,.4)', 1.2, 0.8, 0.8);
  const top = g.createLinearGradient(0, 8, 0, 40); top.addColorStop(0, 'rgba(255,255,255,.22)'); top.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = top; g.fillRect(14, 8, NEST_W - 28, 32);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(ARENA.x0 - 16, ARENA.y1 + 20); g.lineTo(ENTRY.x - 14, ARENA.y1 + 20); g.moveTo(ENTRY.x + 14, ARENA.y1 + 20); g.lineTo(ARENA.x1 + 16, ARENA.y1 + 20); g.stroke();
  for (let i = 0; i < 70; i++) { const x = 20 + r() * (NEST_W - 40), y = 20 + r() * (H - 40), L = 10 + r() * 90, a = r() * 6.28; g.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.09})`; g.lineWidth = 0.4 + r() * 0.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L / 2 + r() * 6, y + Math.sin(a) * L / 2, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
  for (let i = 0; i < 260; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(30,20,10,.12)'; g.beginPath(); g.arc(20 + r() * (NEST_W - 40), 20 + r() * (H - 40), 0.3 + r() * 0.8, 0, 7); g.fill(); }
  for (let i = 0; i < 7; i++) { const x = 60 + r() * (NEST_W - 120), y = 60 + r() * (H - 120), s = 22 + r() * 40; const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.07)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, 7); g.fill(); }
  for (const [x0, x1, a] of [[80, 330, 0.1], [430, 480, 0.06]] as number[][]) { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x0, 12); g.lineTo(x1, 12); g.lineTo(x1 - 340, H - 12); g.lineTo(x0 - 340, H - 12); g.closePath(); g.fill(); }
  return c;
}
/** Resplandor de lámpara, viñeta y reflejo de ventana: capas de pantalla. */
export function lamp(): HTMLCanvasElement {
  const c = cv(512, 512), g = c.getContext('2d')!; const q = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  q.addColorStop(0, 'rgba(255,238,200,.55)'); q.addColorStop(0.5, 'rgba(255,230,185,.2)'); q.addColorStop(1, 'rgba(255,230,185,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); return c;
}
export function vignette(): HTMLCanvasElement {
  const c = cv(512, 512), g = c.getContext('2d')!; const q = g.createRadialGradient(256, 256, 120, 256, 256, 380);
  q.addColorStop(0, 'rgba(4,8,10,0)'); q.addColorStop(1, 'rgba(4,8,10,.62)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); return c;
}
export function glare(): HTMLCanvasElement {
  const c = cv(512, 512), g = c.getContext('2d')!; g.save(); g.translate(256, 256); g.rotate(-0.5);
  const q = g.createLinearGradient(-256, 0, 256, 0); q.addColorStop(0.2, 'rgba(255,255,255,0)'); q.addColorStop(0.38, 'rgba(255,255,255,.09)'); q.addColorStop(0.47, 'rgba(255,255,255,.02)'); q.addColorStop(0.55, 'rgba(255,255,255,.07)'); q.addColorStop(0.7, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-400, -400, 800, 800); g.restore(); return c;
}
void css; void lit; void softShadow;
