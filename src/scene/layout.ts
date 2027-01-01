// Taxtalar sahnada qayerda turadi. Bitta katak = 1 birlik, y — yuqoriga, 1-qator uzoq tomonda (−z).
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { SeaMap } from '../core/map.ts';

const { levelStep, seaLevel, boardGap } = config.view;
export const STEP = levelStep;
export const SEA = seaLevel;
/** Eski xarita yotgan stol sathi */
export const TABLE = -0.62;
export const FRAME = 0.34;

/** mine — o'z dengizim (chapda), foe — Sarob dengizi (o'ngda) */
export type Side = 'mine' | 'foe';
export const SIDES: readonly Side[] = ['mine', 'foe'];

export const boardX = (side: Side, width: number): number => ((side === 'mine' ? -1 : 1) * (width + boardGap)) / 2;
/** Qoya sayoz sathda turadi */
export const levelOf = (map: SeaMap, cell: number): number => (map.level[cell] < 0 ? 2 : map.level[cell]);
export const groundY = (map: SeaMap, cell: number): number => levelOf(map, cell) * STEP;
export const cellX = (map: SeaMap, side: Side, cell: number): number => boardX(side, map.width) + (cell % map.width) - map.width / 2 + 0.5;
export const cellZ = (map: SeaMap, cell: number): number => Math.floor(cell / map.width) - map.height / 2 + 0.5;

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => { const x = clamp(t); return x * x * (3 - 2 * x); };
