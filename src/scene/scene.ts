// Jang sahnasi: ikkala taxta, kamera, o'q va suv animatsiyasi. Qoidalarni bilmaydi, yadrodagi natijani ko'rsatadi.
import {
  type DataTexture, DirectionalLight, Group, HemisphereLight, LinearSRGBColorSpace, Mesh, MeshBasicNodeMaterial, NoToneMapping, type Object3D, PCFShadowMap,
  PlaneGeometry, Scene, WebGPURenderer,
} from 'three/webgpu';
import { abs, float, fwidth, max, min, mix, positionGeometry, sin, smoothstep, uniform, vec4 } from 'three/tsl';
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { Board, FlowStep, ShotResult } from '../core/board.ts';
import type { SeaMap } from '../core/map.ts';
import { Rig, type View } from './camera.ts';
import { SEA, SIDES, type Side, cellX, cellZ, clamp, groundY, lerp } from './layout.ts';
import { type Models, loadModels, modelMaterial } from './models.ts';
import { Fleets, Marks, Scenery, Sparks } from './pieces.ts';
import { Room } from './room.ts';
import { ink, paper, relief, time } from './shared.ts';
import { Terrain, arrivalTimes } from './terrain.ts';
import { glyphTexture } from './textures.ts';

export type Quality = 'past' | 'orta' | 'yuqori';
const { animation, quality: presets } = config;

export async function createRenderer(canvas: HTMLCanvasElement, webgl: boolean): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: webgl, powerPreference: 'high-performance' });
  // Ton moslash va rang o'girish material ichida (shared.ts): qo'shimcha to'liq ekranli bosqich bo'lmaydi
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.shadowMap.type = PCFShadowMap;
  await renderer.init();
  return renderer;
}

export const isWebGPU = (renderer: WebGPURenderer): boolean => (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;

interface Task { t: number; sec: number; step: (k: number) => void; done: () => void }

export interface Outcome { result: ShotResult; flow: readonly FlowStep[] }

export class BattleScene {
  readonly rig = new Rig();
  readonly scene = new Scene();
  /** «Kam harakat»: kamera uchmaydi, suv bir zumda ochiladi */
  calm = false;
  private readonly renderer: WebGPURenderer;
  private readonly models: Models;
  private readonly glyphs: DataTexture;
  private readonly material = modelMaterial();
  private readonly sun = new DirectionalLight('#ffe2b8', 3.3);
  private readonly room: Room;
  private readonly fleets: Fleets;
  private readonly marks: Marks;
  private readonly sparks: Sparks;
  /** Hajmli narsalar: qog'oz ko'rinishida hammasi birga yassilashadi */
  private readonly solid = new Group();
  private readonly target: Mesh<PlaneGeometry, MeshBasicNodeMaterial>;
  private readonly targetTone = uniform(0);
  private terrain!: Terrain;
  private scenery: Scenery | null = null;
  private map!: SeaMap;
  private boards!: Record<Side, Board>;
  private quality: Quality;
  private tasks: Task[] = [];
  /** O'zi yoqilgan Kino tugagach qaytiladigan ko'rinish */
  private back: View | null = null;
  private shadowAge = 0;

  static async create(renderer: WebGPURenderer, quality: Quality): Promise<BattleScene> {
    const [models] = await Promise.all([loadModels('assets/modellar.glb'), document.fonts.load('700 64px "PT Serif"', 'A0')]);
    return new BattleScene(renderer, models, quality);
  }

  private constructor(renderer: WebGPURenderer, models: Models, quality: Quality) {
    this.renderer = renderer;
    this.models = models;
    this.quality = quality;
    this.glyphs = glyphTexture();
    this.room = new Room(models, this.glyphs, Math.min(screen.width, screen.height) < 700 ? 64 : 100);
    this.fleets = new Fleets(models, this.material);
    this.scene.add(this.fleets.names.mesh);
    this.marks = new Marks(models, this.material, this.glyphs);
    this.sparks = new Sparks(this.material);
    this.target = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.targetMaterial());
    this.target.renderOrder = 4;
    this.target.visible = false;
    this.sun.position.set(-9, 13, 7);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 40;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.autoUpdate = false;
    this.scene.add(this.sun, this.sun.target, new HemisphereLight('#cfe4f2', '#a07a55', 1.35), this.room.group, this.solid, this.marks.signs.mesh, this.target);
    this.solid.add(this.fleets.group, this.marks.group, this.sparks.group);
    this.setQuality(quality);
  }

  private targetMaterial(): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
    const p = abs(positionGeometry.xz).mul(2), edge = max(p.x, p.y), near = min(p.x, p.y), aa = fwidth(edge).add(0.001);
    const ring = smoothstep(float(0.8).sub(aa), 0.8, edge).mul(smoothstep(float(0.93), float(0.93).add(aa), edge).oneMinus());
    const corner = smoothstep(float(0.42).sub(aa), 0.42, near), beat = sin(time.mul(6)).mul(0.15).add(0.85);
    material.outputNode = vec4(mix(ink('#fff6dc'), ink('#d2392b'), this.targetTone), max(ring.mul(corner), smoothstep(0.1, 0.13, edge).oneMinus()).mul(beat));
    return material;
  }

  setQuality(quality: Quality): void {
    const next = presets[quality], old = this.terrain ? presets[this.quality] : null;
    this.quality = quality;
    if (!old || old.waterDetail !== next.waterDetail) {
      if (this.terrain) { this.scene.remove(this.terrain.group); this.terrain.dispose(); }
      this.terrain = new Terrain(next.waterDetail);
      this.scene.add(this.terrain.group);
      if (this.map) { this.terrain.setMap(this.map); for (const side of SIDES) this.terrain.cells[side].reset(this.map, this.open(side)); }
    }
    this.sun.castShadow = this.renderer.shadowMap.enabled = next.shadowMap > 0;
    if (next.shadowMap && this.sun.shadow.mapSize.x !== next.shadowMap) {
      this.sun.shadow.mapSize.set(next.shadowMap, next.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.shadowAge = 0;
    this.resize();
  }

  resize(): void {
    const canvas = this.renderer.domElement, width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, presets[this.quality].maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.rig.resize(width, height);
  }

  /** Yangi jang: xarita va ikkala taxta */
  setBattle(map: SeaMap, boards: Record<Side, Board>): void {
    this.tasks = [];
    this.back = null;
    this.boards = boards;
    if (this.map !== map) {
      this.map = map;
      this.terrain.setMap(map);
      this.room.setMap(map);
      this.rig.setMap(map);
      if (this.scenery) { this.solid.remove(this.scenery.group); this.scene.remove(this.scenery.signs.mesh); this.scenery.dispose(); }
      this.scenery = new Scenery(this.models, this.material, this.glyphs, map);
      this.solid.add(this.scenery.group);
      this.scene.add(this.scenery.signs.mesh);
      const reach = map.width + 3.2, cam = this.sun.shadow.camera;
      cam.left = -reach; cam.right = reach; cam.top = map.height * 0.92; cam.bottom = -map.height * 0.92;
      cam.updateProjectionMatrix();
    }
    this.fleets.set(map, boards);
    this.marks.clear(map);
    this.sparks.ball(null);
    for (const side of SIDES) { this.terrain.cells[side].reset(map, this.open(side)); this.marks.sync(side, boards[side], true); }
    this.aim(null);
    this.shadowAge = 0;
  }

  /** Taxtaga yangi bilingan kemalar qo'shildi (onlayn jang) */
  addShips(): void { this.fleets.grow(this.boards); }

  /** Yashirin narsalarning shaderlari ham oldindan tayyorlanadi: birinchi o'q yoki Kino'da kadr tushib qolmaydi */
  async warmUp(): Promise<void> {
    this.rig.tick(0);
    const hidden: Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    await this.renderer.compileAsync(this.scene, this.rig.camera);
    this.renderer.render(this.scene, this.rig.camera);
    for (const o of hidden) o.visible = false;
  }

  /** Joylashtirishda sudralayotgan kema (`cells` — uning kataklari) */
  hold(index: number, cells: readonly number[], bad: boolean): void {
    const { map } = this, a = cells[0], b = cells[cells.length - 1];
    this.fleets.hold(index, (cellX(map, 'mine', a) + cellX(map, 'mine', b)) / 2, (cellZ(map, a) + cellZ(map, b)) / 2, b - a >= map.width, bad);
    this.shadowAge = 0;
  }

  /** Kataklarni bitta rang bilan, har birini o'z kuchida bo'yaydi: xavf xaritasi */
  shade(side: Side, cells: ReadonlyMap<number, number>, hex: string): void { this.terrain.cells[side].highlight(cells, hex); }

  /** Jang tugadi: butun taxta suvga to'ladi (raqibniki) yoki quriydi (meniki) */
  async drown(side: Side, from: number): Promise<void> {
    const { map } = this, row = (c: number) => Math.floor(c / map.width), away = (c: number) => Math.hypot((c % map.width) - (from % map.width), row(c) - row(from));
    const all = Uint8Array.from(map.level, (l) => (l < 0 ? 0 : 1)), arrive = Float32Array.from(all, (_, c) => (this.calm ? 0 : away(c) * 0.16));
    await this.run(this.terrain.cells[side].flow(all, arrive));
  }

  /** Animatsiya vaqtiga bog'langan kutish: varaq yashirin bo'lsa, jang ham to'xtab turadi */
  pause(sec: number): Promise<void> { return this.run(sec); }

  showAll(on: boolean): void { this.fleets.showAll(on); this.shadowAge = 0; }
  setView(view: View): void { this.back = null; if (this.calm) this.rig.jump(view); else this.rig.setView(view); }

  /** O'zi yoqilgan Kino'ni tugatib, oldingi ko'rinishga qaytadi. Kino ketmayotgan bo'lsa — false */
  endFilm(): boolean {
    const { back } = this;
    this.back = null;
    if (!back || this.rig.view !== 'kino') return false;
    this.rig.setView(back);
    for (const task of this.tasks) task.sec = Math.min(task.sec, task.t + config.view.morphSec); // qolgan kutish ham qisqaradi
    return true;
  }

  /** Ekranda ochiq turadigan kataklar: raqib taxtasida suv, o'zimnikida qurigan joy */
  private open(side: Side): Uint8Array {
    const { water, hit } = this.boards[side];
    return Uint8Array.from(water, (w, i) => (w || (side === 'foe' ? hit[i] > 0 : hit[i] === 2) ? 1 : 0));
  }

  /** Nishon va relyef yordamchisi: suv yetishi mumkin bo'lgan qo'shnilar suv rangida, buy sanaydiganlari sariq yorishadi */
  aim(at: { side: Side; cell: number } | null, helper = true): void {
    const { target, map } = this;
    if (helper) for (const side of SIDES) {
      const lit = new Map<number, number>(), board = this.boards[side], counting = !!at && board.buoy[at.cell] > 0;
      if (at?.side === side && map.level[at.cell] >= 0 && (counting || board.isClosed(at.cell))) {
        for (const j of map.reach[at.cell]) if (board.isClosed(j)) lit.set(j, 0.6);
      }
      this.terrain.cells[side].highlight(lit, counting ? '#ffd24a' : side === 'foe' ? '#5fc6d6' : '#f0cf93');
    }
    target.visible = !!at;
    if (!at) return;
    this.targetTone.value = this.boards[at.side].isClosed(at.cell) ? 1 : 0;
    target.position.set(cellX(map, at.side, at.cell), 0, cellZ(map, at.cell));
    target.userData.height = at.side === 'mine' ? SEA : groundY(map, at.cell);
  }

  private run(sec: number, step: (k: number) => void = () => {}): Promise<void> {
    return new Promise((done) => this.tasks.push({ t: 0, sec: this.calm ? 0.01 : sec, step, done }));
  }

  /**
   * Bitta o'q: suv to'pi uchadi, natija ochiladi (`landed`), suv yoyiladi. Natija tayyor bo'lganda taxta holati o'zgargan bo'ladi.
   * Onlaynda natija — va'da: to'p darhol uchadi, javob esa shu orada yetib keladi.
   */
  async fire(side: Side, cell: number, outcome: Outcome | Promise<Outcome>, film: boolean, landed: () => void = () => {}): Promise<void> {
    const { map, boards, terrain, sparks, marks } = this, board = boards[side], x = cellX(map, side, cell), z = cellZ(map, cell);
    const floor = side === 'mine' ? SEA : groundY(map, cell), alive = boards.mine.ships.filter((s) => !s.sunk), from = alive[cell % Math.max(1, alive.length)]?.place.cells[0];
    // O'q o'z kemamdan chiqadi; raqibniki esa osmondan keladi, aks holda kemasi joyini oshkor qilardi
    const start = side === 'foe' && from !== undefined ? [cellX(map, 'mine', from), SEA + 0.5, cellZ(map, from)] : [x + 7, 6.5, z - 5];
    const peak = 2.6 + Math.abs(x - start[0]) * 0.12, flight = animation.shotSec * 0.72;
    this.rig.lookAtEvent(x, floor, z);
    const [{ result, flow }] = await Promise.all([outcome, this.run(flight, (k) => {
      const y = lerp(start[1], floor + 0.1, k) + (side === 'foe' ? peak * 4 * k * (1 - k) : 0);
      sparks.ball([lerp(start[0], x, k), y, lerp(start[2], z, k)]);
    })]);
    sparks.ball(null);
    landed();

    const amount = presets[this.quality].particles, sunk = result === 'sunk', ship = board.ships[board.shipAt[cell]];
    sparks.burst('water', x, floor + 0.15, z, Math.round((result === 'miss' ? 26 : 14) * amount));
    if (result !== 'miss') sparks.burst('sand', x, floor + 0.15, z, Math.round(24 * amount), 0.9);
    if (sunk) {
      this.fleets.sink(side, board.ships.indexOf(ship));
      for (const c of ship.place.cells) sparks.burst('sand', cellX(map, side, c), floor + 0.2, cellZ(map, c), Math.round(14 * amount), 1.15);
    }
    marks.sync(side, board);
    // Cho'kkan kema atrofi o'q tekkan joydan boshlab ochiladi, tegish belgisi esa darhol
    const away = (c: number) => Math.hypot((c % map.width) - (cell % map.width), Math.floor(c / map.width) - Math.floor(cell / map.width));
    const flood = terrain.cells[side].flow(this.open(side), this.calm ? new Float32Array(map.size) : arrivalTimes(map.size, flow, (c) => (sunk ? 0.12 + away(c) * 0.1 : 0)));
    const long = sunk ? (ship.place.length > 1 ? animation.sunkSec : animation.sunkKaterSec) : animation.shotSec - flight + (result === 'hit' ? animation.hitExtraSec : 0);
    if (film && sunk && ship.place.length > 1 && this.rig.view !== 'kino' && !this.calm) {
      const cells = ship.place.cells, a = cells[0], b = cells[cells.length - 1];
      this.rig.lookAtEvent((cellX(map, side, a) + cellX(map, side, b)) / 2, floor, (cellZ(map, a) + cellZ(map, b)) / 2);
      this.back = this.rig.view;
      this.rig.setView('kino');
      await this.run(Math.max(long, flood) + config.view.morphSec);
      this.endFilm();
    } else await this.run(Math.max(long, flood));
  }

  tick(dt: number): void {
    time.value += dt;
    for (const task of [...this.tasks]) {
      task.t += dt;
      task.step(clamp(task.t / task.sec));
      if (task.t >= task.sec) { this.tasks.splice(this.tasks.indexOf(task), 1); task.done(); }
    }
    this.rig.tick(dt);
    this.room.tick();
    this.solid.scale.y = Math.max(0.002, relief.value);
    this.solid.position.y = 0.02 * paper.value;
    this.scenery?.tick();
    const flowing = this.terrain.busy;
    this.terrain.tick(dt);
    const sailing = this.fleets.tick(dt);
    this.marks.setSize(clamp(18 / (0.34 * Math.max(1, this.rig.cellPixels())), 1, 1.5));
    const marking = this.marks.tick(dt), sparking = this.sparks.tick(dt);
    this.target.position.y = ((this.target.userData.height as number | undefined) ?? 0) * relief.value + 0.03;
    // Soya faqat biror narsa o'zgarganda qayta chiziladi; suzayotgan kemalar uchun har 6-kadrda
    this.shadowAge = flowing || sailing || marking || sparking || this.rig.moving || this.tasks.length ? 0 : this.shadowAge + 1;
    if (this.sun.castShadow && relief.value > 0 && (this.shadowAge < 3 || this.shadowAge % 6 === 0)) this.sun.shadow.needsUpdate = true;
    this.renderer.render(this.scene, this.rig.camera);
  }
}
