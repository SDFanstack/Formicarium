/** Primitivas de pintado: sombreado volumétrico, brillos, gotas. Todo procedural. */
export type C = [number, number, number];
export const rgb = (n: number): C => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
export const mix = (a: C, b: C, t: number): C => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lit = (c: C, t: number) => mix(c, [255, 255, 255], t);
export const dim = (c: C, t: number) => mix(c, [0, 0, 0], t);
export const css = (c: C, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export function prng(seed: number) {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

/** Contorno de superelipse (n=2 elipse; n>2 más cuadrada). */
export function path(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot = 0, n = 2, steps = 40) {
  const cr = Math.cos(rot), sr = Math.sin(rot);
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const x = Math.sign(ca) * Math.abs(ca) ** (2 / n) * rx, y = Math.sign(sa) * Math.abs(sa) ** (2 / n) * ry;
    const px = cx + x * cr - y * sr, py = cy + x * sr + y * cr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
export interface BlobOpts { gloss?: number; n?: number; rot?: number; rim?: number; tex?: (ctx: CanvasRenderingContext2D) => void; alpha?: number }
/** Volumen sombreado: degradado de luz, oclusión en el borde, luz de rebote y brillo especular. */
export function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: C, o: BlobOpts = {}) {
  const { gloss = 0.4, n = 2, rot = 0, rim = 0.5 } = o, R = Math.max(rx, ry);
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  path(ctx, cx, cy, rx, ry, rot, n);
  const g = ctx.createRadialGradient(cx - rx * 0.18, cy - ry * 0.32, 0, cx, cy, R * 1.15);
  g.addColorStop(0, css(lit(color, 0.22 + gloss * 0.22))); g.addColorStop(0.5, css(color)); g.addColorStop(1, css(dim(color, 0.62)));
  ctx.fillStyle = g; ctx.fill(); ctx.clip();
  path(ctx, cx, cy, rx, ry, rot, n);
  ctx.lineWidth = Math.min(rx, ry) * 0.6; ctx.strokeStyle = `rgba(0,0,0,${rim * 0.5})`; ctx.stroke();
  const b = ctx.createLinearGradient(0, cy + ry * 0.1, 0, cy + ry);
  b.addColorStop(0, 'rgba(255,225,190,0)'); b.addColorStop(1, css(lit(color, 0.5), 0.16));
  ctx.fillStyle = b; ctx.fillRect(cx - rx, cy, rx * 2, ry);
  o.tex?.(ctx);
  // microtextura de la cutícula: poros y rugosidad
  const rr = prng(Math.round(cx * 31 + cy * 17 + rx * 7));
  const nn = Math.min(260, Math.round(rx * ry * 0.9));
  for (let i = 0; i < nn; i++) {
    const a = rr() * 6.283, d = Math.sqrt(rr()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    ctx.fillStyle = rr() > 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.07)'; ctx.fillRect(x, y, 0.35, 0.35);
  }
  if (gloss > 0.25) { // reflejo de ventana sobre la superficie curva
    ctx.save(); ctx.translate(cx, cy - ry * 0.52); ctx.rotate(rot);
    const w = ctx.createLinearGradient(-rx * 0.7, 0, rx * 0.7, 0);
    w.addColorStop(0, 'rgba(255,255,255,0)'); w.addColorStop(0.3, `rgba(255,255,255,${gloss * 0.34})`); w.addColorStop(0.7, `rgba(255,255,255,${gloss * 0.22})`); w.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = w; ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.7, Math.max(0.2, ry * 0.075), 0, 0, 7); ctx.fill(); ctx.restore();
  }
  if (gloss > 0) {
    ctx.save(); ctx.translate(cx - rx * 0.2, cy - ry * 0.4); ctx.rotate(rot); ctx.scale(Math.max(0.01, rx * 0.55), Math.max(0.01, ry * 0.2));
    const s = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    s.addColorStop(0, `rgba(255,255,255,${0.8 * gloss})`); s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
export function softShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a = 0.4, rot = 0) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(8,4,0,${a})`); g.addColorStop(0.55, `rgba(8,4,0,${a * 0.55})`); g.addColorStop(1, 'rgba(8,4,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
}
/** Gota convexa: borde oscuro por refracción, cáustica clara en la base y brillos de ventana. */
export function droplet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: C, opacity: number) {
  softShadow(ctx, x + r * 0.25, y + r * 0.4, r * 1.35, r * 1.1, 0.35);
  const g = ctx.createRadialGradient(x + r * 0.15, y + r * 0.2, r * 0.1, x, y, r);
  g.addColorStop(0, css(lit(color, 0.35), opacity * 0.35)); g.addColorStop(0.65, css(color, opacity * 0.5)); g.addColorStop(0.92, css(dim(color, 0.45), opacity)); g.addColorStop(1, css(dim(color, 0.6), opacity * 0.8));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  const c = ctx.createRadialGradient(x + r * 0.2, y + r * 0.62, 0, x + r * 0.2, y + r * 0.62, r * 0.55);
  c.addColorStop(0, css(lit(color, 0.7), opacity * 0.55)); c.addColorStop(1, css(color, 0));
  ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.28, r * 0.17, -0.7, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(x + r * 0.42, y + r * 0.4, r * 0.1, 0, 7); ctx.fill();
}
