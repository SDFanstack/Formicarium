/** Arte procedural de prole, alimentos, semillas, gotas y residuos. Cada función devuelve un canvas. */
import { blob, cv, css, dim, droplet, lit, mix, path, prng, softShadow, type C } from './paint';

const ctx2 = (w: number, h: number) => { const c = cv(w, h); return { c, g: c.getContext('2d')! }; };
const line = (g: CanvasRenderingContext2D, pts: number[][], w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };

export function egg() {
  const { c, g } = ctx2(72, 44);
  softShadow(g, 38, 25, 30, 13, 0.4);
  blob(g, 36, 21, 28, 14, [244, 236, 212], { gloss: 0.95, n: 2.1, rot: -0.08, rim: 0.25, tex: x => { const s = x.createRadialGradient(34, 21, 0, 34, 21, 22); s.addColorStop(0, 'rgba(255,248,222,.55)'); s.addColorStop(1, 'rgba(255,248,222,0)'); x.fillStyle = s; x.fillRect(0, 0, 72, 44); } });
  return c;
}
/** Larva: cuerpo segmentado en arco con tubo digestivo visible por transparencia. v = variante. */
export function larva(v: number) {
  const { c, g } = ctx2(150, 120);
  const R = [34, 30, 38][v % 3], t0 = [-0.5, -0.3, -0.7][v % 3], t1 = [3.1, 2.9, 3.3][v % 3], cx = 70, cy = 60, rnd = prng(v + 5);
  const P = (t: number) => { const a = t0 + (t1 - t0) * t; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; };
  softShadow(g, cx + 4, cy + 6, R + 22, R + 12, 0.28);
  const N = 13;
  for (let i = N; i >= 0; i--) {
    const t = i / N, [x, y] = P(t), r = 4 + 10.5 * Math.sin(Math.PI * (0.12 + 0.82 * t)) ** 0.9;
    const a = t0 + (t1 - t0) * t + Math.PI / 2;
    blob(g, x, y, r * 0.78, r * 1.12, [236, 224, 184], { gloss: 0.7, rot: a + Math.PI / 2, rim: 0.4, n: 2.2 });
  }
  g.globalAlpha = 0.38; line(g, Array.from({ length: 20 }, (_, i) => P(0.15 + (0.8 * i) / 19)), 3.4, 'rgb(128,104,52)'); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(120,96,50,.45)'; g.lineWidth = 0.7;
  for (let i = 1; i < N; i++) { const [x, y] = P(i / N), a = t0 + (t1 - t0) * (i / N) + Math.PI / 2, r = 4 + 10.5 * Math.sin(Math.PI * (0.12 + 0.82 * (i / N))); g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); g.lineTo(x - Math.cos(a) * r * 0.9, y - Math.sin(a) * r * 0.9); g.stroke(); }
  const [hx, hy] = P(-0.02), ha = t0 - 0.2;
  blob(g, hx + Math.cos(ha + 1.57) * -2, hy, 5.2, 4.6, [214, 186, 120], { gloss: 0.5, rot: ha });
  g.fillStyle = 'rgba(60,30,10,.75)'; g.beginPath(); g.arc(hx + Math.cos(ha) * 3.5 + 3, hy - Math.sin(ha) * 2 - 1, 1.1, 0, 7); g.fill();
  g.strokeStyle = 'rgba(190,170,120,.6)'; g.lineWidth = 0.4;
  for (let i = 0; i < 40; i++) { const [x, y] = P(rnd()), a = t0 + (t1 - t0) * 0.5 + rnd() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.stroke(); }
  return c;
}
/** Pupa desnuda (exarada): s = 0 blanca, 1 ámbar, 2 casi adulta. */
export function pupa(s: number) {
  const { c, g } = ctx2(150, 70);
  const body: C = [[246, 240, 222], [222, 190, 134], [112, 74, 46]][s] as C, eye: C = [[170, 150, 140], [60, 30, 20], [12, 8, 6]][s] as C;
  softShadow(g, 78, 42, 66, 18, 0.35);
  blob(g, 40, 35, 36, 19, body, { gloss: 0.7, n: 2.2 });
  blob(g, 90, 35, 20, 16, dim(body, 0.04), { gloss: 0.6 });
  blob(g, 118, 35, 15, 14, body, { gloss: 0.7 });
  g.strokeStyle = css(dim(body, 0.35), 0.7); g.lineWidth = 0.7; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(14 + i * 10, 20 + (i > 2 ? 0 : 1)); g.quadraticCurveTo(18 + i * 10, 35, 14 + i * 10, 50); g.stroke(); }
  for (const sy of [-1, 1]) {
    for (let i = 0; i < 3; i++) line(g, [[84 + i * 8, 35 + sy * 12], [90 + i * 8, 35 + sy * 18], [100 + i * 6, 35 + sy * 14]], 2.8, css(dim(body, 0.18)));
    line(g, [[126, 35 + sy * 8], [140, 35 + sy * 14], [144, 35 + sy * 6]], 1.8, css(dim(body, 0.25)));
    blob(g, 122, 35 + sy * 9, 3.2, 2.6, eye, { gloss: 0.8, rim: 0.2 });
  }
  return c;
}
export function cocoon(v: number) {
  const { c, g } = ctx2(150, 80), rnd = prng(v + 91);
  softShadow(g, 78, 46, 68, 22, 0.35);
  blob(g, 75, 40, 66, 30, [226, 206, 160], { gloss: 0.12, n: 2.35, rim: 0.45, tex: x => {
    for (let i = 0; i < 380; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()), px = 75 + Math.cos(a) * 66 * d, py = 40 + Math.sin(a) * 30 * d, L = 12 + rnd() * 26, an = (rnd() - 0.5) * 0.35; x.strokeStyle = rnd() > 0.5 ? 'rgba(255,240,205,.32)' : 'rgba(110,84,46,.2)'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + L / 2, py + L * an, px + L, py + L * an * 0.5); x.stroke(); }
    const s = x.createRadialGradient(75, 40, 5, 75, 40, 60); s.addColorStop(0, 'rgba(70,50,28,.0)'); s.addColorStop(1, 'rgba(70,50,28,.28)'); x.fillStyle = s; x.fillRect(0, 0, 150, 80);
  } });
  g.fillStyle = 'rgba(70,48,26,.35)'; g.beginPath(); g.ellipse(v ? 130 : 20, 40, 5, 9, 0, 0, 7); g.fill();
  return c;
}

// ---------------- alimentos ----------------
export function cricket() {
  const { c, g } = ctx2(210, 120);
  softShadow(g, 105, 66, 95, 40, 0.3);
  const leg = (pts: number[][], w: number, col: C) => { line(g, pts, w + 0.8, css(dim(col, 0.4))); line(g, pts, w, css(col)); line(g, pts.map(p => [p[0] - 0.4, p[1] - 0.6]), w * 0.3, css(lit(col, 0.5), 0.5)); };
  for (const s of [-1, 1]) {
    const y = (v: number) => 60 + s * v;
    leg([[92, y(8)], [66, y(38)], [26, y(36)]], 8, [96, 58, 26]); // fémur posterior grueso y tibia
    leg([[26, y(36)], [8, y(46)]], 2, [84, 52, 24]);
    leg([[112, y(8)], [120, y(30)], [138, y(44)]], 3.2, [100, 62, 30]);
    leg([[130, y(8)], [150, y(26)], [170, y(34)]], 3, [100, 62, 30]);
    g.strokeStyle = 'rgba(40,24,10,.8)'; g.lineWidth = 0.9;
    for (let i = 0; i < 7; i++) { const t = 0.3 + i * 0.1, x = 66 + (26 - 66) * t, yy = y(38) + (y(36) - y(38)) * t; g.beginPath(); g.moveTo(x, yy); g.lineTo(x - 1, yy + s * 3.2); g.stroke(); }
    line(g, [[28, y(4)], [10, y(8)], [0, y(10)]], 1.4, 'rgb(80,50,24)');
    line(g, [[152, y(6)], [178, y(30)], [196, y(52)], [206, y(40)]], 1.1, 'rgb(96,64,34)');
  }
  blob(g, 66, 60, 54, 19, [92, 56, 26], { gloss: 0.6, n: 2.1, tex: x => { for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(30,14,4,.5)'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(20 + i * 10, 42); x.quadraticCurveTo(24 + i * 10, 60, 20 + i * 10, 78); x.stroke(); } } });
  blob(g, 76, 60, 44, 16, [138, 100, 54], { gloss: 0.3, n: 2.2, alpha: 0.9, tex: x => { x.strokeStyle = 'rgba(60,36,12,.5)'; x.lineWidth = 0.6; for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(110, 60); x.quadraticCurveTo(80, 60 + (i - 5.5) * 3, 36, 60 + (i - 5.5) * 2.4); x.stroke(); } } });
  blob(g, 117, 60, 18, 20, [72, 40, 18], { gloss: 0.7, n: 2.5 });
  blob(g, 144, 60, 16, 15, [62, 34, 16], { gloss: 0.75, n: 2.3 });
  for (const s of [-1, 1]) blob(g, 148, 60 + s * 11, 4.4, 4, [18, 12, 8], { gloss: 0.9, rim: 0.2 });
  g.strokeStyle = 'rgba(20,10,4,.9)'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(158, 60 + s * 3); g.lineTo(164, 60 + s * 6); g.stroke(); }
  return c;
}
export function mealworm() {
  const { c, g } = ctx2(210, 64);
  softShadow(g, 100, 40, 90, 14, 0.3);
  const N = 13;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), x = 18 + t * 150, y = 32 + Math.sin(t * 4) * 2.4, r = 11 * (0.78 + 0.22 * Math.sin(Math.PI * (0.2 + 0.7 * t)));
    blob(g, x, y, 8.5, r, mix([206, 160, 56], [176, 124, 40], t * 0.6), { gloss: 0.85, n: 2.4, rim: 0.65 });
    g.strokeStyle = 'rgba(112,70,14,.55)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x + 7.5, y - r * 0.9); g.quadraticCurveTo(x + 9, y, x + 7.5, y + r * 0.9); g.stroke();
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(g, [[150 + i * 7, 32 + s * 7], [154 + i * 7, 32 + s * 13], [160 + i * 7, 32 + s * 12]], 1.7, 'rgb(150,98,36)');
  blob(g, 182, 32 + Math.sin(4) * 2.4, 11, 8.5, [138, 82, 30], { gloss: 0.9 });
  g.fillStyle = 'rgba(40,20,6,.8)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(192, 32 + s * 4 + Math.sin(4) * 2.4, 1.2, 0, 7); g.fill(); }
  return c;
}
export function fly() {
  const { c, g } = ctx2(140, 110);
  softShadow(g, 66, 58, 56, 40, 0.28);
  for (const s of [-1, 1]) {
    const y = (v: number) => 55 + s * v;
    for (let i = 0; i < 3; i++) line(g, [[56 + i * 10, y(6)], [48 + i * 14, y(26)], [40 + i * 18, y(40)]], 1.5, 'rgb(22,22,24)');
    g.save(); g.beginPath(); g.moveTo(66, y(6)); g.bezierCurveTo(60, y(40), 20, y(52), 4, y(36)); g.bezierCurveTo(12, y(16), 40, y(8), 66, y(6)); g.closePath();
    const w = g.createLinearGradient(66, y(6), 4, y(40)); w.addColorStop(0, 'rgba(210,218,226,.5)'); w.addColorStop(1, 'rgba(196,208,220,.22)'); g.fillStyle = w; g.fill(); g.strokeStyle = 'rgba(70,60,50,.7)'; g.lineWidth = 0.9; g.stroke();
    g.lineWidth = 0.6; for (let v = 0; v < 5; v++) { g.beginPath(); g.moveTo(64, y(7)); g.quadraticCurveTo(40, y(14 + v * 7), 8 + v * 3, y(34 - v * 1)); g.stroke(); }
    g.restore();
  }
  blob(g, 40, 55, 24, 17, [44, 44, 48], { gloss: 0.7, n: 2.2, tex: x => { x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(24 + i * 8, 40); x.quadraticCurveTo(28 + i * 8, 55, 24 + i * 8, 70); x.stroke(); } } });
  blob(g, 72, 55, 17, 15, [78, 80, 84], { gloss: 0.6, tex: x => { x.fillStyle = 'rgba(20,20,22,.7)'; for (const yy of [-6, -2, 2, 6]) x.fillRect(66, 55 + yy - 0.6, 22, 1.4); } });
  blob(g, 98, 55, 10, 11, [30, 30, 32], { gloss: 0.5 });
  for (const s of [-1, 1]) blob(g, 99, 55 + s * 8, 6.2, 7, [152, 34, 28], { gloss: 0.95, rim: 0.4 });
  g.strokeStyle = 'rgba(190,190,180,.4)'; g.lineWidth = 0.4; for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 6 + (i % 7) * 3.4; g.beginPath(); g.moveTo(52 + Math.cos(a) * r, 55 + Math.sin(a) * r * 0.8); g.lineTo(52 + Math.cos(a) * r - 2, 55 + Math.sin(a) * r * 0.8 + 1.4); g.stroke(); }
  return c;
}
export function roach() {
  const { c, g } = ctx2(170, 100);
  softShadow(g, 82, 54, 66, 34, 0.3);
  for (const s of [-1, 1]) {
    const y = (v: number) => 50 + s * v;
    for (let i = 0; i < 3; i++) { const x = 100 - i * 24; line(g, [[x, y(10)], [x + 10 - i * 10, y(32)], [x - 6 - i * 4, y(44)]], 2.6, 'rgb(104,52,22)'); g.strokeStyle = 'rgba(40,18,6,.8)'; g.lineWidth = 0.7; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x + 4 - k, y(24 + k * 4)); g.lineTo(x + 3 - k, y(26 + k * 4)); g.stroke(); } }
    line(g, [[134, y(6)], [160, y(30)], [168, y(46)]], 1.2, 'rgb(90,46,20)');
  }
  blob(g, 66, 50, 50, 29, [112, 52, 20], { gloss: 0.85, n: 2.1, tex: x => { for (let i = 0; i < 8; i++) { x.strokeStyle = 'rgba(30,12,4,.55)'; x.lineWidth = 1; x.beginPath(); x.moveTo(30 + i * 9, 24); x.quadraticCurveTo(34 + i * 9, 50, 30 + i * 9, 76); x.stroke(); } x.fillStyle = 'rgba(230,180,90,.18)'; x.fillRect(0, 44, 170, 12); } });
  blob(g, 116, 50, 18, 24, [92, 40, 16], { gloss: 0.85, n: 2.4 });
  blob(g, 136, 50, 8, 9, [60, 28, 12], { gloss: 0.7 });
  return c;
}
export function seed(type: number) {
  const { c, g } = ctx2(80, 50);
  softShadow(g, 42, 28, 30, 13, 0.4);
  if (type === 0) { // trigo
    blob(g, 40, 24, 29, 14, [190, 146, 78], { gloss: 0.6, n: 2.1, rot: 0.05, tex: x => { x.strokeStyle = 'rgba(80,46,12,.7)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(14, 24); x.quadraticCurveTo(40, 28, 66, 24); x.stroke(); x.strokeStyle = 'rgba(255,230,170,.35)'; x.lineWidth = 0.7; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(14, 14 + i * 3.4); x.quadraticCurveTo(40, 16 + i * 3.4, 66, 14 + i * 3.4); x.stroke(); } } });
    g.strokeStyle = 'rgba(210,170,100,.8)'; g.lineWidth = 0.6; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(66, 24); g.lineTo(72 + i, 20 + i * 1.3); g.stroke(); }
  } else if (type === 1) { // girasol
    blob(g, 40, 25, 27, 12.5, [212, 206, 190], { gloss: 0.5, n: 2, tex: x => { for (let i = -3; i <= 3; i++) { x.fillStyle = i % 2 ? 'rgba(26,24,22,.88)' : 'rgba(0,0,0,0)'; x.fillRect(10, 25 + i * 3.4 - 1.7, 60, 3.4); } } });
    g.fillStyle = 'rgba(30,26,22,.7)'; g.beginPath(); g.ellipse(14, 25, 3, 5, 0, 0, 7); g.fill();
  } else { // mijo
    for (const [x, y, r] of [[26, 24, 10], [48, 22, 9.5], [38, 36, 9], [58, 34, 9.2]] as number[][]) blob(g, x, y, r, r * 0.92, [226, 188, 74], { gloss: 0.95, rim: 0.4 });
  }
  return c;
}
export function drop(kind: 'miel' | 'azucar' | 'agua') {
  const { c, g } = ctx2(72, 72);
  const col: C = kind === 'miel' ? [214, 140, 28] : kind === 'azucar' ? [236, 214, 130] : [170, 210, 235];
  droplet(g, 36, 34, 26, col, kind === 'miel' ? 0.95 : kind === 'azucar' ? 0.8 : 0.55);
  return c;
}
export function gelatin() {
  const { c, g } = ctx2(90, 80);
  softShadow(g, 46, 46, 38, 28, 0.36);
  blob(g, 44, 38, 30, 24, [184, 78, 74], { gloss: 0.95, n: 3, rim: 0.4, alpha: 0.92, tex: x => { const s = x.createRadialGradient(40, 44, 0, 40, 44, 28); s.addColorStop(0, 'rgba(255,170,150,.5)'); s.addColorStop(1, 'rgba(255,170,150,0)'); x.fillStyle = s; x.fillRect(0, 0, 90, 80); } });
  return c;
}
export function fragment(v: number) {
  const { c, g } = ctx2(60, 40), rnd = prng(v + 3);
  softShadow(g, 31, 24, 22, 10, 0.4);
  if (v % 2) { blob(g, 30, 20, 20, 7, [118, 70, 30], { gloss: 0.8, n: 2.3, rot: 0.3 }); g.strokeStyle = 'rgba(30,14,4,.6)'; g.lineWidth = 0.7; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(14 + i * 6, 14); g.lineTo(15 + i * 6, 26); g.stroke(); } }
  else { line(g, [[8, 24], [24, 14], [48, 20]], 5, 'rgb(96,56,24)'); line(g, [[8, 23], [24, 13], [48, 19]], 1.6, 'rgba(255,214,150,.45)'); }
  void rnd; return c;
}
export function debris(v: number) {
  const { c, g } = ctx2(36, 30), rnd = prng(v * 7 + 1);
  const col: C = [[60, 48, 34], [86, 70, 48], [38, 30, 22]][v % 3] as C;
  softShadow(g, 19, 17, 12, 7, 0.4);
  g.beginPath(); const n = 7; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, r = 7 + rnd() * 6; const x = 18 + Math.cos(a) * r, y = 15 + Math.sin(a) * r * 0.7; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath();
  const gr = g.createLinearGradient(8, 8, 28, 24); gr.addColorStop(0, css(lit(col, 0.25))); gr.addColorStop(1, css(dim(col, 0.5))); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.6; g.stroke();
  return c;
}
export function dish() {
  const { c, g } = ctx2(140, 140);
  softShadow(g, 74, 78, 62, 56, 0.35);
  g.fillStyle = 'rgba(210,225,230,.5)'; g.beginPath(); g.arc(70, 70, 58, 0, 7); g.fill();
  g.lineWidth = 5; g.strokeStyle = 'rgba(245,250,252,.85)'; g.stroke();
  const w = g.createRadialGradient(62, 60, 4, 70, 70, 50); w.addColorStop(0, 'rgba(180,215,235,.5)'); w.addColorStop(1, 'rgba(70,120,160,.65)'); g.fillStyle = w; g.beginPath(); g.arc(70, 70, 50, 0, 7); g.fill();
  g.strokeStyle = 'rgba(30,60,90,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(70, 70, 50, 0, 7); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(48, 46, 18, 7, -0.6, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(94, 98, 10, 4, -0.6, 0, 7); g.fill();
  return c;
}
void path;
