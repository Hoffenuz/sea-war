// Relyef va suv. Har taxtada ikkita sirt bor (qum va suv), ikkalasi bitta to'rdan yasaladi.
// Suv qayerga yetgani 10×10 nuqtali kichik teksturada turadi: videokarta undan uzluksiz oqimni o'zi chizadi.
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertNodeMaterial,
  MeshStandardNodeMaterial, RGBAFormat, Vector2, Vector3,
} from 'three/webgpu';
import {
  abs, attribute, float, fract, max, mix, normalGeometry, normalize, positionGeometry, positionViewDirection, positionWorld, pow, sin, smoothstep,
  step, texture, transformNormalToView, uniform, varying, vec2, vec3,
} from 'three/tsl';
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { SeaMap } from '../core/map.ts';
import { type F, type V2, type V3, type V4, fall, finish, gridLines, ink, kino, lin, noiseAt, paper, relief, unit, time, waveNode } from './shared.ts';
import { SEA, SIDES, STEP, type Side, boardX, clamp, levelOf, smooth } from './layout.ts';

const MAX = 10; // eng katta taxta
const SPAN = 4; // bitta voqeadagi eng uzoq kechikish, soniya: teksturaga 0–255 bo'lib yoziladi
const FILL = 0.3; // bitta katak to'lish vaqti
const CARVE = 0.17; // suv ochilgan joyda qum shuncha o'yiladi
const DEPTH = 0.055; // suv sathi qum yuzasidan shuncha past
const BASE = -0.3; // taxta yonlari shu yergacha tushadi, pasti ramka ichida

/** Taxta kataklarining ekrandagi holati: qayer ochiq, suv unga qachon yetadi, qaysi katak yoritilgan */
export class CellField {
  readonly texture = new DataTexture(new Uint8Array(MAX * MAX * 4), MAX, MAX, RGBAFormat);
  readonly clock = uniform(99);
  /** Yoritilgan kataklarning rangi, ekran rangida */
  readonly tint = uniform(new Vector3(1, 1, 1));
  private map!: SeaMap;
  private before = new Float32Array(0);
  private after = new Float32Array(0);
  private arrive = new Float32Array(0);
  private light = new Float32Array(0);
  private ends = 0;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
  }

  reset(map: SeaMap, open: ArrayLike<number>): void {
    this.map = map;
    this.before = Float32Array.from(open);
    this.after = Float32Array.from(open);
    this.arrive = new Float32Array(map.size);
    this.light = new Float32Array(map.size);
    this.ends = 0;
    this.clock.value = 99;
    this.upload();
  }

  /** Yangi holatga oqib o'tadi. `arrive` — har katakka suv yetib keladigan vaqt; qaytadi: hammasi tugaydigan vaqt */
  flow(open: ArrayLike<number>, arrive: Float32Array<ArrayBuffer>): number {
    this.before = Float32Array.from(open, (_, i) => this.wet(i));
    this.after = Float32Array.from(open);
    this.arrive = arrive;
    this.clock.value = 0;
    this.ends = Math.max(0, ...arrive) + FILL;
    this.upload();
    return this.ends;
  }

  tick(dt: number): void {
    if (!this.ends) return;
    this.clock.value += dt;
    if (this.clock.value < this.ends) return;
    this.ends = 0;
    this.before = this.after;
    this.upload();
  }

  get busy(): boolean { return this.ends > 0; }

  /** Katak hozir necha foiz ochilgan (0–1) */
  wet(cell: number): number {
    return Math.max(this.before[cell], this.after[cell] * smooth((this.clock.value - this.arrive[cell]) / FILL));
  }

  highlight(cells: ReadonlyMap<number, number>, hex = '#ffffff'): void {
    const c = new Color(hex).convertLinearToSRGB();
    this.tint.value.set(c.r, c.g, c.b);
    this.light = new Float32Array(this.map.size);
    for (const [cell, strength] of cells) this.light[cell] = strength;
    this.upload();
  }

  private upload(): void {
    const { width, height, around } = this.map, data = this.texture.image.data as Uint8Array;
    for (let r = 0; r < MAX; r++) for (let c = 0; c < MAX; c++) {
      const i = Math.min(r, height - 1) * width + Math.min(c, width - 1), at = (r * MAX + c) * 4;
      // Yopiq katak o'z qo'shnisining vaqtini oladi: shunda suv cheti notekis kechikmaydi
      let t = this.arrive[i];
      if (!this.after[i]) for (const j of around[i]) if (this.after[j] > this.before[j]) t = Math.max(t, this.arrive[j]);
      data[at] = this.before[i] * 255;
      data[at + 1] = this.after[i] * 255;
      data[at + 2] = clamp(t / SPAN) * 255;
      data[at + 3] = this.light[i] * 255;
    }
    this.texture.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- to'r

const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); return Math.sign(x) * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
const LINES = [0, 0.05, 0.12, 0.22, 0.5, 0.78, 0.88, 0.95]; // pog'ona katak chegarasida: to'r shu yerda zich
const axis = (cells: number) => Array.from({ length: cells * LINES.length + 1 }, (_, i) => Math.floor(i / LINES.length) + LINES[i % LINES.length]);

/** Berilgan nuqtalarda `least` va undan baland sathlarning yoyilgan (Gauss) niqobi, 0–1 */
function coverage(map: SeaMap, least: number, us: readonly number[], vs: readonly number[], sigma: number): Float32Array {
  const { width, height } = map, k = 1 / (sigma * Math.SQRT2);
  // Har nuqtaga har katakning ulushi; chetdagi katak tashqariga cheksiz davom etadi
  const shares = (points: readonly number[], n: number) => points.map((x) => Array.from({ length: n }, (_, c) => ((c === n - 1 ? 1 : erf((c + 1 - x) * k)) - (c === 0 ? -1 : erf((c - x) * k))) / 2));
  const su = shares(us, width), sv = shares(vs, height), rows = Array.from({ length: height }, (_, r) => su.map((w) => w.reduce((sum, a, c) => sum + (levelOf(map, r * width + c) >= least ? a : 0), 0)));
  const out = new Float32Array(us.length * vs.length);
  sv.forEach((w, y) => w.forEach((a, r) => { if (a > 1e-4) for (let x = 0; x < us.length; x++) out[y * us.length + x] += a * rows[r][x]; }));
  return out;
}

/** Pog'ona: chegarasi ±0,08 katakda tekis o'tadi, burchaklari yumaloq */
const stairs = (map: SeaMap, us: readonly number[], vs: readonly number[]) => [1, 2].map((least) => coverage(map, least, us, vs, 0.13).map((x) => smooth((x - 0.275) / 0.45)));

/** Relyef shakli har piksel uchun: r, g — ikki pog'ona, b, a — og'ish. To'r siyrak bo'lsa ham burchaklar silliq chiqadi */
function shapeTexture(map: SeaMap): DataTexture {
  const n = 48, w = map.width * n, h = map.height * n, line = (size: number) => Array.from({ length: size }, (_, i) => (i + 0.5) / n);
  const [a, b] = stairs(map, line(w), line(h)), data = new Uint8Array(w * h * 4), high = (x: number, y: number) => { const i = clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1); return STEP * (a[i] + b[i]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, sx = ((high(x + 1, y) - high(x - 1, y)) * n) / 2, sz = ((high(x, y + 1) - high(x, y - 1)) * n) / 2, k = 127.5 / Math.hypot(sx, 1, sz);
    data[i * 4] = a[i] * 255; data[i * 4 + 1] = b[i] * 255; data[i * 4 + 2] = 127.5 - sx * k; data[i * 4 + 3] = 127.5 - sz * k;
  }
  const map2 = new DataTexture(data, w, h, RGBAFormat);
  map2.magFilter = LinearFilter;
  map2.minFilter = LinearMipmapLinearFilter;
  map2.generateMipmaps = true;
  map2.needsUpdate = true;
  return map2;
}

/** Qum va suv uchun umumiy to'r. Uchlar katak birligida: x 0…eni, z 0…bo'yi; balandlikni shader beradi */
export function boardGeometry(map: SeaMap): BufferGeometry {
  const us = axis(map.width), vs = axis(map.height), cols = us.length, rows = vs.length;
  const [first, second] = stairs(map, us, vs), wide = [1, 2].map((least) => coverage(map, least, us, vs, 0.3));
  const position: number[] = [], normal: number[] = [], field: number[] = [], soft: number[] = [], index: number[] = [];
  const add = (c: number, r: number, n: readonly number[], skirt: number) => {
    const i = r * cols + c;
    position.push(us[c], 0, vs[r]); normal.push(...n); field.push(STEP * (first[i] + second[i]), first[i], second[i], skirt); soft.push(wide[0][i], wide[1][i]);
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    add(c, r, [0, 1, 0], 0);
    if (r === rows - 1 || c === cols - 1) continue;
    // Diagonal balandligi yaqin ikki uchni ulaydi: pog'ona burchagi arra tishidek chiqmaydi
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1, high = (i: number) => first[i] + second[i];
    if (Math.abs(high(a) - high(e)) < Math.abs(high(b) - high(d))) index.push(a, d, e, a, e, b);
    else index.push(a, d, b, b, d, e);
  }
  const wall = (count: number, at: (k: number) => readonly [number, number], n: readonly number[]) => {
    const start = position.length / 3;
    for (let k = 0; k < count; k++) for (const skirt of [0, 1]) add(...at(k), n, skirt);
    for (let k = 0; k < count - 1; k++) { const a = start + k * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  };
  wall(cols, (k) => [k, rows - 1], [0, 0, 1]);
  wall(cols, (k) => [cols - 1 - k, 0], [0, 0, -1]);
  wall(rows, (k) => [cols - 1, rows - 1 - k], [1, 0, 0]);
  wall(rows, (k) => [0, k], [-1, 0, 0]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('field', new BufferAttribute(new Float32Array(field), 4));
  geometry.setAttribute('soft', new BufferAttribute(new Float32Array(soft), 2));
  geometry.setIndex(index);
  return geometry;
}

// ---------------------------------------------------------------- materiallar

/** Hamma taxta materiali bitta shakl teksturasini o'qiydi; xarita almashsa, faqat uning ichi almashadi */
class Shape {
  readonly node = texture(new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat));
  readonly size = uniform(new Vector2(MAX, MAX));

  set(map: SeaMap): void {
    this.node.value.dispose();
    this.node.value = shapeTexture(map);
    this.size.value.set(map.width, map.height);
  }
}

/** Ikki sirtga ham kerak qiymatlar */
function surface(cells: CellField, form: Shape) {
  const at = positionGeometry.xz, field = attribute('field', 'vec4'), cell = varying(at), soft = varying(attribute('soft', 'vec2'));
  const shape = form.node.sample(cell.div(form.size)).toVar(), tilt = shape.ba.mul(2).sub(1), side = varying(normalGeometry), skirt = step(side.y, float(0.01));
  // Kataklar orasidagi o'tish tor bo'lsin: chiziqli o'qish nuqtasi katak chegarasiga siqiladi
  const read = (p: V2, width: number): V4 => {
    const f = fract(p.sub(0.5)), s = width < 0.5 ? smoothstep(0.5 - width, 0.5 + width, f) : f;
    return texture(cells.texture, p.sub(f).add(s).div(MAX)).level(float(0));
  };
  const open = (s: V4): F => { const t = s.b.mul(SPAN); return max(s.r, s.g.mul(smoothstep(t, t.add(FILL), cells.clock))); };
  const sharp = read(cell, 0.16);
  return {
    field, cell, soft, skirt,
    /** Ikki pog'ona, 0–1 */
    stairs: shape.rg,
    height: shape.r.add(shape.g).mul(STEP),
    openV: open(read(at, 0.16)),
    open: open(sharp).toVar(),
    openWide: open(read(cell, 0.5)),
    tint: cells.tint,
    light: sharp.a.mul(sin(time.mul(5)).mul(0.12).add(0.88)),
    normal: mix(vec3(tilt.x, unit(tilt.dot(tilt).oneMinus()).sqrt(), tilt.y), side, skirt).toVar(),
  };
}

const levels = (l: V2, deep: V3, middle: V3, shallow: V3): V3 => mix(mix(deep, middle, l.x), shallow, l.y);

/** Qog'oz ko'rinishidagi katak: akvarel suv, siyoh kontur va to'r. Qum ham, suv ham aynan shuni chizadi */
function paperCell(s: ReturnType<typeof surface>, water: F): V3 {
  const l = s.stairs, grain = noiseAt(positionWorld.xz.mul(0.09)), wash = noiseAt(positionWorld.xz.mul(0.23));
  const land = levels(l, ink('#d8be8a'), ink('#e9d6a8'), ink('#f6ead0'));
  const sea = levels(l, ink('#5f9fb9'), ink('#8fc3c9'), ink('#bfe0d6')).mul(wash.r.mul(0.16).add(0.92));
  const shore = fall(0, 0.42, abs(water.sub(0.5))), step1 = l.x.mul(l.x.oneMinus()), step2 = l.y.mul(l.y.oneMinus());
  let color = mix(land.mul(grain.r.mul(0.08).add(0.95)), sea, smoothstep(0.42, 0.58, water));
  color = mix(color, ink('#8a6a42'), step1.add(step2).mul(2.2).clamp(0, 0.62).mul(water.oneMinus()));
  color = mix(color, ink('#2f6f8c'), max(shore.mul(0.55), step1.add(step2).mul(water).mul(1.6)));
  return mix(color, ink('#5d4a33'), gridLines(s.cell, 0.02).mul(0.6));
}

/** Yoritilgan katak: ichi bo'yaladi, chetida ingichka hoshiya qoladi */
const lit = (s: ReturnType<typeof surface>) => (color: V3): V3 => {
  const d = abs(fract(s.cell).sub(0.5)), inside = fall(0.42, 0.45, max(d.x, d.y));
  return mix(color, s.tint, s.light.mul(inside.mul(0.75).add(0.1)).mul(s.skirt.oneMinus()));
};
const reliefNormal = (n: V3): V3 => normalize(vec3(n.x.mul(relief), n.y.add(0.002), n.z.mul(relief)));
const strata = (y: F): V3 => mix(lin('#8a552d'), lin('#c98c4f'), sin(y.mul(26).add(sin(y.mul(9)).mul(0.7))).mul(0.5).add(0.5));

/** Qum pog'onalari. Raqib taxtasida suv ochilgan joy o'yiladi, o'z taxtamda faqat qurigan quduq tubida ko'rinadi */
function sandMaterial(cells: CellField, form: Shape, side: Side): MeshLambertNodeMaterial {
  const s = surface(cells, form), foe = side === 'foe', material = new MeshLambertNodeMaterial();
  const dug = foe ? s.field.x.sub(smoothstep(0.3, 0.72, s.openV).mul(CARVE)) : s.field.x;
  material.positionNode = vec3(positionGeometry.x, mix(dug, float(BASE), s.field.w).mul(relief), positionGeometry.z);
  material.normalNode = transformNormalToView(reliefNormal(s.normal));
  const broad = noiseAt(positionWorld.xz.mul(0.13)), fine = noiseAt(positionWorld.xz.mul(0.55));
  const steep = fall(0.55, 0.88, s.normal.y);
  let color = levels(s.stairs, lin('#b98552'), lin('#dba768'), lin('#f0cf93'));
  color = color.mul(broad.r.mul(0.24).add(0.88)).mul(fine.g.mul(0.16).add(0.92));
  color = mix(color, strata(mix(s.height, positionWorld.y, s.skirt)), steep);
  // Nam qum: raqib taxtasida suv atrofida, o'z quduqlarimda suv devori ostida
  const damp = foe ? smoothstep(0.08, 0.5, s.openWide).mul(0.6) : fall(0.62, 1, s.openWide).mul(0.5);
  color = mix(color, color.mul(vec3(0.42, 0.4, 0.42)), damp);
  material.colorNode = mix(color, lin('#7d4e29'), gridLines(s.cell, 0.022).mul(steep.oneMinus()).mul(0.75).mul(kino.oneMinus()));
  material.outputNode = finish(paperCell(s, foe ? s.open : s.open.oneMinus()), lit(s));
  return material;
}

const FOAM = '#eef9fb';
// Suvning yon devori pastga qarab bir oz tashqariga chiqadi: qum devori bilan bir joyda miltillamaydi
const outward = vec3(normalGeometry.x, 0, normalGeometry.z).mul(attribute('field', 'vec4').w).mul(0.012);

/** Raqib taxtasida ochilgan suv: relyef ustidagi yupqa qatlam. Tik joyi o'z-o'zidan sharshara bo'ladi */
function streamMaterial(cells: CellField, form: Shape, detail: number): MeshStandardNodeMaterial {
  const s = surface(cells, form), material = new MeshStandardNodeMaterial({ roughness: 0.16, metalness: 0 });
  // Chetida va oqim boshida suv yupqalashib, qum ostiga kirib ketadi: qirg'oq chizig'i shundan chiqadi
  const full = smoothstep(0.4, 0.74, s.openV), top = s.field.x.sub(DEPTH).sub(full.oneMinus().mul(0.13));
  material.positionNode = vec3(positionGeometry.x, top.sub(s.field.w.mul(full).mul(0.16)).mul(relief), positionGeometry.z).add(outward);
  const p = positionWorld.xz, slope = fall(0.6, 0.93, s.normal.y), across = mix(p.y, p.x, step(abs(s.normal.x), abs(s.normal.z)));
  const a = noiseAt(p.mul(0.19).add(vec2(time.mul(0.012), time.mul(-0.009)))), b = noiseAt(p.mul(0.33).sub(vec2(time.mul(0.016), time.mul(-0.011))));
  const ripple = detail > 0 ? a.ba.add(b.ba).sub(1).mul(0.55) : vec2(0);
  const normal = transformNormalToView(normalize(reliefNormal(s.normal).add(vec3(ripple.x, 0, ripple.y).mul(slope.oneMinus())))).toVar();
  material.normalNode = normal;
  // Tushayotgan suv: tor va uzun iplar (g) hamda ularni quyuq-siyrak qiladigan yirik dog' (r)
  const threads = noiseAt(vec2(across.mul(0.52), positionWorld.y.mul(0.1).add(time.mul(0.22))));
  // Sharshara ostidagi ko'pik: pog'onaning past tomonida
  const foot = max(s.soft.x.sub(s.stairs.x), 0).mul(s.stairs.x.oneMinus()).add(max(s.soft.y.sub(s.stairs.y), 0).mul(s.stairs.y.oneMinus()));
  const shore = fall(0.03, 0.16, abs(s.open.sub(0.5)));
  const churn = noiseAt(p.mul(0.34).add(vec2(time.mul(0.012), time.mul(0.02))));
  const foam = unit(slope.mul(smoothstep(0.42, 0.74, threads.g).mul(0.72).add(threads.r.mul(0.3)))
    .add(smoothstep(0.1, 0.4, foot).mul(smoothstep(0.18, 0.62, churn.g).mul(0.95)).mul(slope.oneMinus()))
    .add(shore.mul(smoothstep(0.25, 0.7, churn.g).mul(0.6).add(0.3))));
  let color = levels(s.stairs, lin('#1b6f95'), lin('#2499ad'), lin('#49c4bd'));
  color = mix(color.mul(a.r.mul(0.3).add(0.85)), lin('#7fd6dc'), slope.mul(0.55));
  color = mix(color, lin('#7d4e29'), gridLines(s.cell, 0.018).mul(0.5).mul(slope.oneMinus()).mul(kino.oneMinus()));
  material.colorNode = mix(color, lin(FOAM), foam);
  material.roughnessNode = foam.mul(0.6).add(0.16);
  material.emissiveNode = sky(normal).mul(foam.oneMinus());
  material.outputNode = finish(paperCell(s, s.open), lit(s));
  return material;
}

/** Osmon aksi: suvga yotiq qaraganda kuchayadi */
function sky(normal: V3): V3 {
  const facing = unit(normal.dot(positionViewDirection));
  return lin('#a9d2e4').mul(pow(facing.oneMinus(), float(4)).mul(0.55).add(0.02)).mul(paper.oneMinus());
}

/** O'z dengizim: to'la suv, raqib otgan joy quduqdek quriydi */
function seaMaterial(cells: CellField, form: Shape, detail: number): MeshStandardNodeMaterial {
  const s = surface(cells, form), material = new MeshStandardNodeMaterial({ roughness: 0.14, metalness: 0 });
  const dryV = smoothstep(0.3, 0.7, s.openV), top = float(SEA).add(waveNode(positionWorldXZ(cells)).mul(dryV.oneMinus()));
  const side = mix(float(BASE), top, s.field.w.oneMinus()), sunk = s.field.x.sub(0.12);
  material.positionNode = vec3(positionGeometry.x, mix(side, sunk, dryV).mul(relief), positionGeometry.z).add(outward);
  const p = positionWorld.xz, drop = unit(float(SEA).mul(relief).sub(positionWorld.y).sub(0.05).mul(9)), { skirt } = s;
  const wall = max(drop, skirt);
  const a = noiseAt(p.mul(0.16).add(vec2(time.mul(0.013), time.mul(0.008)))), b = noiseAt(p.mul(0.29).sub(vec2(time.mul(0.011), time.mul(-0.014))));
  const ripple = detail > 0 ? a.ba.add(b.ba).sub(1).mul(0.6) : vec2(0);
  const normal = transformNormalToView(normalize(mix(vec3(ripple.x, 1, ripple.y), vec3(s.normal.x, 0.15, s.normal.z), skirt))).toVar();
  material.normalNode = normal;
  let color = levels(s.soft.mul(1.25).sub(0.125).clamp(0, 1), lin('#0e4f7c'), lin('#1c84a3'), lin('#45bdb8'));
  // Quyosh dog'lari: ikki shovqin to'qnashgan joyda yorug' tomirlar
  const caustic = detail > 1 ? fall(0, 0.09, abs(a.r.sub(b.r))).mul(0.28) : float(0);
  color = color.mul(a.r.mul(0.34).add(0.83)).mul(caustic.mul(s.soft.x.mul(0.7).add(0.3)).add(1));
  const rim = fall(0.03, 0.2, abs(s.open.sub(0.3)));
  color = mix(color, lin('#bfe9ee'), gridLines(s.cell, 0.014).mul(0.55).mul(wall.oneMinus()).mul(kino.oneMinus()));
  color = mix(color, mix(lin('#0a3a63'), lin('#1f7396'), unit(positionWorld.y)), wall);
  material.colorNode = mix(color, lin(FOAM), rim.mul(drop.oneMinus()).mul(smoothstep(0.2, 0.7, b.g).mul(0.45).add(0.3)));
  material.emissiveNode = sky(normal).mul(wall.mul(0.6).oneMinus());
  material.outputNode = finish(paperCell(s, s.open.oneMinus()), lit(s));
  return material;
}

// To'lqin dunyo koordinatasida hisoblanadi, chunki kemalar ham shundan foydalanadi
const boardOffset = new WeakMap<CellField, V2>();
function positionWorldXZ(cells: CellField): V2 {
  return positionGeometry.xz.add(boardOffset.get(cells)!);
}

// ---------------------------------------------------------------- ikki taxta

export class Terrain {
  readonly group = new Group();
  readonly cells: Record<Side, CellField> = { mine: new CellField(), foe: new CellField() };
  private readonly offset = uniform(new Vector2());
  private readonly form = new Shape();
  private readonly meshes: { mesh: Mesh; side: Side }[] = [];

  constructor(detail: number) {
    boardOffset.set(this.cells.mine, this.offset);
    for (const side of SIDES) {
      const cells = this.cells[side];
      const sand = new Mesh(new BufferGeometry(), sandMaterial(cells, this.form, side));
      const water = new Mesh(sand.geometry, side === 'foe' ? streamMaterial(cells, this.form, detail) : seaMaterial(cells, this.form, detail));
      sand.castShadow = side === 'foe';
      sand.receiveShadow = water.receiveShadow = true;
      for (const mesh of [sand, water]) {
        mesh.frustumCulled = false;
        this.meshes.push({ mesh, side });
        this.group.add(mesh);
      }
    }
  }

  setMap(map: SeaMap): void {
    const geometry = boardGeometry(map), old = this.meshes[0].mesh.geometry;
    this.form.set(map);
    for (const { mesh, side } of this.meshes) {
      mesh.geometry = geometry;
      mesh.position.set(boardX(side, map.width) - map.width / 2, 0, -map.height / 2);
    }
    this.offset.value.set(boardX('mine', map.width) - map.width / 2, -map.height / 2);
    old.dispose();
    for (const side of SIDES) this.cells[side].reset(map, new Uint8Array(map.size));
  }

  tick(dt: number): void {
    for (const side of SIDES) this.cells[side].tick(dt);
  }

  get busy(): boolean { return this.cells.mine.busy || this.cells.foe.busy; }

  dispose(): void {
    this.meshes[0].mesh.geometry.dispose();
    this.form.node.value.dispose();
    for (const { mesh } of this.meshes) (mesh.material as MeshLambertNodeMaterial).dispose();
    for (const side of SIDES) this.cells[side].texture.dispose();
  }
}

/** Suv har katakka qachon yetadi: halqama-halqa, pog'onadan tushishda bir oz kechikib */
export function arrivalTimes(size: number, flow: readonly { cell: number; from: number; fall: boolean }[], startAt: (cell: number) => number): Float32Array<ArrayBuffer> {
  const { flowRingDelaySec, waterfallSec } = config.animation, out = new Float32Array(size);
  for (const { cell, from, fall: falls } of flow) out[cell] = Math.min(SPAN, from < 0 ? startAt(cell) : out[from] + flowRingDelaySec + (falls ? waterfallSec : 0));
  return out;
}
