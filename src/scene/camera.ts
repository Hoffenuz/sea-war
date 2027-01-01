// Uchta ko'rinish — bitta kamera. Ko'rinish almashganda faqat ikkita son (tekislik va kino) 0 dan 1 ga siljiydi,
// kameraning joyi esa har kadrda «taxtalar ekranga sig'sin» degan shartdan qayta hisoblanadi.
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { SeaMap } from '../core/map.ts';
import { kino, paper, relief } from './shared.ts';
import { SEA, STEP, type Side, TABLE, boardX, clamp, lerp, levelOf, smooth } from './layout.ts';

export type View = 'xarita' | 'maket' | 'kino';
const { xarita, maket, kino: film, morphSec } = config.view;
const RAD = Math.PI / 180;
const KINO_DISTANCE = 8;
const KINO_TURN = 36; // kamera voqeaga chapdan, quyosh tomondan qaraydi

const right = new Vector3(), up = new Vector3(), ahead = new Vector3(), basis = new Matrix4();
/** pitch — ufqdan pastga, yaw — chapga-o'ngga, gradusda */
function aim(pitch: number, yaw: number, out: Quaternion): void {
  const p = pitch * RAD, y = yaw * RAD;
  ahead.set(-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p));
  right.set(Math.cos(y), 0, -Math.sin(y));
  up.crossVectors(right, ahead);
  out.setFromRotationMatrix(basis.makeBasis(right, up, ahead.clone().negate()));
}

/** Ko'rsatilgan nuqtalarning hammasi kadrga sig'adigan eng yaqin joy */
function fit(points: readonly Vector3[], fov: number, aspect: number, top: number, bottom: number, side: number, out: Vector3): number {
  const t = Math.tan((fov * RAD) / 2), tx = t * aspect * (1 - side), tt = t * (1 - 2 * top), tb = t * (1 - 2 * bottom);
  let r = -Infinity, l = -Infinity, u = -Infinity, d = -Infinity;
  for (const p of points) {
    const a = p.dot(right), b = p.dot(up), c = p.dot(ahead);
    r = Math.max(r, a - c * tx); l = Math.max(l, -a - c * tx);
    u = Math.max(u, b - c * tt); d = Math.max(d, -b - c * tb);
  }
  const dist = Math.max((r + l) / (2 * tx), (u + d) / (tt + tb)), low = u - dist * tt, high = dist * tb - d;
  out.copy(right).multiplyScalar((r - l) / 2).addScaledVector(up, (low + high) / 2).addScaledVector(ahead, -dist);
  return dist;
}

export class Rig {
  readonly camera = new PerspectiveCamera(maket.fovDeg, 1, 1, 100);
  view: View = 'maket';
  /** Tik telefonda ekranda bitta taxta turadi */
  focus: Side = 'foe';
  /** Interfeys egallagan chetlar, ekran balandligining ulushi */
  insets = { top: 0.06, bottom: 0.1 };
  yaw = 0;
  zoom = 1;
  private map!: SeaMap;
  private width = 1;
  private height = 1;
  private flat = 0;
  private film = 0;
  private side = 1;
  private panX = 0;
  private panZ = 0;
  private readonly event = new Vector3(6, 0.6, 1);
  private turn0 = KINO_TURN;
  private readonly fitted = new Vector3();
  private readonly fittedTurn = new Quaternion();
  private readonly target = new Vector3();
  private readonly filmedTurn = new Quaternion();

  setMap(map: SeaMap): void {
    this.map = map;
    this.event.set(boardX('foe', map.width), 0.6, 1);
    this.home();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.side = this.single ? (this.focus === 'foe' ? 1 : 0) : this.side;
  }

  get single(): boolean { return this.width / this.height < 1.15; }
  /** Kamera hozir harakatdami: harakatda soya va belgilar har kadr yangilanadi */
  get moving(): boolean { return this.flat !== (this.view === 'xarita' ? 1 : 0) || this.film !== (this.view === 'kino' ? 1 : 0); }

  setView(view: View): void { this.view = view; }
  /** Animatsiyasiz o'tish: sinov suratlari va «kam harakat» rejimi uchun */
  jump(view: View): void {
    this.view = view;
    this.flat = view === 'xarita' ? 1 : 0;
    this.film = view === 'kino' ? 1 : 0;
    this.side = this.focus === 'foe' ? 1 : 0;
  }

  lookAtEvent(x: number, y: number, z: number): void {
    this.event.set(x, y + 0.45, z);
    // Sarob dengizining chap ustunlarida kamera o'z kemalarimga urilmasligi uchun kamroq buriladi
    const { width } = this.map, inside = (x - boardX('foe', width) + width / 2) / (width * 0.6);
    if (this.film === 0) this.turn0 = x < 0 ? KINO_TURN : lerp(12, KINO_TURN, clamp(inside));
  }

  home(): void { this.yaw = this.panX = this.panZ = 0; this.zoom = 1; }

  turn(dx: number): void { this.yaw = clamp(this.yaw - (dx / this.width) * 70, -maket.yawLimitDeg, maket.yawLimitDeg); }

  /** Ekran nuqtasi ostidagi joy o'zgarmasdan yaqinlashadi */
  zoomAt(factor: number, x: number, y: number): void {
    const before = this.ground(x, y);
    this.zoom = clamp(this.zoom * factor, maket.zoom[0], maket.zoom[1] * (this.single ? 1.4 : 1));
    this.place();
    const after = this.ground(x, y);
    if (before && after) this.pan(before.x - after.x, before.z - after.z);
  }

  /** Ekrandagi siljish bo'yicha surish */
  drag(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (a && b) this.pan(a.x - b.x, a.z - b.z);
  }

  private pan(dx: number, dz: number): void {
    const room = Math.max(0, 1 - 1 / this.zoom), limitX = (this.single ? this.map.width / 2 : this.map.width + 2) * room, limitZ = (this.map.height / 2) * room;
    this.panX = clamp(this.panX + dx, -limitX, limitX);
    this.panZ = clamp(this.panZ + dz, -limitZ, limitZ);
    this.place();
  }

  tick(dt: number): void {
    const go = (now: number, to: number, sec: number) => (now < to ? Math.min(to, now + dt / sec) : Math.max(to, now - dt / sec));
    this.flat = go(this.flat, this.view === 'xarita' ? 1 : 0, morphSec);
    this.film = go(this.film, this.view === 'kino' ? 1 : 0, morphSec);
    this.side = go(this.side, this.focus === 'foe' ? 1 : 0, config.animation.turnSwitchSec);
    this.pan(0, 0);
  }

  /** Joriy qiymatlardan kamerani qo'yadi */
  private place(): void {
    const { camera, map } = this, flat = smooth(this.flat), k = smooth(this.film), hw = map.width / 2, hh = map.height / 2;
    paper.value = smooth(clamp(flat * 1.25 - 0.2));
    relief.value = 1 - flat;
    kino.value = k;

    const fov = lerp(maket.fovDeg, xarita.fovDeg, flat), aspect = this.width / this.height, edge = this.single ? lerp(0.4, 0.6, flat) : 0.6;
    // Baland ekranda kamera tikroq qaraydi: taxta bo'sh joyni to'ldiradi, kataklar barmoqqa kattaroq chiqadi
    const [low, high] = maket.portraitPitchDeg, tall = (1 - this.insets.top - this.insets.bottom) / aspect, portrait = lerp(low, high, clamp((tall - 0.85) / 0.3));
    aim(lerp(this.single ? portrait : maket.pitchDeg, xarita.pitchDeg, flat), this.yaw * (1 - flat), this.fittedTurn);
    const mid = this.single ? lerp(boardX('mine', map.width), boardX('foe', map.width), smooth(this.side)) : 0;
    const wide = this.single ? hw + edge : boardX('foe', map.width) + hw + edge, front = this.single ? hh + edge : hh + 1.75;
    const points = [-1, 1].flatMap((s) => [
      new Vector3(mid + s * wide, SEA * relief.value, -hh), new Vector3(mid + s * wide, 0, -hh - edge),
      new Vector3(mid + s * wide, 0, hh + edge), new Vector3(mid + s * (wide - 2), TABLE, front),
    ]);
    const dist = fit(points, fov, aspect, this.insets.top, this.insets.bottom, this.single ? 0.01 : 0.025, this.fitted);
    this.fitted.addScaledVector(ahead, dist * (1 - 1 / this.zoom));
    this.fitted.x += this.panX;
    this.fitted.z += this.panZ;

    // Kino'ga o'tishda kameraning joyi emas, u qarab turgan nuqta va kadr kengligi siljiydi: voqea ekrandan chiqib ketmaydi
    const reach = (this.fitted.y - 0.3) / -ahead.y, half = (deg: number) => Math.tan((deg * RAD) / 2);
    this.target.copy(this.fitted).addScaledVector(ahead, reach).lerp(this.event, k);
    aim(film.pitchDeg, -this.turn0, this.filmedTurn);
    camera.quaternion.slerpQuaternions(this.fittedTurn, this.filmedTurn, k);
    camera.fov = lerp(fov, film.fovDeg, k);
    camera.aspect = aspect;
    const from = reach * half(fov), to = KINO_DISTANCE * (aspect < 1 ? 1.35 : 1) * half(film.fovDeg), away = (from ** (1 - k) * to ** k) / half(camera.fov);
    camera.position.copy(this.target).addScaledVector(ahead.set(0, 0, -1).applyQuaternion(camera.quaternion), -away);
    // Xarita'da kamera juda uzoqda: yaqin va uzoq chegara masofaga ergashmasa, sirtlar miltillaydi
    camera.near = Math.max(k > 0 ? 0.3 : 1, (away - lerp(14, 22, flat)) * (1 - k) ** 2);
    camera.far = k > 0 ? 900 : away + lerp(90, 40, flat);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  private ray(x: number, y: number): { from: Vector3; to: Vector3 } {
    const to = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return { from: this.camera.position, to };
  }

  private ground(x: number, y: number, level = 0.3): Vector3 | null {
    const { from, to } = this.ray(x, y), t = (level * relief.value - from.y) / to.y;
    return t > 0 ? from.clone().addScaledVector(to, t) : null;
  }

  /** Ekran nuqtasidagi katak */
  pick(x: number, y: number): { side: Side; cell: number } | null {
    const { map } = this, { from, to } = this.ray(x, y);
    for (const side of ['mine', 'foe'] as const) for (const [level, h] of (side === 'mine' ? [[0, SEA]] : [[2, 2 * STEP], [1, STEP], [0, 0]])) {
      const t = (h * relief.value - from.y) / to.y;
      if (t <= 0) continue;
      const c = Math.floor(from.x + to.x * t - boardX(side, map.width) + map.width / 2), r = Math.floor(from.z + to.z * t + map.height / 2);
      if (c < 0 || r < 0 || c >= map.width || r >= map.height) continue;
      const cell = r * map.width + c;
      if (levelOf(map, cell) >= level) return { side, cell };
    }
    return null;
  }

  /** Klaviatura: yonidagi katak. Taxta chetidan o'tsa, ikkinchi taxtaga ko'chadi */
  neighbour(from: { side: Side; cell: number } | null, dx: number, dz: number): { side: Side; cell: number } {
    const { width, height } = this.map;
    if (!from) return { side: this.focus, cell: Math.floor(height / 2) * width + Math.floor(width / 2) };
    let { side } = from, c = (from.cell % width) + dx;
    const r = clamp(Math.floor(from.cell / width) + dz, 0, height - 1);
    if (c < 0 && side === 'foe' && !this.single) { side = 'mine'; c = width - 1; } else if (c >= width && side === 'mine' && !this.single) { side = 'foe'; c = 0; }
    return { side, cell: r * width + clamp(c, 0, width - 1) };
  }

  /** Taxta o'rtasida bitta katak necha piksel */
  cellPixels(): number {
    const mid = new Vector3(this.single ? boardX(this.focus, this.map.width) : 0, 0.3, 0), depth = mid.sub(this.camera.position).dot(this.camera.getWorldDirection(new Vector3()));
    return this.height / (2 * Math.tan((this.camera.fov * RAD) / 2) * depth);
  }
}
