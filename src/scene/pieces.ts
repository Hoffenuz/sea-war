// Taxta ustidagi narsalar: kemalar, buylar, tegish belgilari, qoyalar va uchqunlar.
import {
  DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry,
  type Texture,
} from 'three/webgpu';
import { attribute, cameraWorldMatrix, float, fwidth, length, max, mix, positionGeometry, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { Board } from '../core/board.ts';
import { type SeaMap, mapByName } from '../core/map.ts';
import { createRandom } from '../core/rng.ts';
import { fall, finish, glyphUv, ink, kino, lin, paper, relief, time, waveAt } from './shared.ts';
import { SEA, SIDES, type Side, cellX, cellZ, groundY, lerp, levelOf, smooth } from './layout.ts';
import { Crowd, type ModelName, type Models, modelMaterial, paint } from './models.ts';
import { CROSS, ROCK_SIGN, nameTexture } from './textures.ts';

const SHIPS: readonly ModelName[] = ['kema_kater', 'kema_korvet', 'kema_kreyser', 'kema_flagman'];
const PER_SIDE = [4, 3, 2, 1]; // eng katta flotda har uzunlikdan nechta
const SINK_SEC = 1.1;
const rise = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // bir oz oshib, joyiga qaytadi

interface ShipPiece { side: Side; crowd: Crowd; slot: number; x: number; z: number; ground: number; yaw: number; phase: number; sunk: number; shown: number; visible: boolean; held: boolean; bad: boolean; length: number; name: number }

/** Bortdagi nom: o'rni (x, y, z), bortning burilishi va qiyaligi, harflar balandligi. Blender'dagi `hull` shaklidan hisoblangan */
const PLATES = [[-0.02, 0.105, 0.232, 0, 0.2, 0.066], [0.33, 0.136, 0.25, 0.17, 0.142, 0.085], [0.5, 0.153, 0.277, 0.128, 0.13, 0.095], [0.72, 0.182, 0.306, 0.123, 0.11, 0.13]] as const;
const SONAR = new Matrix4().makeTranslation(-0.33, 0.575, 0), turned = new Matrix4(), spot = new Matrix4();
const NAMES = [1, 2, 3, 4].map((n) => config.ships[String(n) as '1'].names), NAME_COUNT = NAMES.flat().length;

/** Kema nomlari: hamma kemaning ikki bortidagi yozuv bitta chaqiruvda */
class NamePlates extends Crowd {
  private readonly local = PLATES.map(([x, y, z, turn, lean, size]) => [1, -1].map((s) => new Matrix4().makeTranslation(x, y, s * z)
    .multiply(turned.makeRotationY(s > 0 ? turn : Math.PI - turn)).multiply(spot.makeRotationX(lean)).multiply(spot.makeScale(size * 8, size, 1))));

  constructor() {
    const text = nameTexture(NAMES.flat()), material = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0, roughness: 0.6 }), state = varying(attribute('state', 'vec2')), at = uv();
    const mark = texture(text, vec2(at.x, state.x.add(at.y.oneMinus()).div(NAME_COUNT))).r;
    material.colorNode = vec4(mix(lin('#1d2b3f'), lin('#fbf3df'), step(NAMES[0].length - 0.5, state.x)), 1); // sariq katerda yozuv to'q
    material.opacityNode = mark.mul(state.y).mul(paper.oneMinus());
    material.outputNode = finish(ink('#fbf6ea'));
    super(new PlaneGeometry(1, 1), material, PER_SIDE.reduce((a, b) => a + b) * 4);
    this.mesh.castShadow = false;
    this.mesh.renderOrder = 1;
  }

  place(i: number, length: number, ship: Matrix4, name: number, alpha: number): void {
    this.local[length - 1].forEach((m, k) => { this.set(i * 2 + k, turned.multiplyMatrices(ship, m)); this.look(i * 2 + k, name, alpha); });
  }
  remove(i: number): void { this.hide(i * 2); this.hide(i * 2 + 1); }
}

/** Ikkala flot. O'z kemalarim suzadi, raqibniki cho'kkanda (yoki «hammasini ko'rsat» yoqilganda) chiqadi */
export class Fleets {
  readonly group = new Group();
  readonly names = new NamePlates();
  private readonly crowds: Crowd[];
  private readonly sonar: Crowd;
  private pieces: ShipPiece[] = [];
  private reveal = false;
  private map!: SeaMap;

  constructor(models: Models, material: ReturnType<typeof modelMaterial>) {
    this.crowds = SHIPS.map((name, i) => new Crowd(models[name], material, PER_SIDE[i] * 2));
    this.sonar = new Crowd(models.korvet_sonar_burish, material, PER_SIDE[1] * 2);
    for (const c of [...this.crowds, this.sonar]) this.group.add(c.mesh);
  }

  set(map: SeaMap, boards: Record<Side, Board>): void {
    this.pieces = [];
    this.map = map;
    for (const [k, crowd] of this.crowds.entries()) for (let i = 0; i < PER_SIDE[k] * 2; i++) crowd.hide(i);
    for (let i = 0; i < PER_SIDE[1] * 2; i++) this.sonar.hide(i);
    for (let i = 0; i < PER_SIDE.reduce((a, b) => a + b) * 2; i++) this.names.remove(i);
    this.grow(boards);
  }

  /** Taxtada yangi bilingan kemalar: onlaynda raqib kemasi faqat cho'kkanda yoki jang tugaganda keladi */
  grow(boards: Record<Side, Board>): void {
    const { map } = this;
    for (const side of SIDES) {
      const own = this.pieces.filter((p) => p.side === side), used = this.crowds.map((crowd) => own.filter((p) => p.crowd === crowd).length);
      for (const { place, sunk } of boards[side].ships.slice(own.length)) {
        const a = place.cells[0], b = place.cells[place.length - 1], k = place.length - 1;
        const same = used[k]++, before = NAMES.slice(0, k).reduce((n, list) => n + list.length, 0);
        this.pieces.push({
          side, crowd: this.crowds[k], slot: (side === 'mine' ? 0 : PER_SIDE[k]) + same, length: k + 1, name: before + (same % NAMES[k].length), ground: groundY(map, a),
          x: (cellX(map, side, a) + cellX(map, side, b)) / 2, z: (cellZ(map, a) + cellZ(map, b)) / 2,
          yaw: place.step > 1 ? -Math.PI / 2 : 0, phase: a * 1.7, sunk: sunk ? 1 : 0, shown: side === 'mine' || sunk ? 1 : 0, visible: side === 'mine' || sunk, held: false, bad: false,
        });
      }
    }
    this.showAll(this.reveal);
  }

  /** Yuklama sinovi uchun raqib kemalarini ham ko'rsatadi */
  showAll(on: boolean): void {
    this.reveal = on;
    for (const p of this.pieces) if (p.side === 'foe' && !p.sunk) p.visible = on;
  }

  /** Joylashtirishda qo'lga olingan kema: shu kataklar ustida ko'tarilib turadi, mos kelmasa qizaradi */
  hold(index: number, x: number, z: number, vertical: boolean, bad: boolean): void {
    Object.assign(this.pieces[index], { x, z, yaw: vertical ? -Math.PI / 2 : 0, held: true, bad });
  }

  sink(side: Side, index: number): void {
    const p = this.pieces.filter((q) => q.side === side)[index];
    p.sunk = 0.001;
    p.visible = true;
  }

  /** Qaytadi: hajmi o'zgarayotgan kema bormi (soya yangilanishi kerak) */
  tick(dt: number): boolean {
    let moving = false;
    for (const [i, p] of this.pieces.entries()) {
      if (p.sunk > 0 && p.sunk < 1) { p.sunk = Math.min(1, p.sunk + dt / SINK_SEC); moving = true; }
      const target = p.visible ? 1 : 0;
      if (p.shown !== target) { p.shown = target ? Math.min(1, p.shown + dt / 0.6) : 0; moving = true; }
      if (!p.shown) { p.crowd.hide(p.slot); this.names.remove(i); if (p.length === 2) this.sonar.hide(p.slot); continue; }
      const k = smooth(p.sunk), wreck = p.ground + (p.side === 'foe' ? -0.02 : 0.12), y0 = p.side === 'foe' ? p.ground + 0.14 : SEA + waveAt(p.x, p.z);
      const float = 1 - k, y = lerp(y0, wreck, k) - (p.side === 'foe' ? (1 - rise(p.shown)) * 0.9 : 0);
      const sway = p.side === 'mine' ? float : 0, a = time.value * 1.1 + p.phase;
      const ship = p.crowd.put(p.slot, p.x, y + (p.held ? 0.3 : 0.02), p.z, p.yaw, p.held ? 1.04 : 0.97, (Math.sin(a) * 0.035 * sway + k * 0.26) * relief.value, (Math.cos(a * 0.8) * 0.014 * sway + k * 0.05) * relief.value);
      const rust = p.bad || (p.side === 'foe' && p.sunk) ? 1 : k, sand = p.side === 'foe' && !p.sunk ? 0.5 : 0;
      p.crowd.look(p.slot, rust, sand);
      this.names.place(i, p.length, ship, p.name, 0.95 - rust * 0.45);
      if (p.length !== 2) continue;
      // Cho'kkan korvetning sonari to'xtaydi
      this.sonar.set(p.slot, turned.multiplyMatrices(ship, SONAR).multiply(spot.makeRotationY(p.sunk ? p.phase : time.value * 1.3 + p.phase)));
      this.sonar.look(p.slot, rust, sand);
    }
    return moving;
  }

  dispose(): void { for (const c of [...this.crowds, this.sonar, this.names]) c.dispose(); }
}

interface Mark { side: Side; cell: number; kind: 'buoy' | 'hit'; n: number; age: number; pulse: number }

/** Buylar va tegish belgilari. Raqam yozuvi doim kameraga qaraydi */
export class Marks {
  readonly group = new Group();
  readonly signs: Signs;
  private readonly buoys: Crowd;
  private readonly hits: Crowd;
  private readonly marks = new Map<string, Mark>();
  private map!: SeaMap;
  private dirty = true;
  /** Raqam ekranda 18 pikseldan kichik bo'lsa, belgi kattalashadi */
  private size = 1;

  constructor(models: Models, material: ReturnType<typeof modelMaterial>, glyphs: Texture) {
    const capacity = 200;
    this.buoys = new Crowd(models.belgi_buy, material, capacity);
    this.hits = new Crowd(models.belgi_tegish, material, 40);
    this.signs = new Signs(glyphs, capacity);
    this.group.add(this.buoys.mesh, this.hits.mesh);
  }

  clear(map: SeaMap): void {
    this.map = map;
    this.marks.clear();
    this.dirty = true;
  }

  /** Taxtadagi holatga moslaydi: yangi buylar sakrab chiqadi, raqami o'zgargani silkinadi */
  sync(side: Side, board: Board, instant = false): void {
    for (let cell = 0; cell < board.map.size; cell++) {
      const key = side + cell, old = this.marks.get(key), kind = board.hit[cell] === 1 ? 'hit' : board.buoy[cell] && board.buoysOn ? 'buoy' : null;
      if (!kind) { if (old) this.marks.delete(key); continue; }
      const n = kind === 'hit' ? CROSS : board.number(cell);
      if (!old) this.marks.set(key, { side, cell, kind, n, age: instant ? 1 : 0, pulse: 0 });
      else if (old.n !== n) { old.n = n; old.pulse = 1; }
    }
    this.dirty = true;
  }

  setSize(size: number): void {
    if (Math.abs(size - this.size) < 0.01) return;
    this.size = size;
    this.dirty = true;
  }

  tick(dt: number): boolean {
    let moving = false;
    for (const m of this.marks.values()) if (m.age < 1 || m.pulse > 0) {
      m.age = Math.min(1, m.age + dt / 0.38);
      m.pulse = Math.max(0, m.pulse - dt / 0.7);
      moving = true;
    }
    this.group.visible = paper.value < 0.9; // qog'ozda faqat raqam va ✕ qoladi
    if (!moving && !this.dirty) return false;
    this.dirty = false;
    let b = 0, h = 0, s = 0;
    for (const m of this.marks.values()) {
      const x = cellX(this.map, m.side, m.cell), z = cellZ(this.map, m.cell), ground = groundY(this.map, m.cell), grow = Math.max(0.001, rise(m.age));
      const shake = m.pulse * Math.sin(m.pulse * 22) * 0.35, buoy = m.kind === 'buoy';
      const y = buoy ? ground + (m.side === 'foe' ? -0.05 : 0.1) : m.side === 'foe' ? ground - 0.05 : SEA + 0.2;
      if (buoy) this.buoys.put(b++, x, y, z, 0, grow, shake, shake * 0.6);
      else this.hits.put(h++, x, y, z, 0, grow * (m.side === 'foe' ? 1 : 0.62));
      this.signs.put(s++, x, y + 0.6 * grow, z, grow * (buoy ? 0.62 * this.size * (1 + Math.max(0, Math.sin(m.pulse * Math.PI)) * 0.35) : 0.95), m.n, buoy ? 'buoy' : 'cross');
    }
    this.buoys.mesh.count = b;
    this.hits.mesh.count = h;
    this.signs.count = s;
    this.buoys.mesh.visible = b > 0;
    this.hits.mesh.visible = h > 0;
    return true;
  }

  dispose(): void {
    this.buoys.dispose();
    this.hits.dispose();
    this.signs.dispose();
  }
}

const SIGN = { cross: 0, buoy: 1, rock: 2, tower: 3 };

/** Kameraga qaragan yassi belgilar, hammasi bitta chaqiruvda chiziladi */
export class Signs {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly place: InstancedBufferAttribute;
  private readonly kind: InstancedBufferAttribute;

  constructor(glyphs: Texture, capacity: number) {
    const quad = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('uv', quad.getAttribute('uv'));
    this.place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.kind = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.place.setUsage(DynamicDrawUsage);
    this.kind.setUsage(DynamicDrawUsage);
    geometry.setAttribute('place', this.place);
    geometry.setAttribute('kind', this.kind);
    this.mesh = new Mesh(geometry, signMaterial(glyphs));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.count = 0;
  }

  set count(n: number) {
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }

  put(i: number, x: number, y: number, z: number, size: number, glyph: number, sign: keyof typeof SIGN): void {
    this.place.setXYZW(i, x, y, z, size);
    this.kind.setXY(i, glyph, SIGN[sign]);
    this.place.needsUpdate = this.kind.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Buyda raqamli doira. Tegish (qizil ✕), qoya va mayoq belgilari faqat qog'oz ko'rinishida chiqadi */
function signMaterial(glyphs: Texture): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const place = attribute('place', 'vec4'), kind = varying(attribute('kind', 'vec2')), corner = positionGeometry.xy.mul(place.w);
  material.positionNode = vec3(place.x, place.y.mul(relief).add(paper.mul(0.05)), place.z).add(cameraWorldMatrix.mul(vec4(corner, 0, 0)).xyz);
  const at = uv(), r = length(at.sub(0.5)).mul(2), aa = fwidth(r), disc = smoothstep(float(1).sub(aa.mul(1.5)), 1, r).oneMinus();
  const number = kind.x, isBuoy = step(0.5, kind.y).mul(step(kind.y, float(1.5))), isLand = step(1.5, kind.y), isTower = step(2.5, kind.y), tone = mix(ink('#1f4068'), ink('#d2392b'), step(0.5, number));
  const digit = texture(glyphs, glyphUv(number, at.sub(0.5).mul(1.32).add(0.5))).r, inside = smoothstep(float(0.8).sub(aa), float(0.8).add(aa), r).oneMinus();
  const buoy = mix(mix(tone, ink('#fbf6ea'), inside), ink('#1d2b3f'), digit.mul(inside));
  const cross = texture(glyphs, glyphUv(float(CROSS), at)).r, lines = max(texture(glyphs, glyphUv(float(ROCK_SIGN), at)).r, smoothstep(0.93, 0.96, r));
  const land = mix(ink('#e0cb9c'), ink('#1d2b3f'), lines), tower = mix(mix(land, ink('#c8321f'), fall(0.29, 0.31, r)), ink('#fbf6ea'), fall(0.15, 0.17, r));
  const color = mix(mix(ink('#c8321f'), buoy, isBuoy), mix(land, tower, isTower), isLand);
  material.outputNode = vec4(color, mix(mix(cross, disc, isLand).mul(paper), disc, isBuoy).mul(kino.mul(0.15).oneMinus()));
  return material;
}

/** Qoyalar har `#` katakda; mayoq faqat 2×2 qoya bor xaritada (Borsakelmas). Qog'ozda o'rnini belgi oladi */
export class Scenery {
  readonly group = new Group();
  readonly signs: Signs;
  private readonly crowds: Crowd[] = [];

  constructor(models: Models, material: ReturnType<typeof modelMaterial>, glyphs: Texture, map: SeaMap) {
    const random = createRandom(41), rocks = Array.from({ length: map.size }, (_, i) => i).filter((i) => map.level[i] < 0);
    const tower = rocks.find((i) => [1, map.width, map.width + 1].every((d) => rocks.includes(i + d)));
    const stones = new Crowd(models.manzara_qoya, material, Math.max(1, rocks.length * 2)), lights = new Crowd(models.manzara_mayoq, material, 2);
    this.signs = new Signs(glyphs, Math.max(1, rocks.length * 2));
    const plain = rocks.filter((i) => tower === undefined || ![0, 1, map.width, map.width + 1].includes(i - tower));
    let n = 0, s = 0;
    for (const [k, side] of SIDES.entries()) {
      for (const i of plain) this.signs.put(s++, cellX(map, side, i), groundY(map, i) + 0.4, cellZ(map, i), 0.94, 0, 'rock');
      if (tower !== undefined) this.signs.put(s++, cellX(map, side, tower) + 0.5, groundY(map, tower) + 0.4, cellZ(map, tower) + 0.5, 1.84, 0, 'tower');
      for (const i of rocks) stones.put(n++, cellX(map, side, i), levelOf(map, i) * 0.42, cellZ(map, i), random() * 6.28, 0.95 + random() * 0.25);
      if (tower !== undefined) lights.put(k, cellX(map, side, tower) + 0.5, groundY(map, tower) + 0.12, cellZ(map, tower) + 0.5);
    }
    // Qoya yonida: nam xaritalarda qamish, qolganida saksovul
    const wet = map === mapByName('delta') || map === mapByName('qamishzor'), plants = new Crowd(wet ? models.manzara_qamish : models.manzara_saksovul, material, Math.max(1, rocks.length * 2));
    let g = 0;
    for (const side of SIDES) for (const i of rocks) {
      if (!wet && g % 3 === 1 && plain.length > 2) { g++; continue; }
      const a = random() * 6.28;
      plants.put(g++, cellX(map, side, i) + Math.cos(a) * 0.27, groundY(map, i) + 0.02, cellZ(map, i) + Math.sin(a) * 0.27, a, wet ? 0.95 : 1.15);
    }
    this.signs.count = s;
    this.crowds.push(stones, lights, plants);
    if (rocks.length) this.group.add(plants.mesh);
    if (rocks.length) this.group.add(stones.mesh);
    if (tower !== undefined) this.group.add(lights.mesh);
  }

  tick(): void {
    this.group.visible = paper.value < 0.9;
    this.signs.mesh.visible = paper.value > 0.01 && this.signs.mesh.geometry.instanceCount > 0;
  }

  dispose(): void {
    for (const c of this.crowds) c.dispose();
    this.signs.dispose();
  }
}

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; floor: number }
const DROPS = 72;

/** Suv to'pi va sachragan tomchi yoki qum. 0-nusxa — to'pning o'zi */
export class Sparks {
  readonly water: Crowd;
  readonly sand: Crowd;
  readonly group = new Group();
  private readonly drops: Record<'water' | 'sand', Drop[]> = { water: [], sand: [] };
  private flying = false;

  constructor(material: ReturnType<typeof modelMaterial>) {
    const ball = (hex: string, gloss: number) => paint(new IcosahedronGeometry(1, 1), hex, gloss);
    this.water = new Crowd(ball('#c9f0f2', 0.9), material, DROPS + 1);
    this.sand = new Crowd(ball('#d9a566', 0), material, DROPS);
    this.water.mesh.receiveShadow = this.sand.mesh.receiveShadow = false;
    this.sand.mesh.castShadow = false;
    this.water.mesh.visible = this.sand.mesh.visible = false;
    this.group.add(this.water.mesh, this.sand.mesh);
  }

  /** Uchib borayotgan suv to'pi; null — to'p yo'q */
  ball(at: readonly [number, number, number] | null, size = 0.17): void {
    if (at) this.water.put(0, at[0], at[1], at[2], 0, size);
    else this.water.hide(0);
    this.flying = !!at;
    this.water.mesh.visible = this.flying || this.drops.water.length > 0;
  }

  burst(kind: 'water' | 'sand', x: number, y: number, z: number, count: number, power = 1): void {
    const list = this.drops[kind];
    for (let i = 0; i < count && list.length < DROPS; i++) {
      const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.9) * power;
      list.push({ x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: (1.6 + Math.random() * 2.3) * power, life: 1, size: 0.03 + Math.random() * 0.05, floor: y - 0.15 });
    }
  }

  tick(dt: number): boolean {
    for (const kind of ['water', 'sand'] as const) {
      const list = this.drops[kind], crowd = this[kind], first = kind === 'water' ? 1 : 0;
      if (!list.length) continue;
      for (const d of list) {
        d.vy -= 7.5 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.life = d.y < d.floor ? 0 : d.life - dt / 1.6;
      }
      const alive = list.filter((d) => d.life > 0);
      list.length = 0;
      list.push(...alive);
      for (let i = 0; i < DROPS; i++) {
        const d = list[i];
        if (d) crowd.put(first + i, d.x, d.y, d.z, 0, d.size * smooth(d.life * 3));
        else crowd.hide(first + i);
      }
      crowd.mesh.visible = list.length > 0 || (kind === 'water' && this.flying);
    }
    return this.drops.water.length + this.drops.sand.length > 0;
  }

  dispose(): void { this.water.dispose(); this.sand.dispose(); }
}
