// Xarita: relyef, qo'shnilar, kema sig'adigan joylar va torpeda yo'llari.
// Chuqurlik: 0 = chuqur, 1 = o'rta, 2 = sayoz, -1 = qoya. Ta'rifi: docs/02-qoidalar.md
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { Random } from './rng.ts';

export type MapName = keyof typeof config.maps;
export const ROCK = -1;

export interface Placement {
  readonly length: number;
  readonly cells: readonly number[];
  /** Kema atrofidagi kataklar: boshqa kema turolmaydi, cho'kkanda ochiladi */
  readonly halo: readonly number[];
  readonly level: number;
  /** Kemani "ko'radigan" kataklar: [katak, qaysi bo'laklarini ko'radi (bit niqobi)] */
  readonly seen: readonly (readonly [number, number])[];
  /** Ikki qo'shni bo'lak raqami farqi: 1 — yotiq, eni — tik, 0 — kater */
  readonly step: number;
}

export interface SeaMap {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  readonly level: Int8Array;
  /** Sakkiz qo'shni (qoyasiz) */
  readonly around: readonly (readonly number[])[];
  /** Suv yetadigan qo'shnilar: teng yoki chuqurroq */
  readonly reach: readonly (readonly number[])[];
  /** Shu katakni "ko'radigan" qo'shnilar: teng yoki balandroq */
  readonly seenBy: readonly (readonly number[])[];
  /** placements[L] — L katakli kema sig'adigan hamma joy */
  readonly placements: readonly (readonly Placement[])[];
  readonly torpedoLines: readonly (readonly number[])[];
}

export function createMap(rows: readonly string[], maxLength = 4): SeaMap {
  const height = rows.length, width = rows[0].length, size = height * width;
  const level = Int8Array.from([...rows.join('')], (ch) => (ch === '#' ? ROCK : Number(ch)));

  const around = Array.from({ length: size }, (_, i) => {
    const r = Math.floor(i / width), c = i % width, out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if ((dr || dc) && rr >= 0 && cc >= 0 && rr < height && cc < width && level[rr * width + cc] >= 0) out.push(rr * width + cc);
    }
    return out;
  });
  const reach = around.map((list, i) => (level[i] < 0 ? [] : list.filter((j) => level[j] <= level[i])));
  const seenBy = around.map((list, i) => (level[i] < 0 ? [] : list.filter((j) => level[j] >= level[i])));

  const placements: Placement[][] = [[]];
  for (let length = 1; length <= maxLength; length++) {
    const list: Placement[] = [];
    for (let i = 0; i < size; i++) for (const [dr, dc] of length === 1 ? [[0, 1]] : [[0, 1], [1, 0]]) {
      const r = Math.floor(i / width), c = i % width;
      if (r + dr * (length - 1) >= height || c + dc * (length - 1) >= width) continue;
      const cells = Array.from({ length }, (_, k) => (r + dr * k) * width + c + dc * k);
      if (cells.some((x) => level[x] < 0 || level[x] !== level[cells[0]])) continue; // kema bir xil chuqurlikda turadi
      const own = new Set(cells), halo = new Set<number>(), seen = new Map<number, number>();
      cells.forEach((x, k) => {
        for (const j of around[x]) if (!own.has(j)) halo.add(j);
        for (const d of seenBy[x]) if (!own.has(d)) seen.set(d, (seen.get(d) ?? 0) | (1 << k));
      });
      list.push({ length, cells, halo: [...halo], seen: [...seen], level: level[cells[0]], step: length > 1 ? cells[1] - cells[0] : 0 });
    }
    placements.push(list);
  }

  // Torpeda chetdan boshlaydi, qoyada yoki yuqoriga pog'onada tugaydi
  const torpedoLines: number[][] = [];
  const walk = (r: number, c: number, dr: number, dc: number) => {
    const line: number[] = [];
    for (let prev = 9; r >= 0 && c >= 0 && r < height && c < width; r += dr, c += dc) {
      const i = r * width + c;
      if (level[i] < 0 || level[i] > prev) break;
      prev = level[i];
      line.push(i);
    }
    if (line.length) torpedoLines.push(line);
  };
  for (let k = 0; k < width; k++) { walk(0, k, 1, 0); walk(height - 1, k, -1, 0); }
  for (let k = 0; k < height; k++) { walk(k, 0, 0, 1); walk(k, width - 1, 0, -1); }

  return { width, height, size, level, around, reach, seenBy, placements, torpedoLines };
}

/** Katak nomi: A1 … J10 */
export const cellName = (map: SeaMap, cell: number): string => 'ABCDEFGHIJ'[cell % map.width] + (Math.floor(cell / map.width) + 1);

const cache = new Map<MapName, SeaMap>();
export function mapByName(name: MapName): SeaMap {
  let map = cache.get(name);
  if (!map) cache.set(name, (map = createMap(config.maps[name])));
  return map;
}

export type PlaceProblem = 'chet' | 'qoya' | 'pogona' | 'tegib';

/** Kema shu kataklarda turolmasa — sababi. `others` — qolgan kemalar */
export function placeProblem(map: SeaMap, cells: readonly number[], others: readonly Placement[]): PlaceProblem | null {
  if (cells.some((c) => c < 0 || c >= map.size)) return 'chet';
  if (cells.some((c) => map.level[c] === ROCK)) return 'qoya';
  if (cells.some((c) => map.level[c] !== map.level[cells[0]])) return 'pogona';
  if (!findPlacement(map, cells)) return 'chet';
  return others.some((o) => cells.some((c) => o.cells.includes(c) || o.halo.includes(c))) ? 'tegib' : null;
}

export const findPlacement = (map: SeaMap, cells: readonly number[]): Placement | undefined =>
  map.placements[cells.length]?.find((p) => p.cells.length === cells.length && p.cells.every((c, i) => c === cells[i]));

/** Begona joydan (tarmoq, saqlangan jang) kelgan flotni tekshirib o'qiydi; qoidaga mos bo'lmasa null */
export function readFleet(map: SeaMap, lengths: readonly number[], fleet: readonly (readonly number[])[]): Placement[] | null {
  const out: Placement[] = [], sizes = fleet.map((s) => s.length).sort().join();
  if (sizes !== [...lengths].sort().join()) return null;
  for (const cells of fleet) {
    const place = findPlacement(map, cells);
    if (!place || placeProblem(map, cells, out)) return null;
    out.push(place);
  }
  return out;
}

/** Flotni qoidaga mos tasodifiy joylaydi; sig'masa null qaytaradi */
export function randomFleet(map: SeaMap, fleet: readonly number[], random: Random, tries = 400): Placement[] | null {
  for (let t = 0; t < tries; t++) {
    const blocked = new Uint8Array(map.size), out: Placement[] = [];
    for (const length of fleet) {
      const free = map.placements[length].filter((p) => p.cells.every((c) => !blocked[c]));
      if (!free.length) break;
      const p = free[Math.floor(random() * free.length)];
      out.push(p);
      for (const c of p.cells) blocked[c] = 1;
      for (const c of p.halo) blocked[c] = 1;
    }
    if (out.length === fleet.length) return out;
  }
  return null;
}
