// Kodda chiziladigan teksturalar: shovqin, harf va raqamlar, eski xarita siyohi. Tayyor rasm fayli yo'q.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RedFormat, RepeatWrapping } from 'three/webgpu';
import { createRandom } from '../core/rng.ts';

/** Chetlari ulanadigan shovqin: r — yirik, g — mayda, b va a — balandlik og'ishi */
export function noiseTexture(size = 256): DataTexture {
  const random = createRandom(20260);
  const layer = (start: number, octaves: number) => {
    const out = new Float32Array(size * size);
    for (let o = 0, cells = start, amp = 0.5; o < octaves; o++, cells *= 2, amp *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, random), scale = cells / size;
      for (let y = 0; y < size; y++) {
        const gy = y * scale, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < size; x++) {
          const gx = x * scale, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), c0 = x0 % cells, c1 = (x0 + 1) % cells;
          const a = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * sx, b = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * sx;
          out[y * size + x] += amp * (a + (b - a) * sy);
        }
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const broad = layer(4, 5), fine = layer(32, 3), wave = layer(8, 4), data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = wave[y * size + ((x + 1) % size)] - wave[y * size + ((x + size - 1) % size)], dy = wave[((y + 1) % size) * size + x] - wave[((y + size - 1) % size) * size + x];
    data.set([broad[i] * 255, fine[i] * 255, 127.5 + dx * 1500, 127.5 + dy * 1500].map((v) => Math.max(0, Math.min(255, Math.round(v)))), i * 4);
  }
  const map = new DataTexture(data, size, size, RGBAFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  return filtered(map);
}

function filtered(map: DataTexture): DataTexture {
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const canvas = (width: number, height: number) => {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const g = el.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, width, height);
  g.fillStyle = g.strokeStyle = '#fff';
  return [el, g] as const;
};

/** Bitta kanal yetadi (siyoh miqdori): to'rt kanalli rasmdan to'rt baravar kam xotira oladi */
const toTexture = (el: HTMLCanvasElement) => {
  const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height), red = new Uint8Array(el.width * el.height);
  for (let i = 0; i < red.length; i++) red[i] = data[i * 4];
  const map = filtered(new DataTexture(red, el.width, el.height, RedFormat));
  map.anisotropy = 8;
  return map;
};

const FONT = '700 {}px "PT Serif", Georgia, serif';
const GLYPHS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
/** Atlasdagi o'rni. Tegish belgisi (qizil ✕) shrift bilan emas, chiziq bilan chizilgan */
export const glyph = (text: string): number => GLYPHS.indexOf(text);
export const CROSS = GLYPHS.length;
/** Qoya: eski xaritalardagi mayda shtrixlar halqasi */
export const ROCK_SIGN = CROSS + 1;

/** Oq rangda chizilgan harflar: 8 ustun, 4 qator */
export function glyphTexture(size = 128): DataTexture {
  const [el, g] = canvas(size * 8, size * 4);
  g.font = FONT.replace('{}', String(size * 0.74));
  g.textAlign = 'center';
  GLYPHS.forEach((text, i) => {
    const m = g.measureText(text), x = (i % 8 + 0.5) * size, y = (Math.floor(i / 8) + 0.5) * size;
    g.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, size * 0.9);
  });
  const x = (CROSS % 8 + 0.5) * size, y = (Math.floor(CROSS / 8) + 0.5) * size, r = size * 0.27;
  g.lineWidth = size * 0.12;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [1, -1]) { g.moveTo(x - r, y - r * s); g.quadraticCurveTo(x + r * 0.1, y - r * 0.1 * s, x + r, y + r * s); }
  g.stroke();
  const rx = (ROCK_SIGN % 8 + 0.5) * size, ry = (Math.floor(ROCK_SIGN / 8) + 0.5) * size;
  g.lineWidth = size * 0.026;
  g.beginPath();
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2, from = 0.27 + (k % 3) * 0.018, to = 0.4 + (k % 2) * 0.022;
    g.moveTo(rx + Math.cos(a) * from * size, ry + Math.sin(a) * from * size);
    g.lineTo(rx + Math.cos(a) * to * size, ry + Math.sin(a) * to * size);
  }
  g.stroke();
  return toTexture(el);
}

/** Kema nomlari, har qatorda bittadan: bortga yopishtiriladi */
export function nameTexture(names: readonly string[], row = 64): DataTexture {
  const [el, g] = canvas(row * 8, row * names.length);
  g.font = FONT.replace('{}', String(row * 0.62));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = `${row * 0.06}px`;
  names.forEach((name, i) => g.fillText(name.toUpperCase(), row * 4, row * (i + 0.54), row * 7.8));
  return toTexture(el);
}

export const SHEET = { width: 32, depth: 16.5 };

/** Stoldagi eski xarita: ramka, kenglik chiziqlari, kompas va sarlavhalar. Faqat siyoh miqdori saqlanadi */
export function sheetTexture(boards: readonly { x: number; width: number; height: number; title: string }[], pixels: number): DataTexture {
  const [el, g] = canvas(SHEET.width * pixels, SHEET.depth * pixels);
  const px = (x: number) => (x + SHEET.width / 2) * pixels, pz = (z: number) => (z + SHEET.depth / 2) * pixels;
  const rect = (x: number, z: number, w: number, d: number, line: number, alpha = 1) => {
    g.globalAlpha = alpha;
    g.lineWidth = line * pixels;
    g.strokeRect(px(x - w / 2), pz(z - d / 2), w * pixels, d * pixels);
  };
  g.globalAlpha = 0.42;
  for (let x = -14; x <= 14; x += 2) g.fillRect(px(x) - pixels * 0.0125, pz(-7.35), pixels * 0.025, 14.7 * pixels);
  for (let z = -6; z <= 6; z += 2) g.fillRect(px(-15.1), pz(z) - pixels * 0.0125, 30.2 * pixels, pixels * 0.025);
  rect(0, 0, 30.2, 14.7, 0.045);
  rect(0, 0, 29.8, 14.3, 0.018, 0.8);
  for (const { x, width, height } of boards) {
    rect(x, 0, width + 0.15, height + 0.15, 0.075);
    rect(x, 0, width + 1.05, height + 1.05, 0.028);
  }
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = FONT.replace('{}', String(0.52 * pixels));
  g.letterSpacing = `${0.02 * pixels}px`;
  for (const { x, height, title } of boards) g.fillText(title, px(x), pz(height / 2 + 1.38));
  // Kompas
  g.translate(px(0), pz(4.9));
  g.lineWidth = 0.03 * pixels;
  g.beginPath();
  g.arc(0, 0, 0.78 * pixels, 0, Math.PI * 2);
  g.stroke();
  for (const [step, long, wide] of [[Math.PI / 4, 0.6, 0.11], [0, 0.95, 0.16]]) for (let k = 0; k < 4; k++) {
    g.save();
    g.rotate(step + (k * Math.PI) / 2);
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(wide * pixels, -wide * pixels); g.lineTo(0, -long * pixels);
    g.fill();
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(-wide * pixels, -wide * pixels); g.lineTo(0, -long * pixels); g.closePath();
    g.lineWidth = 0.018 * pixels;
    g.stroke();
    g.restore();
  }
  g.font = FONT.replace('{}', String(0.34 * pixels));
  g.fillText('N', 0, -1.17 * pixels);
  return toTexture(el);
}
