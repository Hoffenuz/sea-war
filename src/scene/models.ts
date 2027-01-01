// Blender modellari: bitta GLB, bitta material, ranglari uchlarda. Hammasi InstancedMesh bo'lib chiziladi.
import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type Matrix4, type Mesh, MeshStandardNodeMaterial, type NodeMaterial, Object3D,
} from 'three/webgpu';
import { attribute, dot, float, mix, normalLocal, positionWorld, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type V2, finish, ink, lin, noiseAt } from './shared.ts';

export type ModelName = 'kema_flagman' | 'kema_kreyser' | 'kema_korvet' | 'kema_kater' | 'korvet_sonar_burish' | 'belgi_buy' | 'belgi_tegish'
  | 'manzara_mayoq' | 'manzara_qoya' | 'manzara_qamish' | 'manzara_saksovul' | 'buyum_chiroq' | 'buyum_chiroq_shisha' | 'buyum_kompas' | 'buyum_durbin';
export type Models = Record<ModelName, BufferGeometry>;

export async function loadModels(url: string): Promise<Models> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), out = {} as Models;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    // Siqilgan sonlar oddiy songa ochiladi: ikkala grafika tizimida ham bir xil ishlaydi
    const geometry = new BufferGeometry(), source = mesh.geometry;
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 4]] as const) {
      const from = source.getAttribute(name), data = new Float32Array(from.count * size);
      for (let i = 0; i < from.count; i++) for (let k = 0; k < size; k++) data[i * size + k] = from.getComponent(i, k);
      geometry.setAttribute(name, new BufferAttribute(data, size));
    }
    geometry.setIndex(source.index);
    geometry.applyMatrix4(mesh.matrixWorld);
    out[mesh.name as ModelName] = geometry;
  });
  return out;
}

/** Uch rangli oddiy shakl (ramka, tayoqcha) — modellar bilan bir xil materialda chizilishi uchun */
export function paint(geometry: BufferGeometry, hex: string, gloss = 0.1): BufferGeometry {
  const c = new Color(hex), n = geometry.getAttribute('position').count, data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b, gloss], i * 4);
  geometry.deleteAttribute('uv');
  geometry.setAttribute('color', new BufferAttribute(data, 4));
  return geometry;
}

/**
 * Hamma model uchun bitta material. `state`: x — zang (0–1), y — qum ostida ko'rinishi (0–1).
 * Qog'oz ko'rinishida ranglar uch bo'yoqqa tushadi: siyoh, sarg'ish va oq.
 */
export function modelMaterial(instanced = true): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ metalness: 0 });
  const color = varying(attribute('color', 'vec4')), state: V2 = instanced ? varying(attribute('state', 'vec2')) : vec2(0);
  const spots = noiseAt(positionWorld.xz.add(positionWorld.y.mul(0.7)).mul(0.35)), rust = mix(lin('#5e2a14'), lin('#b8642f'), smoothstep(0.25, 0.75, spots.g));
  material.colorNode = mix(mix(color.rgb.mul(spots.r.mul(0.24).add(0.88)), rust, state.x.mul(0.94)), lin('#d9a566'), state.y);
  material.roughnessNode = mix(float(0.92), float(0.28), color.a.mul(state.x.oneMinus()).mul(state.y.oneMinus()));
  const luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722)), up = smoothstep(0.1, 0.5, varying(normalLocal.y));
  let flat = mix(ink('#23456e'), ink('#e3cf9c'), smoothstep(0.1, 0.22, luma));
  flat = mix(flat, ink('#fbf6ea'), smoothstep(0.45, 0.65, luma));
  flat = mix(ink('#1d2b3f'), flat, up.mul(0.55).add(0.45));
  material.outputNode = finish(mix(flat, mix(ink('#7a3322'), ink('#a5523a'), smoothstep(0.03, 0.2, luma)), state.x));
  return material;
}

const dummy = new Object3D();

/** Bitta modelning ko'p nusxasi: har kadr hammasini emas, faqat o'zgarganini yozish mumkin */
export class Crowd {
  readonly mesh: InstancedMesh;
  private readonly state: InstancedBufferAttribute;

  constructor(geometry: BufferGeometry, material: NodeMaterial, capacity: number) {
    const own = geometry.clone();
    this.state = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.state.setUsage(DynamicDrawUsage);
    own.setAttribute('state', this.state);
    this.mesh = new InstancedMesh(own, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    for (let i = 0; i < capacity; i++) this.hide(i);
  }

  /** Qaytadi: qo'yilgan joyi. Umumiy obyekt, keyingi chaqiruvgacha yaroqli */
  put(i: number, x: number, y: number, z: number, yaw = 0, scale = 1, roll = 0, pitch = 0): Matrix4 {
    dummy.position.set(x, y, z);
    dummy.rotation.set(roll, yaw, pitch, 'YXZ');
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    this.set(i, dummy.matrix);
    return dummy.matrix;
  }

  set(i: number, at: Matrix4): void {
    this.mesh.setMatrixAt(i, at);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  hide(i: number): void { this.put(i, 0, -50, 0, 0, 0.0001); }

  look(i: number, rust: number, sand = 0): void {
    this.state.setXY(i, rust, sand);
    this.state.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
