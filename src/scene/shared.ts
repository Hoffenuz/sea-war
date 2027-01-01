// Hamma material uchun umumiy qiymatlar va yakuniy rang.
// Uchala ko'rinish shu yerdagi uchta sondan chiqadi: relyef, qog'oz, kino.
import { Color, type Node } from 'three/webgpu';
import {
  Fn, abs, acesFilmicToneMapping, float, floor, fract, fwidth, max, mix, output, renderGroup, sRGBTransferOETF, sin, smoothstep,
  texture, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { noiseTexture } from './textures.ts';

export type F = Node<'float'>;
export type V2 = Node<'vec2'>;
export type V3 = Node<'vec3'>;
export type V4 = Node<'vec4'>;

const shared = (value: number) => uniform(value).setGroup(renderGroup);
/** 0 — tekis xarita, 1 — to'liq relyef */
export const relief = shared(1);
/** 0 — hajmli tasvir, 1 — qog'oz va siyoh */
export const paper = shared(0);
/** 0 — kapitan stoli, 1 — cho'l va osmon */
export const kino = shared(0);
export const time = shared(0);
const EXPOSURE = 0.92;

/** Yorug'lik hisobiga kiradigan rang (chiziqli) */
export const lin = (hex: string): V3 => { const c = new Color(hex); return vec3(c.r, c.g, c.b); };
/** Ekranga borligicha chiqadigan rang: qog'oz ko'rinishi va yozuvlar */
export const ink = (hex: string): V3 => { const c = new Color(hex).convertLinearToSRGB(); return vec3(c.r, c.g, c.b); };

export const toScreen = (color: V3): V3 => sRGBTransferOETF(acesFilmicToneMapping(color, float(EXPOSURE))) as V3;

/**
 * Yakuniy rang: yoritilgan 3D rang va tekis «qog'oz» rang aralashmasi.
 * Ton moslash shu yerda qilinadi: shunda telefonda qo'shimcha to'liq ekranli bosqich kerak bo'lmaydi.
 */
export const finish = (flat: V3, tint?: (color: V3) => V3): V4 => Fn(() => {
  const color = mix(toScreen(output.rgb), flat, paper);
  return vec4(tint ? tint(color) : color, output.a);
})();

const noise = noiseTexture();
/** r — yirik dog'lar, g — mayda dona, b va a — to'lqin og'ishi (0,5 — tekis) */
export const noiseAt = (at: V2): V4 => texture(noise, at);

export const unit = (a: F): F => a.clamp(0, 1);
export const fall = (from: number, to: number, x: F): F => smoothstep(from, to, x).oneMinus();

/** Butun sonli chiziqlardan iborat to'r: chiziqda 1, orasida 0 */
export const gridLines = (at: V2, width: number): F => {
  const d = abs(fract(at.add(0.5)).sub(0.5)), aa = fwidth(at);
  const line = smoothstep(vec2(width / 2), aa.add(width / 2), d).oneMinus();
  return max(line.x, line.y).mul(unit(float(0.25).div(max(aa.x, aa.y)))); // juda uzoqda chiziqlar qo'shilib ketmasin
};

/** O'z dengizining to'lqini. Kemalar ham shu bo'yicha tebranadi: `waveAt` bilan bir xil bo'lishi shart */
export const waveNode = (p: V2): F => sin(p.x.mul(1.7).add(time.mul(1.1))).add(sin(p.y.mul(2.1).sub(time.mul(0.9)).add(p.x.mul(0.6)))).mul(0.014);
export const waveAt = (x: number, z: number): number => 0.014 * (Math.sin(x * 1.7 + time.value * 1.1) + Math.sin(z * 2.1 - time.value * 0.9 + x * 0.6));

/** Glif atlasidagi (8 ustun, 4 qator) belgining tekstura nuqtasi; uv chap pastdan boshlanadi */
export const glyphUv = (index: F, uv: V2): V2 => {
  const i = floor(index.add(0.5)), row = floor(i.div(8)); // uchdan kelgan son 15,9999 bo'lib qolishi mumkin
  return vec2(i.sub(row.mul(8)).add(uv.x).div(8), row.add(uv.y.oneMinus()).div(4));
};
