/** Arte procedural de intrusos y decoración. Todos los sprites miran hacia +x (los intrusos) y son canvas independientes. */
import { blob, cv, css, dim, lit, prng, softShadow, type C } from './paint';

const ctx2 = (w: number, h: number) => { const c = cv(w, h); return { c, g: c.getContext('2d')! }; };
const line = (g: CanvasRenderingContext2D, pts: number[][], w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
const limb = (g: CanvasRenderingContext2D, pts: number[][], w: number, col: C) => { line(g, pts, w + 1, css(dim(col, 0.5))); line(g, pts, w, css(col)); line(g, pts.map(p => [p[0] - 0.4, p[1] - 0.7]), w * 0.3, css(lit(col, 0.45), 0.45)); };

/** Araña cazadora (lobo/saltarina): cefalotórax, abdomen con dibujo, ocho patas articuladas y ojos. */
export function spider() {
  const { c, g } = ctx2(230, 150);
  softShadow(g, 110, 80, 100, 50, 0.3);
  const leg: C = [58, 42, 30];
  const pairs: [number, number, number, number][] = [[138, 62, 150, 14], [128, 66, 112, 8], [118, 70, 78, 8], [108, 74, 42, 14]];
  for (const s of [-1, 1]) pairs.forEach(([x, y, ex, ey], i) => {
    const sy = s < 0 ? ey : 150 - ey, y0 = s < 0 ? y : 150 - y, k = [1.0, 0.95, 1.05, 1.2][i];
    limb(g, [[x, y0 + 4 * -s * 0], [x + (ex - x) * 0.45, y0 + (sy - y0) * 0.4 - 10 * s * 0], [ex + (ex - x) * 0.1 * k, sy], [ex + (ex - x) * 0.3 * k, sy + (s < 0 ? -10 : 10)]], 3.2 - i * 0.1, leg);
  });
  blob(g, 82, 75, 40, 30, [92, 72, 52], { gloss: 0.45, n: 2.2, tex: x => { x.strokeStyle = 'rgba(30,18,8,.55)'; x.lineWidth = 2.4; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(52 + i * 11, 55 + Math.abs(i - 2) * 3); x.quadraticCurveTo(46 + i * 11, 75, 52 + i * 11, 95 - Math.abs(i - 2) * 3); x.stroke(); } x.fillStyle = 'rgba(210,180,130,.35)'; x.beginPath(); x.ellipse(82, 75, 7, 22, 0, 0, 7); x.fill(); } });
  blob(g, 128, 75, 24, 21, [66, 48, 36], { gloss: 0.6, n: 2.1 });
  for (const [dx, dy, r] of [[-5, -9, 4.4], [-5, 9, 4.4], [4, -4, 2.4], [4, 4, 2.4], [8, -9, 2.2], [8, 9, 2.2]]) blob(g, 136 + dx, 75 + dy, r, r, [16, 12, 10], { gloss: 1, rim: 0.2 });
  for (const s of [-1, 1]) { limb(g, [[148, 75 + s * 5], [158, 75 + s * 9], [166, 75 + s * 6]], 3.4, [60, 42, 30]); limb(g, [[146, 75 + s * 2], [160, 75 + s * 3]], 2.4, [30, 20, 14]); }
  return c;
}
/** Escarabajo carábido: élitros acorazados con estrías, pronoto, cabeza con mandíbulas y antenas largas. */
export function beetle() {
  const { c, g } = ctx2(220, 130);
  softShadow(g, 105, 68, 98, 40, 0.32);
  const leg: C = [76, 38, 22];
  for (const s of [-1, 1]) for (const [x, ex, ey] of [[132, 150, 14], [106, 104, 6], [82, 50, 12]]) {
    const y0 = 65 + s * 6, sy = s < 0 ? ey : 130 - ey;
    limb(g, [[x, y0], [(x + ex) / 2, (y0 + sy) / 2 + s * 4], [ex, sy], [ex + 10, sy + s * 8]], 4.4, leg);
  }
  line(g, [[184, 58], [200, 40], [214, 30]], 1.6, 'rgb(70,34,18)'); line(g, [[184, 72], [200, 90], [214, 100]], 1.6, 'rgb(70,34,18)');
  blob(g, 86, 65, 56, 31, [24, 30, 50], { gloss: 0.95, n: 2.3, rim: 0.7, tex: x => { x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 0.9; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(40, 65 + i * 8); x.quadraticCurveTo(86, 65 + i * 9.5, 134, 65 + i * 7); x.stroke(); } x.strokeStyle = 'rgba(120,170,230,.18)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(34, 65); x.lineTo(138, 65); x.stroke(); } });
  blob(g, 146, 65, 20, 26, [34, 40, 62], { gloss: 0.8, n: 2.4, rim: 0.6 });
  blob(g, 172, 65, 15, 15, [30, 34, 52], { gloss: 0.8, n: 2.2 });
  for (const s of [-1, 1]) { blob(g, 174, 65 + s * 11, 4, 4, [8, 8, 12], { gloss: 1, rim: 0.2 }); limb(g, [[182, 65 + s * 6], [194, 65 + s * 9], [196, 65 + s * 3]], 4, [60, 30, 18]); }
  return c;
}
/** Ciempiés: cuerpo segmentado con un par de patas por segmento, forcípulas y antenas. */
export function centipede() {
  const { c, g } = ctx2(320, 120);
  softShadow(g, 160, 66, 150, 34, 0.3);
  const seg = 13, pts: number[][] = [];
  for (let i = 0; i < seg; i++) pts.push([270 - i * 19, 62 + Math.sin(i * 0.6) * 12]);
  const col: C = [150, 72, 30];
  pts.forEach(([x, y], i) => {
    const a = i % 2 ? 1 : 0.9;
    for (const s of [-1, 1]) limb(g, [[x, y + s * 8], [x - 4, y + s * 20], [x - 12, y + s * 28 - s * (i % 3)]], 2.2, [170, 100, 40]);
    blob(g, x, y, 11.5, 15, [col[0] * a, col[1] * a, col[2] * a] as C, { gloss: 0.6, n: 2.3, rim: 0.6, tex: t => { t.strokeStyle = 'rgba(60,24,6,.55)'; t.lineWidth = 0.9; t.beginPath(); t.moveTo(x - 7, y - 11); t.lineTo(x - 7, y + 11); t.stroke(); } });
  });
  const [hx, hy] = [290, 62];
  blob(g, hx, hy, 15, 14, [120, 52, 22], { gloss: 0.75, n: 2.2 });
  for (const s of [-1, 1]) { limb(g, [[hx + 12, hy + s * 6], [hx + 22, hy + s * 12], [hx + 24, hy + s * 4]], 3.6, [40, 20, 12]); line(g, [[hx + 12, hy + s * 4], [hx + 28, hy + s * 18], [hx + 30, hy + s * 30]], 1.2, 'rgb(130,70,30)'); }
  return c;
}
export function piedra(v = 0) {
  const { c, g } = ctx2(150, 130), r = prng(40 + v);
  softShadow(g, 78, 72, 66, 46, 0.45);
  const base: C = v ? [132, 118, 100] : [118, 114, 108];
  blob(g, 74, 64, 56, 44, base, { gloss: 0.25, n: 2.6, rot: 0.3, rim: 0.8, tex: x => { for (let i = 0; i < 700; i++) { x.fillStyle = r() > 0.5 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.14)'; x.fillRect(22 + r() * 106, 22 + r() * 86, 0.8, 0.8); } x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40 + r() * 60, 30 + r() * 20); x.lineTo(40 + r() * 60, 60 + r() * 30); x.stroke(); } } });
  blob(g, 62, 56, 28, 20, lit(base, 0.12), { gloss: 0.2, n: 2.4, rot: 0.5, rim: 0.2, alpha: 0.7 });
  return c;
}
export function rama() {
  const { c, g } = ctx2(240, 70), r = prng(8);
  softShadow(g, 120, 44, 108, 14, 0.4);
  const bark: C = [92, 64, 40];
  limb(g, [[16, 38], [70, 30], [130, 36], [196, 28], [226, 32]], 13, bark);
  limb(g, [[96, 33], [112, 14], [128, 8]], 6, bark);
  g.strokeStyle = 'rgba(30,16,6,.5)'; g.lineWidth = 0.8;
  for (let i = 0; i < 70; i++) { const x = 18 + r() * 200, y = 32 + (r() - 0.5) * 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4 + r() * 6, y + (r() - 0.5) * 2); g.stroke(); }
  blob(g, 226, 32, 7, 7, [196, 160, 112], { gloss: 0.1, rim: 0.4 }); blob(g, 14, 38, 7, 7, [190, 154, 106], { gloss: 0.1, rim: 0.4 });
  return c;
}
/** Corteza de corcho curvada que sirve de escondite. */
export function corcho() {
  const { c, g } = ctx2(180, 130), r = prng(21);
  softShadow(g, 92, 74, 78, 48, 0.5);
  blob(g, 90, 66, 72, 48, [36, 22, 12], { gloss: 0.05, n: 2.5, rot: -0.15, rim: 0.2 });
  blob(g, 90, 58, 68, 40, [176, 128, 78], { gloss: 0.15, n: 2.4, rot: -0.15, rim: 0.7, tex: x => {
    for (let i = 0; i < 26; i++) { x.strokeStyle = r() > 0.5 ? 'rgba(70,40,16,.45)' : 'rgba(240,200,150,.22)'; x.lineWidth = 1 + r() * 2.2; x.beginPath(); const y = 28 + r() * 60; x.moveTo(28, y); x.bezierCurveTo(60, y - 6 + r() * 12, 110, y - 6 + r() * 12, 152, y + (r() - 0.5) * 10); x.stroke(); }
    for (let i = 0; i < 380; i++) { x.fillStyle = r() > 0.5 ? 'rgba(60,34,12,.4)' : 'rgba(255,225,180,.22)'; x.beginPath(); x.arc(24 + r() * 130, 24 + r() * 70, 0.6 + r() * 1.4, 0, 7); x.fill(); }
  } });
  return c;
}
export function musgo() {
  const { c, g } = ctx2(140, 120), r = prng(14);
  softShadow(g, 70, 70, 58, 38, 0.4);
  for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = Math.sqrt(r()), x = 70 + Math.cos(a) * 52 * d, y = 62 + Math.sin(a) * 38 * d, rr = 5 + r() * 8, tone = 0.7 + r() * 0.5; blob(g, x, y, rr, rr * 0.85, [58 * tone, 120 * tone, 44 * tone] as C, { gloss: 0.25, n: 2, rim: 0.5 }); }
  for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()); g.fillStyle = r() > 0.5 ? 'rgba(190,230,130,.5)' : 'rgba(20,50,16,.45)'; g.fillRect(70 + Math.cos(a) * 54 * d, 62 + Math.sin(a) * 40 * d, 1.2, 1.2); }
  return c;
}
export function planta() {
  const { c, g } = ctx2(160, 160), r = prng(3);
  softShadow(g, 82, 90, 62, 52, 0.4);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + r() * 0.3, L = 58 + r() * 16, cx = 80 + Math.cos(a) * L * 0.55, cy = 80 + Math.sin(a) * L * 0.55, tone = 0.8 + r() * 0.35;
    blob(g, cx, cy, L * 0.52, 12 + r() * 4, [48 * tone, 118 * tone, 52 * tone] as C, { gloss: 0.5, n: 2.1, rot: a, rim: 0.5, tex: x => { x.strokeStyle = 'rgba(20,50,20,.5)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(cx - Math.cos(a) * L * 0.5, cy - Math.sin(a) * L * 0.5); x.lineTo(cx + Math.cos(a) * L * 0.5, cy + Math.sin(a) * L * 0.5); x.stroke(); } });
  }
  blob(g, 80, 80, 6, 6, [90, 140, 60], { gloss: 0.6, rim: 0.3 });
  return c;
}
export function monticulo() {
  const { c, g } = ctx2(150, 120), r = prng(31);
  softShadow(g, 78, 72, 62, 40, 0.38);
  const q = g.createRadialGradient(70, 52, 4, 76, 66, 58); q.addColorStop(0, '#e8d6ae'); q.addColorStop(0.6, '#c9b184'); q.addColorStop(1, 'rgba(160,130,90,0)');
  g.fillStyle = q; g.beginPath(); g.ellipse(76, 66, 58, 40, 0, 0, 7); g.fill();
  for (let i = 0; i < 700; i++) { const a = r() * 6.28, d = Math.sqrt(r()), s = 0.4 + r() * 1.1; g.fillStyle = r() > 0.5 ? 'rgba(120,90,56,.55)' : 'rgba(255,246,220,.7)'; g.beginPath(); g.arc(76 + Math.cos(a) * 54 * d, 66 + Math.sin(a) * 36 * d, s, 0, 7); g.fill(); }
  return c;
}
