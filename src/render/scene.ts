/** Visualización fotorrealista: solo lee instantáneas de la simulación, nunca la modifica. */
import Phaser from 'phaser';
import { FOODS } from '../data/foods';
import { SPECIES, type Species } from '../data/species';
import type { Worker, Queen, State } from '../sim/types';
import { ARENA, CELL, GW, H, NEST_W, PX_PER_MM, W, isAnnex } from '../sim/world';
import { HABITATS } from '../data/habitats';
import { INTRUDERS, WEAPONS } from '../data/intruders';
import * as art2 from './art2';
import type { Decor, DecorType, Intruder } from '../sim/types';
import { drawAnt, BODY_U, UH, UOX, UOY, UW, type Kind } from './antart';
import * as art from './art';
import { cv } from './paint';
import * as wa from './worldart';

const KS = [0.55, 1.3], KLIVE = 3.4, MAXLIVE = 10, NFR = 12;
const h = (id: number, k: number) => { const v = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
interface AntD { mm: number; kind: Kind; carry: Worker['carry']; task: string; health: number; atk?: number; hit?: number }
interface Ant { s: Phaser.GameObjects.Image; carry?: Phaser.GameObjects.Image; tx: number; ty: number; a: number; gait: number; mv: number; d: AntD; tex: string; slot: number; lenW: number; hurt?: boolean }

export class NestScene extends Phaser.Scene {
  state: State | null = null; daylight = 1;
  selected: number | null = null; follow = false; showTrails = false; showLabels = true; fx = true;
  tool: 'sel' | 'pinzas' = 'sel'; placing: DecorType | null = null; held: { kind: 'food' | 'ant' | 'brood' | 'intruder'; id: number } | null = null;
  onCommand: (c: { type: string; [k: string]: unknown }) => void = () => {};
  private decorImgs = new Map<number, Phaser.GameObjects.Image>(); private intrImgs = new Map<number, { s: Phaser.GameObjects.Image; v: Intruder; g: number }>();
  private fxg!: Phaser.GameObjects.Graphics; private soilCv!: HTMLCanvasElement; private soilTex!: Phaser.Textures.CanvasTexture; private habKey = ''; private alarm: Record<string, number> = {}; private bridge!: Phaser.GameObjects.Graphics; private cursor!: Phaser.GameObjects.Graphics;
  onSelect: (id: number | null) => void = () => {};
  private ants = new Map<number, Ant>(); private broods = new Map<number, Phaser.GameObjects.Image>(); private corpses = new Map<number, Phaser.GameObjects.Image>();
  private foodImgs = new Map<number, Phaser.GameObjects.Image[]>(); private piles = new Map<string, Phaser.GameObjects.Image[]>();
  private trails!: Phaser.GameObjects.Graphics; private ring!: Phaser.GameObjects.Graphics;
  private nidoCv!: HTMLCanvasElement; private nidoTex!: Phaser.Textures.CanvasTexture; private detail!: Phaser.GameObjects.TileSprite;
  private night!: Phaser.GameObjects.Rectangle; private lampImg!: Phaser.GameObjects.Image; private vig!: Phaser.GameObjects.Image; 
  private labels: Phaser.GameObjects.Text[] = [];
  private nidoKey = ''; private lastBake = 0; private slow = 0; private game_ = ''; private fitted = false; private pinch = 0;
  private sp!: Species; private slotOf = new Map<number, number>(); private baked = new Set<string>();
  get zoom() { return this.cameras.main.zoom; }

  constructor() { super('nest'); }
  create() {
    const mk = (key: string, c: HTMLCanvasElement) => this.textures.addCanvas(key, c);
    this.soilCv = wa.soil(); this.soilTex = mk('suelo', this.soilCv)!; mk('acrilico', wa.acrylic()); mk('grano', wa.grain()); mk('lampara', wa.lamp()); { const g = wa.glare(), v = wa.vignette(), c = cv(v.width, v.height), x = c.getContext('2d')!; x.drawImage(g, 0, 0, c.width, c.height); x.drawImage(v, 0, 0); mk('vineta', c); }
    this.nidoCv = cv(W * wa.K, H * wa.K); this.nidoTex = this.textures.addCanvas('nido', this.nidoCv)!;
    this.add.image(0, 0, 'suelo').setOrigin(0).setScale(1 / wa.K).setDepth(0);
    this.add.image(0, 0, 'nido').setOrigin(0).setScale(1 / wa.K).setDepth(1);
    this.detail = this.add.tileSprite(0, 0, W, H, 'grano').setOrigin(0).setTileScale(0.45).setDepth(2).setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(0);
    this.trails = this.add.graphics().setDepth(3); this.ring = this.add.graphics().setDepth(40); this.fxg = this.add.graphics().setDepth(22); this.bridge = this.add.graphics().setDepth(2.5); this.cursor = this.add.graphics().setDepth(45);
    this.night = this.add.rectangle(W / 2, H / 2, W, H, 0x0a1230, 0).setDepth(20).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.lampImg = this.add.image(W * 0.42, 40, 'lampara').setScale(5.2, 3.8).setDepth(21).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    this.add.image(0, 0, 'acrilico').setOrigin(0).setScale(1 / wa.K).setDepth(25);
    this.vig = this.add.image(0, 0, 'vineta').setOrigin(0).setDepth(31).setScrollFactor(0);
    this.input.addPointer(1);
    const cam = this.cameras.main; let moved = 0;
    this.input.on('pointerdown', () => { moved = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (p1.isDown && p2?.isDown) { const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y); if (this.pinch) this.zoomBy(d / this.pinch); this.pinch = d; moved = 99; return; }
      this.pinch = 0;
      if (!p.isDown) return;
      const dx = p.x - p.prevPosition.x, dy = p.y - p.prevPosition.y; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { this.follow = false; cam.scrollX -= dx / cam.zoom; cam.scrollY -= dy / cam.zoom; }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => { this.pinch = 0; if (moved <= 6) this.click(p.worldX, p.worldY); });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => this.zoomAt(dy > 0 ? 0.87 : 1.15, p));
    this.scale.on('resize', () => this.layoutScreen());
    this.layoutScreen();
  }
  private layoutScreen() { const w = this.scale.width, h2 = this.scale.height; this.vig?.setDisplaySize(w / this.cameras.main.zoom, h2 / this.cameras.main.zoom); }
  zoomBy(f: number) { const c = this.cameras.main; c.setZoom(Phaser.Math.Clamp(c.zoom * f, 0.25, 14)); }
  private zoomAt(f: number, p: Phaser.Input.Pointer) {
    const c = this.cameras.main, before = c.getWorldPoint(p.x, p.y); this.zoomBy(f); const after = c.getWorldPoint(p.x, p.y);
    c.scrollX += before.x - after.x; c.scrollY += before.y - after.y; this.follow = false;
  }
  fit() { const c = this.cameras.main; c.setSize(this.scale.width, this.scale.height); c.setZoom(Math.min(this.scale.width / W, this.scale.height / H)); c.centerOn(W / 2, H / 2); this.follow = false; this.layoutScreen(); }
  private click(x: number, y: number) {
    if (this.placing) { this.onCommand({ type: 'decor', dtype: this.placing, x, y }); return; }
    if (this.tool === 'pinzas') {
      if (this.held) { this.onCommand({ type: 'move', kind: this.held.kind, id: this.held.id, x, y }); this.held = null; return; }
      const t = this.nearest(x, y, 16);
      if (t && t.kind !== 'decor') { this.held = { kind: t.kind, id: t.id }; this.selected = t.id; this.onSelect(t.id); }
      return;
    }
    this.pick(x, y);
  }
  private nearest(x: number, y: number, r: number): { kind: 'ant' | 'brood' | 'intruder' | 'food' | 'decor'; id: number } | null {
    let best = r / Math.max(1, this.zoom * 0.6), res: { kind: 'ant' | 'brood' | 'intruder' | 'food' | 'decor'; id: number } | null = null;
    const test = (px: number, py: number, kind: 'ant' | 'brood' | 'intruder' | 'food' | 'decor', id: number, pad = 0) => { const d = Math.hypot(px - x, py - y) - pad; if (d < best) { best = d; res = { kind, id }; } };
    for (const [id, a] of this.ants) test(a.s.x, a.s.y, 'ant', id);
    for (const [id, b] of this.broods) test(b.x, b.y, 'brood', id, -2);
    for (const [id, o] of this.intrImgs) test(o.s.x, o.s.y, 'intruder', id, o.s.displayWidth * 0.25);
    for (const [id, im] of this.decorImgs) test(im.x, im.y, 'decor', id, im.displayWidth * 0.35);
    if (this.state) for (const f of this.state.foods) test(f.x, f.y, 'food', f.id, 6);
    return res;
  }
  positionOf(id: number): { x: number; y: number } | null {
    const a = this.ants.get(id)?.s ?? this.broods.get(id) ?? this.intrImgs.get(id)?.s ?? this.decorImgs.get(id);
    return a ? { x: a.x, y: a.y } : null;
  }
  focusOn(x: number, y: number, zoom: number) { const c = this.cameras.main; c.setZoom(Phaser.Math.Clamp(zoom, 0.25, 14)); c.centerOn(x, y); this.follow = false; }
  /** Fotografía de la vista actual (sin la interfaz) con sello de fecha. */
  photo(label: string): Promise<Blob | null> {
    return new Promise(res => {
      this.game.renderer.snapshot(img => {
        if (!(img instanceof HTMLImageElement)) { res(null); return; }
        const go = () => { const c = cv(img.width, img.height), g = c.getContext('2d')!; g.drawImage(img, 0, 0); g.font = `${Math.round(img.height / 45)}px ui-monospace, Menlo, monospace`; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, img.height - img.height / 22, img.width, img.height / 22); g.fillStyle = '#a8efe0'; g.fillText(label, img.height / 60, img.height - img.height / 70); c.toBlob(b => res(b), 'image/png'); };
        if (img.complete) go(); else img.onload = go;
      });
    });
  }
  private pick(x: number, y: number) {
    let best = 12 / Math.max(1, this.zoom * 0.6), id: number | null = null;
    for (const [aid, a] of this.ants) { const d = Math.hypot(a.s.x - x, a.s.y - y); if (d < best) { best = d; id = aid; } }
    for (const [bid, b] of this.broods) { const d = Math.hypot(b.x - x, b.y - y) + 2; if (d < best) { best = d; id = bid; } }
    const o = this.nearest(x, y, 14);
    if (o && (o.kind === 'intruder' || o.kind === 'decor')) id = o.id;
    this.selected = id; this.onSelect(id);
  }

  // ---------- recursos gráficos por especie ----------
  private tex(key: string, c: HTMLCanvasElement) { if (!this.textures.exists(key)) this.textures.addCanvas(key, c); }
  private makeArt(sp: Species) {
    this.sp = sp;
    for (const key of this.textures.getTextureKeys()) if (key.startsWith('ant-') || key.startsWith('live')) this.textures.remove(key);
    this.baked.clear();
    this.tex('huevo', art.egg()); for (let i = 0; i < 3; i++) { this.tex('larva' + i, art.larva(i)); this.tex('pupa' + i, art.pupa(i)); }
    this.tex('capullo0', art.cocoon(0)); this.tex('capullo1', art.cocoon(1));
    this.tex('f-grillo', art.cricket()); this.tex('f-tenebrio', art.mealworm()); this.tex('f-mosca', art.fly()); this.tex('f-cucaracha', art.roach());
    for (let i = 0; i < 3; i++) this.tex('sem' + i, art.seed(i));
    this.tex('d-miel', art.drop('miel')); this.tex('d-agua_azucarada', art.drop('azucar')); this.tex('d-agua', art.drop('agua')); this.tex('f-gelatina', art.gelatin()); this.tex('f-agua', art.dish());
    for (let i = 0; i < 4; i++) this.tex('frag' + i, art.fragment(i)); for (let i = 0; i < 3; i++) this.tex('res' + i, art.debris(i));
    this.tex('i-arana', art2.spider()); this.tex('i-escarabajo', art2.beetle()); this.tex('i-ciempies', art2.centipede());
    for (let i = 0; i < 2; i++) this.tex('d-piedra' + i, art2.piedra(i));
    this.tex('d-rama', art2.rama()); this.tex('d-corcho', art2.corcho()); this.tex('d-musgo', art2.musgo()); this.tex('d-planta', art2.planta()); this.tex('d-monticulo', art2.monticulo());
    for (let i = 0; i < MAXLIVE; i++) { const c = cv(UW * KLIVE, UH * KLIVE); this.textures.addCanvas('live' + i, c); }
    this.bakeAnt(`muerta-${this.sp.id}`, 'obrera', 1, { gait: 0, moving: 0, curl: 1, shade: 0.72 });
  }
  private bakeAnt(key: string, kind: Kind, lod: number, over: Partial<{ gait: number; moving: number; curl: number; shade: number }> = {}) {
    if (this.baked.has(key) || this.textures.exists(key)) { this.baked.add(key); return; } this.baked.add(key);
    const k = KS[lod], c = cv(UW * k, UH * k);
    drawAnt(c.getContext('2d')!, this.sp, kind, { gait: 0, tAnt: 1, mand: 0.1, moving: 0, curl: 0, grip: false, seed: 7, shade: 1, ...over }, k);
    this.textures.addCanvas(key, c);
  }
  /** Un atlas por tipo y nivel de detalle: todas las hormigas comparten textura y se dibujan en un solo lote. */
  private frame(kind: Kind, lod: number, i: number, sp: Species = this.sp): [string, number] {
    const key = `ant-${sp.id}-${kind}-${lod}`;
    if (!this.baked.has(key)) {
      this.baked.add(key);
      const k = KS[lod], w = Math.ceil(UW * k), hh = Math.ceil(UH * k), c = cv(w * (NFR + 1), hh), ctx = c.getContext('2d')!;
      for (let f = 0; f <= NFR; f++) {
        ctx.save(); ctx.translate(f * w, 0); ctx.beginPath(); ctx.rect(0, 0, w, hh); ctx.clip();
        drawAnt(ctx, sp, kind, { gait: f / NFR, tAnt: 1, mand: 0.1, moving: f === NFR ? 0 : 1, curl: 0, grip: false, seed: 7, shade: 1 }, k);
        ctx.restore();
      }
      const t = this.textures.addCanvas(key, c)!;
      for (let f = 0; f <= NFR; f++) t.add(f, 0, f * w, 0, w, hh);
    }
    return [key, i];
  }

  // ---------- nido ----------
  private rebake(s: State, force: boolean) {
    const key = `${s.habitat}|${s.migration ? 1 : 0}|${HABITATS[s.habitat].id === 'tubo' ? Math.round(s.reservoir / 8) : 0}|` + s.chambers.map(c => c.id + Math.round(c.moisture * 10) + ':' + Math.round(c.hum / 6)).join();
    const now = performance.now();
    if (key === this.nidoKey || (!force && now - this.lastBake < 4000)) return;
    this.nidoKey = key; this.lastBake = now;
    wa.nest(s, this.nidoCv); this.nidoTex.refresh();
    this.labels.forEach(l => l.destroy());
    const t = (x: number, y: number, txt: string) => this.add.text(x, y, txt.toUpperCase(), { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '9px', color: '#a8efe0' }).setOrigin(0.5).setAlpha(0.8).setResolution(4).setDepth(35).setVisible(this.showLabels);
    this.labels = s.chambers.map(c => t(c.x, c.y - c.ry - 9, c.name + (isAnnex(c.id) ? ' (anexo)' : '')));
    this.labels.push(t(110, 40, 'Zona de forrajeo'));
  }
  private pool(key: string, n: number, make: (i: number) => Phaser.GameObjects.Image) {
    let arr = this.piles.get(key); if (!arr) { arr = []; this.piles.set(key, arr); }
    while (arr.length < n) arr.push(make(arr.length));
    while (arr.length > n) arr.pop()!.destroy();
    return arr;
  }
  private drawPiles(s: State) {
    const sp = SPECIES[s.species];
    const place = (key: string, chamber: string, n: number, tex: (i: number) => string, size: (i: number) => number, ox = 0.0, spread = 0.7) => {
      const c = s.chambers.find(c => c.id === chamber);
      const imgs = this.pool(key, c ? n : 0, i => this.add.image(0, 0, tex(i)).setDepth(4));
      if (!c) return;
      imgs.forEach((im, i) => {
        const a = h(i, 11) * 6.28, d = Math.sqrt(h(i, 12)) * spread, sz = size(i);
        im.setTexture(tex(i)).setPosition(c.x + ox * c.rx + Math.cos(a) * c.rx * d, c.y + c.ry * 0.3 + Math.sin(a) * c.ry * d * 0.55).setRotation(h(i, 13) * 6.28).setScale(sz / im.width);
        im.setDepth(4 + (im.y / H));
      });
    };
    place('seeds', 'gra', Math.min(320, Math.ceil(s.stores.seed / 3)), i => 'sem' + (i % 3), i => (i % 3 === 1 ? 11 : i % 3 === 0 ? 9 : 5) * (0.85 + h(i, 5) * 0.3), 0, 0.85);
    place('frag', 'alm', sp.granivore ? 0 : Math.min(80, Math.ceil(s.stores.protein / 4)), i => 'frag' + (i % 4), i => 7 * (0.7 + h(i, 6) * 0.6), 0, 0.8);
    place('waste', 'bas', Math.min(200, Math.ceil(s.stores.waste / 2)), i => 'res' + (i % 3), i => 5 * (0.6 + h(i, 7) * 0.9), 0, 0.85);
    // alimentos del exterior
    const seen = new Set<number>();
    for (const f of s.foods) {
      seen.add(f.id); const def = FOODS[f.type], ratio = Math.max(0.03, f.mg / f.initialMg);
      let arr = this.foodImgs.get(f.id);
      const want = def.cat === 'Semillas' ? Math.max(1, Math.ceil(36 * ratio)) : 1;
      if (!arr) { arr = []; this.foodImgs.set(f.id, arr); }
      while (arr.length < want) arr.push(this.add.image(f.x, f.y, 'huevo').setDepth(4));
      while (arr.length > want) arr.pop()!.destroy();
      arr.forEach((im, i) => {
        if (def.cat === 'Semillas') { const t = i % 3; im.setTexture('sem' + t).setPosition(f.x + (h(f.id + i, 1) - 0.5) * 38, f.y + (h(f.id + i, 2) - 0.5) * 26).setRotation(h(f.id + i, 3) * 6.28).setScale((t === 1 ? 11 : t === 0 ? 9 : 5) / 80 * 80 / im.width); }
        else {
          const tk = f.type === 'miel' || f.type === 'agua_azucarada' || f.type === 'agua' ? (f.type === 'agua' ? 'f-agua' : 'd-' + f.type) : 'f-' + f.type;
          const mm = { grillo: 14, tenebrio: 18, mosca: 7, cucaracha: 10, gelatina: 7, miel: 7, agua_azucarada: 7, agua: 22 }[f.type] ?? 8;
          const body = tk.startsWith('f-') && f.type !== 'agua' && f.type !== 'gelatina';
          im.setTexture(tk).setPosition(f.x, f.y).setRotation(body ? h(f.id, 4) * 6.28 : 0);
          im.setScale(mm * PX_PER_MM * (body ? Math.cbrt(ratio) : Math.sqrt(ratio)) / (f.type === 'grillo' ? 175 : f.type === 'tenebrio' ? 170 : f.type === 'mosca' ? 100 : f.type === 'cucaracha' ? 150 : im.width * 0.7));
        }
        im.setDepth(4 + f.y / H);
      });
    }
    for (const [id, arr] of this.foodImgs) if (!seen.has(id)) { arr.forEach(i => i.destroy()); this.foodImgs.delete(id); }
    const cs = new Set<number>();
    for (const c of s.corpses) {
      cs.add(c.id); let im = this.corpses.get(c.id);
      if (!im) { im = this.add.image(c.x, c.y, `muerta-${this.sp.id}`).setOrigin(UOX / UW, UOY / UH).setDepth(4.5); this.corpses.set(c.id, im); }
      im.setPosition(c.x, c.y).setRotation(h(c.id, 3) * 6.28).setScale(((sp.workerMm[0] + sp.workerMm[1]) / 2 * PX_PER_MM) / BODY_U / KS[1]);
    }
    for (const [id, im] of this.corpses) if (!cs.has(id)) { im.destroy(); this.corpses.delete(id); }
    this.trails.clear();
    if (this.showTrails) s.pheromone.forEach((v, k) => { if (v > 0.03) this.trails.fillStyle(0x8e4fd0, Math.min(0.4, v * 0.14)).fillCircle((k % GW + 0.5) * CELL, (Math.floor(k / GW) + 0.5) * CELL, CELL * 0.55); });
  }

  sync(s: State, daylight: number, alarm: Record<string, number> = {}) {
    const gameKey = s.uid + ':' + s.seed + s.species;
    if (gameKey !== this.game_) {
      this.ants.forEach(a => { a.s.destroy(); a.carry?.destroy(); }); this.ants.clear();
      this.broods.forEach(b => b.destroy()); this.broods.clear(); this.corpses.forEach(b => b.destroy()); this.corpses.clear();
      this.piles.forEach(a => a.forEach(i => i.destroy())); this.piles.clear(); this.foodImgs.forEach(a => a.forEach(i => i.destroy())); this.foodImgs.clear();
      this.decorImgs.forEach(i => i.destroy()); this.decorImgs.clear(); this.intrImgs.forEach(o => o.s.destroy()); this.intrImgs.clear(); this.habKey = ''; this.held = null;
      this.game_ = gameKey; this.nidoKey = ''; this.selected = null; this.makeArt(SPECIES[s.species]);
    }
    this.state = s; this.daylight = daylight; this.alarm = alarm;
    if (this.habKey !== s.habitat) { this.habKey = s.habitat; const nc = wa.soil(HABITATS[s.habitat].theme), g = this.soilCv.getContext('2d')!; g.clearRect(0, 0, this.soilCv.width, this.soilCv.height); g.drawImage(nc, 0, 0); this.soilTex.refresh(); this.nidoKey = ''; }
    this.syncDecor(s); this.syncIntruders(s); this.drawBridge(s);
    this.rebake(s, this.slow < 2);
    if (!this.fitted) { this.fitted = true; this.fit(); }
    if (++this.slow % 3 === 0 || this.slow < 3) this.drawPiles(s);
    this.night.setFillStyle(0x0b1530, (1 - daylight) * 0.5).setVisible(this.fx && daylight < 0.97);
    this.lampImg.setAlpha(0.18 + daylight * 0.5).setVisible(this.fx); this.vig.setVisible(this.fx);
    this.labels.forEach(l => l.setVisible(this.showLabels));

    const sp = SPECIES[s.species], seen = new Set<number>();
    const place = (w: Worker | Queen, kind: Kind, mm: number) => {
      seen.add(w.id);
      let a = this.ants.get(w.id);
      if (!a) {
        const im = this.add.image(0, 0, 'huevo').setOrigin(UOX / UW, UOY / UH).setDepth(6);
        a = { s: im, tx: w.x, ty: w.y, a: w.heading, gait: h(w.id, 1), mv: 0, d: { mm, kind, carry: null, task: '', health: 1 }, tex: '', slot: -1, lenW: mm * PX_PER_MM };
        im.setPosition(w.x, w.y).setRotation(w.heading); this.ants.set(w.id, a);
      }
      const ox = (h(w.id, 5) - 0.5) * 4, oy = (h(w.id, 6) - 0.5) * 7; // cada individuo ocupa su propio carril
      a.tx = w.x + ox; a.ty = w.y + oy; a.a = w.heading; a.d = { mm, kind, carry: 'carry' in w ? w.carry : null, task: 'task' in w ? w.task : 'reina', health: w.health, atk: 'atk' in w ? w.atk : undefined, hit: w.hit }; a.lenW = mm * PX_PER_MM;
      if (Math.hypot(a.s.x - a.tx, a.s.y - a.ty) > 120) a.s.setPosition(a.tx, a.ty);
      const carry = a.d.carry;
      if (carry && !a.carry) a.carry = this.add.image(0, 0, 'huevo').setDepth(7);
      if (a.carry) {
        a.carry.setVisible(!!carry);
        if (carry) {
          const key = carry.kind === 'seed' ? 'sem' + (w.id % 3) : carry.kind === 'protein' ? 'frag' + (w.id % 4) : carry.food === 'miel' ? 'd-miel' : carry.food === 'agua' ? 'd-agua' : 'd-agua_azucarada';
          a.carry.setTexture(key); const size = (carry.kind === 'seed' ? 7 : carry.kind === 'protein' ? 6 : 3.4) * Math.max(0.7, Math.min(1.5, carry.mg / 6)) * PX_PER_MM / 3;
          a.carry.setScale(size / a.carry.width * (carry.kind === 'seed' ? 1 : 1.2));
        }
      }
    };
    for (const w of s.workers) place(w, w.caste === 'mayor' ? 'mayor' : w.caste === 'gine' ? 'alado' : w.caste === 'macho' ? 'macho' : 'obrera', w.mm);
    for (const q of s.queens) place(q, 'reina', q.mm);
    for (const [id, a] of this.ants) if (!seen.has(id)) { a.s.destroy(); a.carry?.destroy(); this.ants.delete(id); this.slotOf.delete(id); }

    // prole: tamaño real por fase, agrupada por fase dentro de cada cámara
    const bseen = new Set<number>();
    for (const b of s.brood) {
      bseen.add(b.id);
      const c = s.chambers.find(c => c.id === b.chamber)!;
      const group = b.stage === 'egg' ? -0.5 : b.stage === 'larva' ? 0 : 0.5;
      const a = h(b.id, 1) * 6.28, d = Math.sqrt(h(b.id, 2));
      const x = c.x + group * c.rx * 0.8 + Math.cos(a) * d * c.rx * 0.2, y = c.y + c.ry * 0.3 + Math.sin(a) * d * c.ry * 0.3;
      let key: string, mm: number;
      if (b.stage === 'egg') { key = 'huevo'; mm = 1.7; }
      else if (b.stage === 'larva') { key = 'larva' + (b.id % 3); mm = sp.workerMm[1] * (0.22 + 0.6 * Math.min(1, b.progress)) + 1; }
      else { key = sp.cocoon ? 'capullo' + (b.id % 2) : 'pupa' + Math.min(2, Math.floor(b.progress * 3)); mm = sp.workerMm[1] * (sp.cocoon ? 0.95 : 0.8) + 1; }
      let img = this.broods.get(b.id);
      if (!img) { img = this.add.image(x, y, key).setDepth(5).setRotation((h(b.id, 3) - 0.5) * 3); this.broods.set(b.id, img); }
      img.setTexture(key).setData({ x, y, mm, carrier: b.carriedBy ?? 0 });
      img.setScale(mm * PX_PER_MM / (key === 'huevo' ? 62 : key.startsWith('larva') ? 108 : 122));
      img.setDepth(5 + y / H);
    }
    for (const [id, img] of this.broods) if (!bseen.has(id)) { img.destroy(); this.broods.delete(id); }
  }

  private syncDecor(s: State) {
    const seen = new Set<number>();
    const spec: Record<DecorType, [string, number, number]> = { piedra: ['d-piedra', 2.1, 3.4], rama: ['d-rama', 2.6, 3.3], corcho: ['d-corcho', 2.3, 3.6], musgo: ['d-musgo', 2.5, 3.2], planta: ['d-planta', 2.9, 3.7], monticulo: ['d-monticulo', 2.6, 3.1] };
    for (const d of s.decor) {
      seen.add(d.id); const [key, k, depth] = spec[d.type];
      let im = this.decorImgs.get(d.id);
      if (!im) { im = this.add.image(d.x, d.y, key + (d.type === 'piedra' ? d.id % 2 : '')).setDepth(depth); this.decorImgs.set(d.id, im); }
      im.setPosition(d.x, d.y).setRotation(d.type === 'musgo' || d.type === 'planta' ? 0 : d.rot).setScale(d.r * k / (d.type === 'rama' ? 200 : d.type === 'corcho' ? 150 : 110));
    }
    for (const [id, im] of this.decorImgs) if (!seen.has(id)) { im.destroy(); this.decorImgs.delete(id); }
  }
  private syncIntruders(s: State) {
    const seen = new Set<number>();
    const key: Record<string, string> = { grillo: 'f-grillo', tenebrio: 'f-tenebrio', mosca: 'f-mosca', cucaracha: 'f-cucaracha', escarabajo: 'i-escarabajo', arana: 'i-arana', ciempies: 'i-ciempies' };
    const ref: Record<string, number> = { grillo: 175, tenebrio: 170, mosca: 100, cucaracha: 150, escarabajo: 175, arana: 150, ciempies: 290 };
    for (const it of s.intruders) {
      seen.add(it.id);
      let o = this.intrImgs.get(it.id);
      if (!o) {
        const rival = it.type === 'rival';
        const im = this.add.image(it.x, it.y, rival ? 'huevo' : key[it.type]).setDepth(6.2).setRotation(it.heading);
        if (rival) im.setOrigin(UOX / UW, UOY / UH);
        o = { s: im, v: it, g: 0 }; this.intrImgs.set(it.id, o);
      }
      o.v = it;
      if (it.type !== 'rival') o.s.setScale(it.mm * PX_PER_MM / ref[it.type] * (it.type === 'ciempies' ? 1.15 : 1));
      if (Math.hypot(o.s.x - it.x, o.s.y - it.y) > 150) o.s.setPosition(it.x, it.y);
    }
    for (const [id, o] of this.intrImgs) if (!seen.has(id)) { o.s.destroy(); this.intrImgs.delete(id); }
  }
  private drawBridge(s: State) {
    const g = this.bridge; g.clear(); if (!s.link) return;
    const e = s.link.side === 'e', x0 = e ? ARENA.x1 + 6 : ARENA.x0 - 62, y = (ARENA.y0 + ARENA.y1) / 2;
    g.fillStyle(0x0a1418, 0.55).fillRoundedRect(x0, y - 17, 56, 34, 10);
    g.fillStyle(0xcfe8ee, 0.22).fillRoundedRect(x0, y - 15, 56, 30, 10);
    g.lineStyle(2, 0xdff2f4, 0.7).strokeRoundedRect(x0, y - 15, 56, 30, 10);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(x0 + 4, y - 12, 48, 4, 2);
  }

  update(time: number, delta: number) {
    const s = this.state; if (!s) return;
    const z = this.cameras.main.zoom, k = 1 - Math.exp(-delta / 90), cam = this.cameras.main;
    // la viñeta no sigue el scroll pero sí el zoom de la cámara: se compensa para que cubra siempre la pantalla
    this.vig.setOrigin(0.5).setPosition(this.scale.width / 2, this.scale.height / 2).setDisplaySize(this.scale.width / z, this.scale.height / z);
    const cx = cam.scrollX + cam.width / 2 / z, cy = cam.scrollY + cam.height / 2 / z;
    this.detail.setAlpha(Phaser.Math.Clamp((z - 1.6) / 4, 0, 0.55));
    const want: [number, number][] = [];
    for (const [id, a] of this.ants) {
      const dx = a.tx - a.s.x, dy = a.ty - a.s.y, d = Math.hypot(dx, dy);
      a.s.x += dx * k; a.s.y += dy * k; a.s.rotation += Phaser.Math.Angle.Wrap(a.a - a.s.rotation) * k;
      const moving = d > 0.3 && !s.paused;
      a.mv += ((moving ? 1 : 0) - a.mv) * Math.min(1, delta / 110);
      if (moving) a.gait = (a.gait + Math.min(d, 8) / (a.lenW * 0.9)) % 1;
      const onScreenPx = a.lenW * z;
      const onView = Math.abs(a.s.x - cx) < cam.width / z / 2 + 30 && Math.abs(a.s.y - cy) < cam.height / z / 2 + 30;
      if (onScreenPx > 85 && onView) want.push([Math.hypot(a.s.x - cx, a.s.y - cy), id]);
      if (a.carry?.visible) a.carry.setPosition(a.s.x + Math.cos(a.s.rotation) * a.lenW * 0.54, a.s.y + Math.sin(a.s.rotation) * a.lenW * 0.54).setRotation(a.s.rotation);
    }
    // ranuras de dibujo en vivo (antenas, mandíbulas y patas articuladas) para las más cercanas
    want.sort((p, q) => p[0] - q[0]);
    const chosen = new Set(want.slice(0, MAXLIVE).map(w => w[1]));
    for (const [id, sl] of [...this.slotOf]) if (!chosen.has(id)) { this.slotOf.delete(id); void sl; }
    const used = new Set(this.slotOf.values());
    for (const id of chosen) if (!this.slotOf.has(id)) { for (let i = 0; i < MAXLIVE; i++) if (!used.has(i)) { used.add(i); this.slotOf.set(id, i); break; } }
    for (const [id, a] of this.ants) {
      const slot = this.slotOf.get(id), lenPx = a.lenW * z;
      let key: string, fr: string | number = '__BASE', scale: number;
      if (slot !== undefined) {
        const t = this.textures.get('live' + slot) as Phaser.Textures.CanvasTexture, ctx = t.getContext();
        ctx.clearRect(0, 0, t.width, t.height);
        const w = s.workers.find(w => w.id === id), grip = !!a.d.carry;
        const task = a.d.task, busy = task === 'cuidado_prole' || task === 'atender_reina' || task === 'limpieza';
        drawAnt(ctx, this.sp, a.d.kind, { gait: a.gait, tAnt: time / 1000, mand: (a.d.atk ?? -1e12) > s.t - 2500 ? 0.95 : grip ? 0.1 : busy ? 0.35 + 0.3 * Math.sin(time / 260 + id) : 0.12, moving: a.mv, curl: 0, grip, seed: id, shade: 0.92 + h(id, 9) * 0.16 }, KLIVE);
        t.refresh(); void w; key = 'live' + slot; scale = a.lenW / BODY_U / KLIVE;
      } else {
        const lod = lenPx < 42 ? 0 : 1, kind = a.d.kind;
        const i = a.mv > 0.15 ? Math.floor(a.gait * NFR) % NFR : NFR;
        [key, fr] = this.frame(kind, lod, i); scale = a.lenW / BODY_U / KS[lod];
      }
      const tk = key + ':' + fr; if (a.tex !== tk) { a.s.setTexture(key, fr); a.tex = tk; }
      a.s.setScale(scale);
      const hurt = (a.d.hit ?? -1e12) > s.t - 900;
      if (hurt !== a.hurt) { a.hurt = hurt; if (hurt) a.s.setTint(0xff8a80); else a.s.clearTint(); }
    }
    // la prole respira: movimiento mínimo de las larvas
    for (const [id, img] of this.broods) {
      const cid = img.getData('carrier') as number, car = cid ? this.ants.get(cid) : undefined;
      if (car) { img.setPosition(car.s.x + Math.cos(car.s.rotation) * car.lenW * 0.5, car.s.y + Math.sin(car.s.rotation) * car.lenW * 0.5).setDepth(7.5); continue; }
      img.x += ((img.getData('x') ?? img.x) - img.x) * k * 0.15; img.y += ((img.getData('y') ?? img.y) - img.y) * k * 0.15;
      if (img.texture.key.startsWith('larva') && !s.paused) img.setRotation(img.rotation + Math.sin(time / 900 + id) * 0.0007 * delta);
    }
    this.fxg.clear();
    // intrusos: animados desde su estado (posición, rumbo, vida, golpe recibido)
    for (const [id, o] of this.intrImgs) {
      const it = o.v, dx = it.x - o.s.x, dy = it.y - o.s.y, d = Math.hypot(dx, dy), moving = d > 0.25 && !s.paused;
      o.s.x += dx * k; o.s.y += dy * k; o.s.rotation += Phaser.Math.Angle.Wrap(it.heading - o.s.rotation) * k;
      const px = it.mm * PX_PER_MM;
      if (it.type === 'rival' && it.species) {
        if (moving) o.g = (o.g + Math.min(d, 8) / (px * 0.9)) % 1;
        const lod = px * z < 42 ? 0 : 1, [key, fr] = this.frame('obrera', lod, moving ? Math.floor(o.g * NFR) % NFR : NFR, SPECIES[it.species]);
        o.s.setTexture(key, fr).setScale(px / BODY_U / KS[lod]);
      } else if (moving) o.s.rotation += Math.sin(time / (it.state === 'huye' ? 55 : 95) + id) * 0.05;
      if (it.hit > 0) o.s.setTint(0xff7a70); else o.s.clearTint();
      if (it.hp < it.maxHp) {
        const w = Math.max(18, px * 1.1), x0 = o.s.x - w / 2, y0 = o.s.y - px * 0.8 - 6;
        this.fxg.fillStyle(0x000000, 0.55).fillRect(x0 - 1, y0 - 1, w + 2, 5).fillStyle(it.hp / it.maxHp > 0.5 ? 0x7be08a : it.hp / it.maxHp > 0.25 ? 0xe8c25a : 0xe0645a, 0.95).fillRect(x0, y0, w * Math.max(0, it.hp / it.maxHp), 3);
      }
    }
    // ácido fórmico proyectado por las hormigas que están atacando (solo especies con ácido)
    const acid = WEAPONS[this.sp.id].acid;
    if (acid > 0.25 && z > 0.7) {
      let n = 0;
      for (const [id, a] of this.ants) {
        if ((a.d.atk ?? -1e12) <= s.t - 2500 || ++n > 90) continue;
        const ph = (time / 320 + id * 0.37) % 1, L = a.lenW;
        for (let j = 0; j < 3; j++) {
          const q = (ph + j / 3) % 1, r = L * (0.7 + q * (acid > 0.5 ? 1.5 : 0.8)), off = (j - 1) * 0.16;
          this.fxg.fillStyle(0xe8ffb0, 0.75 * (1 - q)).fillCircle(a.s.x + Math.cos(a.s.rotation + off) * r, a.s.y + Math.sin(a.s.rotation + off) * r, Math.max(0.8, L * 0.045));
        }
      }
    }
    // alarma: cámaras con amenaza presente
    for (const c of s.chambers) {
      const lv = this.alarm[c.id] ?? 0; if (lv < 0.1) continue;
      this.fxg.lineStyle(2 / Math.sqrt(z), 0xff5a4d, Math.min(0.75, 0.2 + lv * 0.35) * (0.65 + 0.35 * Math.sin(time / 260))).strokeEllipse(c.x, c.y, c.rx * 2 + 6, c.ry * 2 + 6);
    }
    if ((this.alarm.arena ?? 0) >= 0.1) this.fxg.lineStyle(2 / Math.sqrt(z), 0xff5a4d, 0.35 * (0.65 + 0.35 * Math.sin(time / 260))).strokeRect(ARENA.x0 - 6, ARENA.y0 - 6, ARENA.x1 - ARENA.x0 + 12, ARENA.y1 - ARENA.y0 + 12);
    // pinzas: objeto sujeto y objetivo bajo el puntero
    this.cursor.clear();
    const pt = this.input.activePointer, lw = 1.6 / Math.sqrt(z);
    if (this.held) {
      const h2 = this.held, o = h2.kind === 'ant' ? this.ants.get(h2.id)?.s : h2.kind === 'brood' ? this.broods.get(h2.id) : h2.kind === 'intruder' ? this.intrImgs.get(h2.id)?.s : this.foodImgs.get(h2.id)?.[0];
      if (o) { this.cursor.lineStyle(lw, 0xffd166, 0.95).strokeCircle(o.x, o.y, Math.max(9, o.displayWidth * 0.5)).lineBetween(o.x, o.y, pt.worldX, pt.worldY).strokeCircle(pt.worldX, pt.worldY, 5 / Math.sqrt(z)); }
      else this.held = null;
    } else if (this.tool === 'pinzas') { const t = this.nearest(pt.worldX, pt.worldY, 16); if (t && t.kind !== 'decor') this.cursor.lineStyle(lw, 0x58e0c8, 0.9).strokeCircle(pt.worldX, pt.worldY, 9 / Math.sqrt(z)); }
    if (this.placing) this.cursor.lineStyle(lw, 0x58e0c8, 0.9).strokeCircle(pt.worldX, pt.worldY, 16);
    this.ring.clear();
    const sel = this.selected === null ? null : this.ants.get(this.selected)?.s ?? this.broods.get(this.selected);
    if (sel) {
      const r = Math.max(7, sel.displayWidth * 0.55), lw = 1.4 / Math.sqrt(z);
      this.ring.lineStyle(lw, 0x58e0c8, 0.95).strokeCircle(sel.x, sel.y, r);
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; this.ring.lineBetween(sel.x + Math.cos(a) * r, sel.y + Math.sin(a) * r, sel.x + Math.cos(a) * (r + 5 / Math.sqrt(z)), sel.y + Math.sin(a) * (r + 5 / Math.sqrt(z))); }
      if (this.follow) this.cameras.main.centerOn(sel.x, sel.y);
    }
  }
}
void ARENA;
