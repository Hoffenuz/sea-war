// Taxtalar atrofi: kapitan stoli, eski xarita, yog'och ramkalar, chiroq; Kino'da — cho'l va osmon.
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  MeshBasicNodeMaterial, MeshLambertNodeMaterial, PlaneGeometry, SphereGeometry, type Texture,
} from 'three/webgpu';
import { attribute, dot, exp, float, floor, fract, length, mix, normalWorld, output, positionGeometry, positionWorld, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SeaMap } from '../core/map.ts';
import { createRandom } from '../core/rng.ts';
import { FRAME, SIDES, TABLE, boardX } from './layout.ts';
import { type Models, modelMaterial, paint } from './models.ts';
import { type F, type V3, finish, glyphUv, ink, kino, lin, noiseAt, paper, toScreen } from './shared.ts';
import { SHEET, glyph, sheetTexture } from './textures.ts';

const LAMP = { x: 0, z: -10.2 };
const TITLES = { mine: 'MENING DENGIZIM', foe: 'SAROB DENGIZI' };

const at = positionWorld.xz;
/** Chiroqning stolga tushgan iliq nuri */
const glow = (): F => { const d = at.sub(vec2(LAMP.x, LAMP.z)); return exp(dot(d, d).mul(-0.035)); };
const dunes = (): V3 => {
  const big = noiseAt(at.mul(0.012)), small = noiseAt(vec2(at.x.mul(0.05), at.y.mul(0.16)));
  return mix(lin('#c08f58'), lin('#e2b981'), big.r.mul(0.65).add(small.r.mul(0.35)));
};
/** Qog'ozning o'zi: sarg'aygan, dog'li */
const parchment = (): V3 => mix(ink('#e0cb9f'), ink('#ecdcb8'), noiseAt(at.mul(0.045)).r).mul(noiseAt(at.mul(0.31)).g.mul(0.05).add(0.97));
/** Kino'da yer ufqqa borib osmonga singadi */
const haze = (color: V3): V3 => mix(color, mix(color, ink('#f6d9a8'), smoothstep(16, 190, length(at))), kino);

function tableMaterial(): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial(), row = at.y.div(2.3), plank = floor(row), seam = smoothstep(0, 0.035, fract(row));
  const grain = noiseAt(vec2(at.x.mul(0.022).add(plank.mul(0.37)), at.y.mul(0.31))), tint = fract(plank.mul(0.618)).mul(0.24).add(0.84);
  const wood = mix(lin('#2a1a11'), lin('#59402c'), grain.r.mul(0.7).add(grain.g.mul(0.3))).mul(tint).mul(seam.mul(0.55).add(0.45));
  material.colorNode = mix(wood, dunes(), kino);
  material.emissiveNode = wood.mul(lin('#ffd2a0')).mul(glow()).mul(kino.oneMinus()).mul(1.1);
  material.outputNode = finish(parchment().mul(0.985), haze);
  return material;
}

function sheetMaterial(lines: Texture): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial(), p = positionGeometry.xz.div(vec2(SHEET.width, SHEET.depth)).add(0.5), line = texture(lines, p).r;
  const stain = noiseAt(at.mul(0.06)), base = mix(lin('#d3ba8b'), lin('#ead9b5'), smoothstep(0.1, 0.6, stain.r)).mul(noiseAt(at.mul(0.4)).g.mul(0.1).add(0.93));
  material.colorNode = mix(mix(base, lin('#1d2b3f'), line.mul(0.88)), dunes(), kino);
  material.emissiveNode = base.mul(lin('#ffc27a')).mul(glow()).mul(kino.oneMinus()).mul(0.5);
  material.outputNode = finish(mix(parchment(), ink('#1d2b3f'), line), haze);
  return material;
}

/** Cheti yirtilgan qog'oz */
function sheetGeometry(): BufferGeometry {
  const random = createRandom(7), nx = 60, nz = 6, w = SHEET.width, d = SHEET.depth, position: number[] = [], index: number[] = [];
  for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) {
    const tx = r === 0 || r === nz ? 0 : random() * 0.24, tz = r === 0 || r === nz ? random() * 0.22 : 0;
    const x = (c / nx - 0.5) * w + (c === 0 ? tx : c === nx ? -tx : 0), z = (r / nz - 0.5) * d + (r === 0 ? tz : -tz);
    position.push(x, 0, z);
    if (r < nz && c < nx) { const a = r * (nx + 1) + c; index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  geometry.setIndex(index);
  return geometry;
}

function frames(map: SeaMap): BufferGeometry {
  const parts: BufferGeometry[] = [], t = FRAME, hw = map.width / 2 + t / 2, hh = map.height / 2 + t / 2, bottom = TABLE, top = 0.04, y = (top + bottom) / 2, tall = top - bottom;
  for (const side of SIDES) {
    const x0 = boardX(side, map.width), bar = (x: number, z: number, w: number, d: number) => parts.push(paint(new BoxGeometry(w, tall, d).translate(x0 + x, y, z), '#7a4f30', 0.35));
    bar(0, -hh, map.width + 2 * t, t);
    bar(0, hh, map.width + 2 * t, t);
    bar(-hw, 0, t, map.height);
    bar(hw, 0, t, map.height);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new BoxGeometry(t * 1.3, tall + 0.05, t * 1.3).translate(x0 + sx * hw, y + 0.035, sz * hh), '#b98a3c', 0.85));
  }
  return mergeGeometries(parts);
}

/** Qator va ustun yozuvlari: Maket'da ramka ustida, Xarita'da qog'oz hoshiyasida */
function labels(map: SeaMap, glyphs: Texture): Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial> {
  const spots: number[] = [], out: number[] = [], edge = FRAME / 2;
  for (const side of SIDES) {
    const x0 = boardX(side, map.width), w = map.width / 2, h = map.height / 2;
    for (let c = 0; c < map.width; c++) { spots.push(x0 - w + c + 0.5, -h - edge, glyph('ABCDEFGHIJ'[c]), 0.42); out.push(0, -1); }
    for (let r = 0; r < map.height; r++) { spots.push(x0 - w - edge, -h + r + 0.5, glyph(String(r + 1)), 0.42); out.push(-1, 0); }
  }
  const quad = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('uv', quad.getAttribute('uv'));
  geometry.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 4));
  geometry.setAttribute('away', new InstancedBufferAttribute(new Float32Array(out), 2));
  geometry.instanceCount = spots.length / 4;
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), spot = attribute('spot', 'vec4'), away = attribute('away', 'vec2');
  const size = spot.w, place = spot.xy.add(away.mul(paper.mul(0.16)));
  material.positionNode = vec3(place.x.add(positionGeometry.x.mul(size)), mix(float(0.07), float(TABLE + 0.03), paper), place.y.sub(positionGeometry.y.mul(size)));
  const mark = texture(glyphs, glyphUv(varying(spot.z), uv())).r;
  material.outputNode = vec4(mix(ink('#f3e6c8'), ink('#1d2b3f'), paper), mark.mul(kino.oneMinus()));
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export class Room {
  readonly group = new Group();
  private readonly frame: Mesh<BufferGeometry, ReturnType<typeof modelMaterial>>;
  private readonly things = new Group();
  private readonly sheet: Mesh<BufferGeometry, MeshLambertNodeMaterial>;
  private readonly sky: Mesh<SphereGeometry, MeshBasicNodeMaterial>;
  private readonly glyphs: Texture;
  /** Eski xarita siyohining aniqligi: bir birlikka necha nuqta */
  private readonly pixels: number;
  private label: ReturnType<typeof labels> | null = null;
  private lines: Texture | null = null;

  constructor(models: Models, glyphs: Texture, pixels: number) {
    this.glyphs = glyphs;
    this.pixels = pixels;
    const solid = modelMaterial(false), table = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), tableMaterial());
    table.position.y = TABLE - 0.02;
    table.receiveShadow = true;
    this.frame = new Mesh(new BufferGeometry(), solid);
    this.frame.castShadow = this.frame.receiveShadow = true;
    this.sheet = new Mesh(sheetGeometry(), new MeshLambertNodeMaterial());
    this.sheet.position.y = TABLE;
    this.sheet.receiveShadow = true;

    const roll = (x: number, z: number, long: number, turn: number) => paint(new CylinderGeometry(0.33, 0.33, long, 20).rotateZ(Math.PI / 2).rotateY(turn).translate(x, TABLE + 0.33, z), '#dcc79c', 0);
    const lamp = models.buyum_chiroq.clone().translate(LAMP.x, TABLE, LAMP.z);
    const rolls = new Mesh(mergeGeometries([roll(-8.7, -10.3, 6.4, 0.05), roll(9.2, -10.2, 5.6, -0.07)]), solid), brass = new Mesh(lamp, solid);
    const tools = new Mesh(mergeGeometries([models.buyum_kompas.clone().rotateY(0.5).translate(-3.1, TABLE, -9.7), models.buyum_durbin.clone().rotateY(0.28).translate(4.0, TABLE, -9.9)]), solid);
    tools.castShadow = tools.receiveShadow = true;
    const glass = new MeshBasicNodeMaterial(), upright = positionWorld.y.sub(TABLE);
    glass.outputNode = vec4(toScreen(mix(lin('#ff9a3c'), lin('#ffe9bd'), smoothstep(0.9, 1.9, upright)).mul(1.5)), 1);
    const flame = new Mesh(models.buyum_chiroq_shisha.clone().translate(LAMP.x, TABLE, LAMP.z), glass);
    rolls.castShadow = brass.castShadow = rolls.receiveShadow = true;
    this.things.add(rolls, brass, tools, flame);

    const air = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false }), up = normalWorld.y.negate();
    air.outputNode = vec4(mix(mix(ink('#f6d9a8'), ink('#cfe0dd'), smoothstep(0, 0.14, up)), ink('#4f93b5'), smoothstep(0.1, 0.6, up)), output.a);
    this.sky = new Mesh(new SphereGeometry(420, 24, 16), air);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.group.add(table, this.sheet, this.frame, this.things, this.sky);
  }

  setMap(map: SeaMap): void {
    this.frame.geometry.dispose();
    this.frame.geometry = frames(map);
    this.lines?.dispose();
    this.lines = sheetTexture(SIDES.map((side) => ({ x: boardX(side, map.width), width: map.width, height: map.height, title: TITLES[side] })), this.pixels);
    this.sheet.material.dispose();
    this.sheet.material = sheetMaterial(this.lines);
    if (this.label) {
      this.group.remove(this.label);
      this.label.geometry.dispose();
      this.label.material.dispose();
    }
    this.label = labels(map, this.glyphs);
    this.group.add(this.label);
  }

  /** Ramkalar Xarita va Kino'da stol ostiga tushadi, narsalar yashirinadi */
  tick(): void {
    const away = Math.max(paper.value, kino.value);
    this.frame.position.y = -0.75 * away;
    this.frame.visible = away < 0.995;
    this.things.position.y = -3.6 * away;
    this.things.visible = away < 0.995;
    this.sky.visible = kino.value > 0.005;
    if (this.label) this.label.visible = kino.value < 0.995;
  }

  dispose(): void {
    this.group.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as MeshBasicNodeMaterial).dispose();
    });
    this.lines?.dispose();
  }
}
