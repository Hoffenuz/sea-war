// Sinov sahifasidagi jang: ikki tasodifiy flot, navbat yo'q. To'liq jang qoidalari 2-bosqichda yoziladi.
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { Board, type FlowStep, type ShotResult } from '../core/board.ts';
import { type MapName, type SeaMap, cellName, mapByName, randomFleet } from '../core/map.ts';
import { createRandom } from '../core/rng.ts';
import type { Side } from '../scene/layout.ts';

export const MAP_TITLES: Record<MapName, string> = {
  moynoq: "Mo'ynoq qirg'og'i", delta: 'Amudaryo deltasi', borsakelmas: 'Borsakelmas', kokorol: "Ko'korol to'g'oni", ustyurt: 'Ustyurt jarligi',
  qamishzor: 'Qamishzor', qoltiq: "Qo'ltiq", tekis: 'Tekis dengiz',
};
const SHIP_NAMES = ['', 'Kater', 'Korvet', 'Kreyser', 'Flagman'];

export class TestBattle {
  readonly map: SeaMap;
  readonly boards: Record<Side, Board>;

  constructor(name: MapName, seed: number) {
    this.map = mapByName(name);
    const random = createRandom(seed), mode = this.map.width === 8 ? config.modes.tezkor : config.modes.mavj;
    const board = () => {
      const fleet = randomFleet(this.map, mode.fleet, random);
      if (!fleet) throw new Error(`${name} xaritasiga flot sig'madi`);
      return new Board(this.map, fleet);
    };
    this.boards = { mine: board(), foe: board() };
  }

  /** Shu katakka nega otib bo'lmaydi; otsa bo'lsa — null */
  refuse(side: Side, cell: number): string | null {
    const name = cellName(this.map, cell), board = this.boards[side];
    if (this.map.level[cell] < 0) return `${name}: bu qoya, unga otilmaydi.`;
    if (board.left === 0) return 'Bu taxtada hamma kema topilgan. Yana o\'ynash uchun: Sozlama → «Yangi jang».';
    return board.isClosed(cell) ? null : `${name} allaqachon ochilgan.`;
  }

  shoot(side: Side, cell: number): { result: ShotResult; flow: FlowStep[]; text: string } {
    const board = this.boards[side];
    const flow: FlowStep[] = [], name = cellName(this.map, cell), result = board.shoot(cell, flow), opened = flow.length;
    let text = '';
    if (result === 'miss') {
      const n = board.number(cell), what = side === 'foe' ? 'suv yetdi' : 'katak qurib qoldi';
      text = n ? `${name}: atrofida ${n} ta kema bo'lagi bor.` : `${name}: atrofi bo'sh. ${opened} ta katakka ${what}.`;
      if (side === 'mine' && !n) text = `${name}: atrofi bo'sh. ${opened} ta ${what}.`;
    } else if (result === 'hit') text = `${name}: tegdi! Kema hali suzmoqda.`;
    else {
      const ship = SHIP_NAMES[board.ships[board.shipAt[cell]].place.length];
      text = board.left ? `${name}: ${ship} cho'kdi.` : `${ship} cho'kdi. ${side === 'foe' ? 'Dengiz qaytdi, siz yutdingiz!' : 'Flotingiz tugadi.'} Yana o'ynash uchun: Sozlama → «Yangi jang».`;
    }
    return { result, flow, text };
  }
}
