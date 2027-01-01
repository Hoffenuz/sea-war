// Taxta raqib ko'zi bilan: suv, raqamlar, tegishlar. Kemalar joyi bu yerda yo'q, shuning uchun botlar aldamaydi.
import type { Board } from '../core/board.ts';
import type { SeaMap } from '../core/map.ts';
import { type PlayerView, type Sonar, sonarArea } from '../core/match.ts';

export interface Look {
  readonly map: SeaMap;
  readonly buoysOn: boolean;
  readonly water: Uint8Array;
  readonly buoy: Uint8Array;
  readonly fell: Uint8Array;
  /** 1 — tegilgan, 2 — cho'kkan */
  readonly hit: Uint8Array;
  /** numbers[katak] — shu yerdagi buy raqami */
  readonly numbers: Int8Array;
  /** afloat[L] — L katakli kemalardan nechtasi suzmoqda */
  readonly afloat: readonly number[];
  readonly sonars: readonly { cells: ReadonlySet<number>; count: number }[];
}

export const isClosed = (look: Look, c: number): boolean => look.map.level[c] >= 0 && !look.water[c] && !look.hit[c];

const areas = (map: SeaMap, sonars: readonly Sonar[]) => sonars.map(({ center, count }) => ({ cells: new Set(sonarArea(map, center)!), count }));
const tally = (lengths: readonly number[]) => { const out = [0, 0, 0, 0, 0]; for (const l of lengths) out[l]++; return out; };

/** Raqib taxtasi: faqat o'yinchi ko'rinishidagi ma'lumotdan */
export function foeLook(view: PlayerView, map: SeaMap, buoysOn: boolean): Look {
  const mask = (cells: readonly number[], value = 1, into = new Uint8Array(map.size)) => { for (const c of cells) into[c] = value; return into; };
  const { foe } = view, numbers = new Int8Array(map.size), hit = mask(foe.hit);
  for (const [c, n] of foe.buoys) numbers[c] = n;
  for (const ship of foe.sunk) mask(ship, 2, hit);
  return { map, buoysOn, water: mask(foe.water), buoy: mask(foe.buoys.map(([c]) => c)), fell: mask(foe.fell), hit, numbers, afloat: tally(foe.afloat), sonars: areas(map, view.sonars) };
}

/** O'z taxtam raqibga qanday ko'rinadi: himoya harakatini tanlash uchun */
export function ownLook(board: Board, centers: readonly number[]): Look {
  const { map } = board, numbers = new Int8Array(map.size);
  board.buoy.forEach((b, c) => { if (b) numbers[c] = board.number(c); });
  const sonars = centers.map((center) => ({ center, count: sonarArea(map, center)!.filter((c) => (board.shipAt[c] >= 0 && !board.hit[c]) || board.phantom === c).length }));
  return { map, buoysOn: board.buoysOn, water: board.water, buoy: board.buoy, fell: board.fell, hit: board.hit, numbers, afloat: tally(board.ships.filter((s) => !s.sunk).map((s) => s.place.length)), sonars: areas(map, sonars) };
}
