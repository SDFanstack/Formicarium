import type Phaser from 'phaser';
import type { Species } from '../data/species';

export type Body = 'obrera' | 'mayor' | 'reina' | 'alado';
export const TW = 96, TH = 72, BODY_LEN = 76;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Dibuja una hormiga vista desde arriba, mirando a la derecha. frames 0-3 marcha, 4-5 reposo (antenas). */
function drawAnt(g: CanvasRenderingContext2D, sp: Species, body: Body, frame: number) {
  const cy = TH / 2, walk = frame < 4;
  const head = body === 'mayor' ? 15 : 10, gaster = body === 'reina' ? 21 : 17;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = hex(sp.color.legs);
  // seis patas en marcha de trípode alterno
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const tripod = (i + (side > 0 ? 1 : 0)) % 2;
    const phase = walk ? Math.sin((frame / 4 + tripod / 2) * Math.PI * 2) * 6 : 0;
    const x0 = 52 - i * 5, kx = x0 + (1 - i) * 11 + phase * 0.5, ky = cy + side * 17;
    const fx = kx + (1 - i) * 9 + phase, fy = cy + side * (29 - (i === 1 ? 1 : 0));
    g.lineWidth = 3; g.beginPath(); g.moveTo(x0, cy + side * 3); g.lineTo(kx, ky); g.stroke();
    g.lineWidth = 1.8; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.lineTo(fx + (1 - i) * 3 - 1, fy + side * 3); g.stroke();
  }
  // antenas acodadas
  const wig = Math.sin(frame * 1.9) * (walk ? 3 : 6);
  g.lineWidth = 1.8;
  for (const side of [-1, 1]) {
    g.beginPath(); g.moveTo(74, cy + side * 5); g.lineTo(82, cy + side * 17 + wig * side * 0.4); g.lineTo(92 + wig * 0.3, cy + side * 11 + wig); g.stroke();
  }
  const blob = (x: number, rx: number, ry: number, color: number) => {
    const gr = g.createRadialGradient(x - rx * 0.2, cy - ry * 0.45, 1, x, cy, rx * 1.2);
    gr.addColorStop(0, '#8d7a6c'); gr.addColorStop(0.3, hex(color)); gr.addColorStop(1, '#0b0706');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
  };
  blob(25, gaster, gaster * 0.68, sp.color.body);
  g.strokeStyle = 'rgba(190,160,130,.28)'; g.lineWidth = 1;
  for (let i = -1; i < 2; i++) { g.beginPath(); g.ellipse(25 + i * 7 - 5, cy, 5, gaster * 0.55, 0, -1.1, 1.1); g.stroke(); }
  blob(43, 4, 4, sp.color.body); // pecíolo
  if (sp.id === 'messor_barbarus') blob(38, 3, 3.5, sp.color.body); // pospecíolo (Myrmicinae)
  blob(54, body === 'reina' || body === 'alado' ? 14 : 11, body === 'reina' || body === 'alado' ? 9 : 6.5, sp.id === 'formica_rufa' || sp.id === 'camponotus_ligniperda' ? sp.color.legs : sp.color.body);
  blob(71, head * 0.95, head, sp.color.head);
  g.fillStyle = '#050303';
  for (const side of [-1, 1]) { g.beginPath(); g.ellipse(72, cy + side * head * 0.72, 3, 2.2, 0, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#3a1d12'; g.lineWidth = body === 'mayor' ? 3 : 2;
  for (const side of [-1, 1]) { g.beginPath(); g.moveTo(70 + head * 0.8, cy + side * 5); g.quadraticCurveTo(76 + head, cy + side * 5, 74 + head, cy + side); g.stroke(); }
  if (body === 'alado') {
    g.fillStyle = 'rgba(210,225,235,.35)'; g.strokeStyle = 'rgba(120,130,140,.6)'; g.lineWidth = 0.8;
    for (const side of [-1, 1]) { g.beginPath(); g.ellipse(30, cy + side * 11, 30, 8, side * -0.22, 0, Math.PI * 2); g.fill(); g.stroke(); }
  }
}
export function makeTextures(scene: Phaser.Scene, sp: Species) {
  for (const body of ['obrera', 'mayor', 'reina', 'alado'] as Body[]) for (let f = 0; f < 6; f++) {
    const key = `${sp.id}-${body}-${f}`;
    if (scene.textures.exists(key)) continue;
    const t = scene.textures.createCanvas(key, TW, TH)!;
    drawAnt(t.getContext(), sp, body, f); t.refresh();
  }
  const mk = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h)!; draw(t.getContext()); t.refresh();
  };
  const oval = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke: string) => {
    g.fillStyle = fill; g.strokeStyle = stroke; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  };
  mk('huevo', 24, 16, g => oval(g, 12, 8, 9, 5.5, '#f6f1dc', '#b7ae90'));
  mk('larva', 40, 28, g => {
    g.lineCap = 'round';
    for (const [w, c] of [[15, '#b9ad88'], [12, '#efe6c8']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(20, 8, 12, 0.35, 2.7); g.stroke(); }
    g.fillStyle = '#c9b888'; g.beginPath(); g.arc(31, 12, 3.5, 0, 7); g.fill();
  });
  mk('capullo', 40, 24, g => { oval(g, 20, 12, 17, 9, '#d8bf8e', '#8f774c'); g.fillStyle = '#5b4226'; g.beginPath(); g.arc(5, 12, 2.5, 0, 7); g.fill(); });
  mk('pupa', 40, 24, g => { oval(g, 16, 12, 11, 7, '#efe7cf', '#a59a7a'); oval(g, 30, 12, 7, 6, '#efe7cf', '#a59a7a'); g.fillStyle = '#7a6a50'; g.beginPath(); g.arc(32, 9, 1.6, 0, 7); g.fill(); });
}
