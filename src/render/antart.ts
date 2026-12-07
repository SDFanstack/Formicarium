/** Hormiga articulada: cuerpo en capas con sombreado, patas con cinemática inversa (marcha en trípode),
 *  antenas segmentadas y mandíbulas. Se dibuja en unidades del modelo (≈ 1 unidad = 1/104 de la longitud). */
import type { Species } from '../data/species';
import { blob, css, dim, lit, mix, path, prng, rgb, softShadow, type C } from './paint';

export type Kind = 'obrera' | 'mayor' | 'reina' | 'alado' | 'macho';
export const UW = 156, UH = 84, UOX = 82, UOY = 42, BODY_U = 104;
export interface AntPose { gait: number; tAnt: number; mand: number; moving: number; curl: number; grip: boolean; seed: number; shade: number }

interface Look { body: C; head: C; thorax: C; legs: C; gloss: number; hair: 'gold' | 'fine' | 'sparse'; hairCol: C; nodes: 1 | 2; spines: boolean; club: boolean; eye: number; striate: boolean }
function look(sp: Species): Look {
  switch (sp.id) {
    case 'messor_barbarus': return { body: [26, 18, 15], head: [118, 44, 24], thorax: [58, 26, 18], legs: [70, 32, 20], gloss: 0.62, hair: 'sparse', hairCol: [200, 160, 90], nodes: 2, spines: true, club: true, eye: 2.1, striate: true };
    case 'lasius_niger': return { body: [50, 36, 26], head: [56, 40, 28], thorax: [58, 42, 30], legs: [96, 72, 50], gloss: 0.1, hair: 'fine', hairCol: [160, 142, 116], nodes: 1, spines: false, club: false, eye: 2.7, striate: false };
    case 'camponotus_ligniperda': return { body: [24, 18, 16], head: [28, 20, 18], thorax: [112, 44, 24], legs: [124, 54, 30], gloss: 0.55, hair: 'gold', hairCol: [214, 172, 96], nodes: 1, spines: false, club: false, eye: 3.1, striate: false };
    default: return { body: [40, 28, 24], head: [118, 48, 28], thorax: [176, 72, 36], legs: [112, 50, 30], gloss: 0.4, hair: 'sparse', hairCol: [190, 150, 100], nodes: 1, spines: false, club: false, eye: 3, striate: false };
  }
}
const sm = (u: number) => u * u * (3 - 2 * u);

export function drawAnt(ctx: CanvasRenderingContext2D, sp: Species, kind: Kind, pose: AntPose, k: number) {
  const L = look(sp), rnd = prng(pose.seed * 977 + 13), sh = pose.shade;
  const adj = (c: C): C => [c[0] * sh, c[1] * sh, c[2] * sh];
  const bodyC = adj(L.body), headC = adj(L.head), thC = adj(L.thorax), legC = adj(L.legs);
  const q = kind === 'reina', al = kind === 'alado', ma = kind === 'macho', mj = kind === 'mayor', big = q || al;
  ctx.save(); ctx.translate(UOX * k, UOY * k); ctx.scale(k, k); ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  const gR = q ? [29, 19] : al ? [25, 16] : ma ? [21, 9] : mj ? [21, 14.5] : [18.5, 12.8];
  const gC = q ? -42 : al ? -39 : ma ? -35 : -33.5, ls = q ? 1.12 : al ? 1.08 : ma ? 1.25 : mj ? 1.1 : 1;
  const headR = mj ? [15, 14] : ma ? [6.5, 7] : [10.5, 9.6], headX = mj ? 34 : 31;

  // sombras de contacto
  softShadow(ctx, gC + 2, 3, gR[0] * 1.15, gR[1] * 1.25, 0.34);
  softShadow(ctx, 6, 3, 22, big ? 17 : 11, 0.34);
  softShadow(ctx, headX + 1, 3, headR[0] * 1.3, headR[1] * 1.3, 0.32);

  // ---- patas ----
  const hipX = [13, 4, -4], restX = [27, 9, -19], restY = [27, 32, 30], fem = [13, 14, 17], tib = [13, 14.5, 18.5], tar = [7, 7.5, 9];
  const legs: { pts: C | number[]; w: number[] }[] = [];
  const A = 7.5 * pose.moving, curl = pose.curl;
  const segs: [number, number, number, number, number][] = [];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const ph = (((pose.gait + ((i + (s > 0 ? 0 : 1)) % 2) * 0.5) % 1) + 1) % 1;
    let xo = 0, lift = 0;
    if (ph < 0.55) xo = A * (1 - 2 * (ph / 0.55)); else { const u = (ph - 0.55) / 0.45; xo = -A + 2 * A * sm(u); lift = Math.sin(Math.PI * u); }
    const hx = hipX[i], hy = s * 3.4;
    let fx = (restX[i] + xo) * ls, fy = s * (restY[i] * ls + lift * 2.4);
    if (curl > 0) { fx = hx + (fx - hx) * (1 - 0.5 * curl); fy = hy + (fy - hy) * (1 - 0.5 * curl); }
    const dx = (1 - i) * 0.35, dl = Math.hypot(dx, 1), tl = tar[i] * ls * (1 - 0.3 * curl);
    let ax = fx - (dx / dl) * tl, ay = fy - (s / dl) * tl;
    const a = fem[i] * ls, b = tib[i] * ls;
    let ddx = ax - hx, ddy = ay - hy, d = Math.hypot(ddx, ddy);
    const dmax = a + b - 0.3, dmin = Math.abs(a - b) + 0.5;
    if (d > dmax) { ax = hx + (ddx / d) * dmax; ay = hy + (ddy / d) * dmax; ddx = ax - hx; ddy = ay - hy; d = dmax; }
    if (d < dmin) d = dmin;
    const xx = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - xx * xx));
    const ux = ddx / (Math.hypot(ddx, ddy) || 1), uy = ddy / (Math.hypot(ddx, ddy) || 1);
    let px = -uy, py = ux; const want = [(1 - i) * 0.6, s]; // rodilla hacia fuera; delante en las patas anteriores y detrás en las posteriores
    if (px * want[0] + py * want[1] < 0) { px = -px; py = -py; }
    const kx = hx + ux * xx + px * hh, ky = hy + uy * xx + py * hh;
    segs.push([hx, hy, kx, ky, i * 2 + (s > 0 ? 1 : 0)]);
    legs.push({ pts: [hx, hy, kx, ky, ax, ay, fx, fy, s, i], w: [] });
  }
  void segs;
  // sombras de patas
  ctx.strokeStyle = 'rgba(6,3,0,.22)'; ctx.lineWidth = 2.6;
  for (const l of legs) { const p = l.pts as number[]; ctx.beginPath(); ctx.moveTo(p[0] + 1.6, p[1] + 2.6); ctx.lineTo(p[2] + 1.6, p[3] + 2.6); ctx.lineTo(p[4] + 1.6, p[5] + 2.6); ctx.lineTo(p[6] + 1.6, p[7] + 2.6); ctx.stroke(); }
  const stroke = (x0: number, y0: number, x1: number, y1: number, w: number, c: C) => {
    ctx.strokeStyle = css(dim(c, 0.35)); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = css(c); ctx.lineWidth = w * 0.78; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = css(lit(c, 0.45), 0.2 + L.gloss * 0.5); ctx.lineWidth = w * 0.28; ctx.beginPath(); ctx.moveTo(x0 - w * 0.12, y0 - w * 0.2); ctx.lineTo(x1 - w * 0.12, y1 - w * 0.2); ctx.stroke();
  };
  for (const l of legs) {
    const p = l.pts as number[], i = p[9], s = p[8], wf = (i === 2 ? 4 : 3.6) * ls;
    stroke(p[0], p[1], p[2], p[3], wf, legC);
    stroke(p[2], p[3], p[4], p[5], wf * 0.68, legC);
    stroke(p[4], p[5], p[6], p[7], wf * 0.4, dim(legC, 0.12));
    ctx.fillStyle = css(dim(legC, 0.3)); ctx.beginPath(); ctx.arc(p[2], p[3], wf * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = css(lit(legC, 0.35), 0.4); ctx.beginPath(); ctx.arc(p[2] - 0.4, p[3] - 0.5, wf * 0.25, 0, 7); ctx.fill();
    // espinas de la tibia y garra
    ctx.strokeStyle = css(dim(legC, 0.2), 0.8); ctx.lineWidth = 0.5;
    for (let h = 0; h < 4; h++) { const t = 0.25 + h * 0.2, x = p[2] + (p[4] - p[2]) * t, y = p[3] + (p[5] - p[3]) * t; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.5, y + s * 0.9); ctx.stroke(); }
    ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(p[6], p[7]); ctx.lineTo(p[6] + 1.8, p[7] + s * 0.9); ctx.moveTo(p[6], p[7]); ctx.lineTo(p[6] + 0.6, p[7] + s * 2); ctx.stroke();
  }

  // ---- cuerpo (con ligero balanceo al caminar) ----
  ctx.save(); ctx.translate(6, 0); ctx.rotate(Math.sin(pose.gait * Math.PI * 2) * 0.035 * pose.moving); ctx.translate(-6, 0);
  const breathe = 1 + 0.025 * Math.sin(pose.tAnt * 3.1 + pose.seed);

  // gáster: segmentos y pubescencia
  blob(ctx, gC, 0, gR[0] * breathe, gR[1] * breathe, bodyC, {
    gloss: L.gloss * 0.9, n: 2.15, rim: 0.7,
    tex: c => {
      for (let i = 1; i < 6; i++) {
        const x = gC - gR[0] * 0.78 + i * gR[0] * 0.3, hh = gR[1] * Math.sqrt(Math.max(0.05, 1 - ((x - gC) / gR[0]) ** 2));
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, -hh); c.quadraticCurveTo(x + 3, 0, x, hh); c.stroke();
        c.strokeStyle = css(lit(bodyC, 0.4), 0.14 + L.gloss * 0.2); c.lineWidth = 0.7; c.beginPath(); c.moveTo(x + 1, -hh); c.quadraticCurveTo(x + 4, 0, x + 1, hh); c.stroke();
        if (L.hair === 'gold') { c.strokeStyle = css(L.hairCol, 0.55); c.lineWidth = 0.45; for (let j = 0; j < 22; j++) { const yy = (j / 21 - 0.5) * 2 * hh * 0.92, off = 0.8; c.beginPath(); c.moveTo(x + 0.4, yy); c.lineTo(x - 2.3, yy + (yy > 0 ? off : -off)); c.stroke(); } }
      }
      const n = L.hair === 'fine' ? 240 : L.hair === 'gold' ? 60 : 38;
      c.strokeStyle = css(L.hairCol, L.hair === 'fine' ? 0.3 : 0.5); c.lineWidth = 0.4;
      for (let h = 0; h < n; h++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()), x = gC + Math.cos(a) * gR[0] * r, y = Math.sin(a) * gR[1] * r; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2.2, y + (rnd() - 0.5) * 1.4); c.stroke(); }
    },
  });
  // pecíolo / nodos
  const pet = (x: number, rx: number, ry: number) => blob(ctx, x, 0, rx, ry, dim(bodyC, 0.05), { gloss: L.gloss * 0.6, rim: 0.6 });
  if (L.nodes === 2) { pet(-14.5, 3, 3); pet(-19.5, 3.6, 3.4); } else { blob(ctx, -13, 0, 4.2, 3.2, dim(bodyC, 0.05), { gloss: L.gloss * 0.5, rim: 0.4 }); blob(ctx, -15.5, 0, 3, 4.6, dim(bodyC, 0.05), { gloss: L.gloss * 0.5, n: 2.6, rim: 0.4 }); }

  // tórax
  if (big || ma) {
    const ts = big ? 1 : 0.8;
    blob(ctx, 5, 0, 17 * ts, 11.5 * ts, thC, {
      gloss: L.gloss, n: 2.3, tex: c => {
        c.strokeStyle = 'rgba(0,0,0,.32)'; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(-8, -9 * ts); c.quadraticCurveTo(-3, 0, -8, 9 * ts); c.moveTo(8, -9 * ts); c.quadraticCurveTo(13, 0, 8, 9 * ts); c.moveTo(-6, 0); c.lineTo(14, 0); c.stroke();
        if (big) { c.fillStyle = 'rgba(0,0,0,.35)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(6, s * 8, 2.4, 1.6, 0, 0, 7); c.fill(); } } // cicatrices alares
      },
    });
    blob(ctx, 19, 0, 6.2 * ts, 7 * ts, thC, { gloss: L.gloss });
  } else {
    const t = mj ? 1.15 : 1;
    // mesosoma continuo (pronoto + mesonoto + propodeo en una sola pieza) con suturas pintadas
    blob(ctx, 5, 0, 17.5 * t, 6.9 * t, thC, {
      gloss: L.gloss, n: 2.5, rim: 0.45, tex: c => {
        c.strokeStyle = 'rgba(0,0,0,.30)'; c.lineWidth = 0.55;
        for (const x of [-1.5, 8.5]) { c.beginPath(); c.moveTo(x, -5.2 * t); c.quadraticCurveTo(x + 1.2, 0, x, 5.2 * t); c.stroke(); }
        c.strokeStyle = 'rgba(0,0,0,.2)'; for (let j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(11, j * 1.7); c.lineTo(21, j * 1.8); c.stroke(); }
      },
    });
    blob(ctx, 17, 0, 6.2 * t, 5.6 * t, thC, { gloss: L.gloss, rim: 0.4 });
    if (L.spines) { ctx.fillStyle = css(dim(thC, 0.1)); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-10, s * 3); ctx.lineTo(-17.5, s * 4.6); ctx.lineTo(-11, s * 6.2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 0.4; ctx.stroke(); } }
    if (L.hair !== 'fine') { ctx.strokeStyle = css(L.hairCol, 0.55); ctx.lineWidth = 0.45; for (let h = 0; h < 14; h++) { const x = -9 + rnd() * 30, y = (rnd() - 0.5) * 12; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 1.4, y + (y > 0 ? 2 : -2)); ctx.stroke(); } }
  }

  // cabeza
  blob(ctx, headX, 0, headR[0], headR[1], headC, {
    gloss: L.gloss, n: mj ? 2.5 : 2.4, tex: c => {
      if (L.striate) { c.lineWidth = 0.45; for (let j = -6; j <= 6; j++) { c.strokeStyle = j % 2 ? 'rgba(0,0,0,.2)' : css(lit(headC, 0.4), 0.14); c.beginPath(); c.moveTo(headX + headR[0] * 0.8, j * headR[1] * 0.13); c.quadraticCurveTo(headX - 1, j * headR[1] * 0.19, headX - headR[0] * 0.9, j * headR[1] * 0.14); c.stroke(); } }
      c.fillStyle = 'rgba(0,0,0,.18)'; for (let j = 0; j < 22; j++) { c.beginPath(); c.arc(headX + (rnd() - 0.5) * headR[0] * 1.5, (rnd() - 0.5) * headR[1] * 1.6, 0.35, 0, 7); c.fill(); }
      if (kind === 'alado' || q) { c.fillStyle = 'rgba(15,8,4,.8)'; for (const [x, y] of [[headX - 3, 0], [headX - 1, -2.6], [headX - 1, 2.6]]) { c.beginPath(); c.arc(x, y, 0.9, 0, 7); c.fill(); } } // ocelos
    },
  });
  // ojos compuestos
  const er = L.eye * (ma ? 1.9 : 1);
  for (const s of [-1, 1]) {
    const ex = headX + 1.5, ey = s * (headR[1] * 0.86 - er * 0.35);
    blob(ctx, ex, ey, er * 1.1, er * 0.88, [16, 11, 9], { gloss: 0.9, rim: 0.2, rot: s * 0.3 });
    ctx.fillStyle = 'rgba(255,255,255,.16)'; for (let a = 0; a < 6; a++) { ctx.beginPath(); ctx.arc(ex + (rnd() - 0.5) * er * 1.2, ey + (rnd() - 0.5) * er, 0.25, 0, 7); ctx.fill(); }
  }
  // mandíbulas
  const open = 0.14 + pose.mand * 0.6 * (pose.grip ? 0.25 : 1);
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(headX + headR[0] * 0.92, s * 4.3); ctx.rotate(s * open); ctx.scale(1, s);
    ctx.beginPath(); ctx.moveTo(0, -1.9); ctx.lineTo(5.5, -1.7); ctx.lineTo(9.8, 0.5); ctx.lineTo(8.1, 1.4); ctx.lineTo(7.2, 0.4); ctx.lineTo(5.9, 1.5); ctx.lineTo(4.6, 0.5); ctx.lineTo(3.2, 1.3); ctx.lineTo(0, 1.8); ctx.closePath();
    const mg = ctx.createLinearGradient(0, -2, 0, 2); mg.addColorStop(0, css(lit(headC, 0.25))); mg.addColorStop(1, css(dim(headC, 0.5)));
    ctx.fillStyle = mg; ctx.fill(); ctx.strokeStyle = 'rgba(10,5,2,.7)'; ctx.lineWidth = 0.45; ctx.stroke();
    ctx.fillStyle = 'rgba(20,8,3,.85)'; ctx.beginPath(); ctx.moveTo(9.8, 0.5); ctx.lineTo(8.2, 1.2); ctx.lineTo(8.6, -0.4); ctx.fill();
    ctx.restore();
  }
  // antenas
  const as = ma ? 1.15 : 1;
  for (const s of [-1, 1]) {
    let x = headX + headR[0] * 0.78, y = s * 4.6, ang = s * 0.85 + Math.sin(pose.tAnt * 1.6 + s * 1.4 + pose.seed) * 0.12;
    const antC = dim(legC, 0.25);
    const seg = (len: number, w: number) => {
      const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
      ctx.strokeStyle = css(dim(antC, 0.4)); ctx.lineWidth = w + 0.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.strokeStyle = css(lit(antC, 0.12)); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.strokeStyle = css(lit(antC, 0.5), 0.35); ctx.lineWidth = w * 0.3; ctx.beginPath(); ctx.moveTo(x - 0.1, y - 0.2); ctx.lineTo(nx - 0.1, ny - 0.2); ctx.stroke();
      x = nx; y = ny;
    };
    seg(14.5 * as, 1.5);
    ctx.fillStyle = css(dim(antC, 0.3)); ctx.beginPath(); ctx.arc(x, y, 1.1, 0, 7); ctx.fill();
    ang -= s * 1.15;
    for (let i = 0; i < 10; i++) {
      ang += Math.sin(pose.tAnt * 3.2 + s * 1.3 + i * 0.4 + pose.seed * 0.7) * 0.075 - s * 0.05;
      seg(2.25 * as, L.club && i >= 7 ? 2.1 : 1.15);
    }
  }
  // alas
  if (al) {
    for (const s of [-1, 1]) {
      for (const [sx, sy, len, a] of [[4, 5, 1, 0.2], [3, 4, 0.78, 0.17]] as number[][]) {
        ctx.save(); ctx.scale(1, 1); ctx.beginPath();
        ctx.moveTo(sx, s * sy); ctx.bezierCurveTo(-4, s * 18 * len, -30 * len, s * 30 * len, -56 * len, s * 24 * len); ctx.bezierCurveTo(-48 * len, s * 12, -25 * len, s * 5, -6, s * 3); ctx.closePath();
        const wg = ctx.createLinearGradient(0, 0, -50, s * 20); wg.addColorStop(0, `rgba(230,236,240,${a + 0.12})`); wg.addColorStop(1, `rgba(200,212,220,${a})`);
        ctx.fillStyle = wg; ctx.fill(); ctx.strokeStyle = 'rgba(110,90,60,.55)'; ctx.lineWidth = 0.55; ctx.stroke();
        ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(110,90,60,.4)';
        for (let v = 0; v < 5; v++) { ctx.beginPath(); ctx.moveTo(sx, s * sy); ctx.quadraticCurveTo(-20 * len, s * (8 + v * 4) * len, -50 * len + v * 4, s * (22 - v * 2) * len); ctx.stroke(); }
        ctx.restore();
      }
    }
  }
  ctx.restore(); // balanceo
  ctx.restore();
}
