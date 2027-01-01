// Onlayn jangning brauzerdagi nusxasi. O'z taxtamni yadro o'zi hisoblaydi, raqib taxtasidan esa faqat ko'ringani bor:
// topilmagan kemalari bu yerda umuman yo'q.
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { Board, type FlowStep, type ShotResult } from '../core/board.ts';
import { type SeaMap, findPlacement, mapByName } from '../core/map.ts';
import type { Action, GameEvent, Player, Reason } from '../core/match.ts';
import { type Clock, type OnlineMode, type RoomState, type Snapshot, unpackFlow } from './xabar.ts';

export type Shot = GameEvent & { type: 'oq' };
const ME = 0, FOE = 1;

/** Raqib taxtasi: raqamlar serverdan keladi, chunki ularni hisoblash uchun kemalarni bilish kerak */
export class SeenBoard extends Board {
  private readonly numbers = new Map<number, number>();

  constructor(map: SeaMap, lengths: readonly number[], seen: Snapshot['raqib']) {
    super(map, []);
    this.left = lengths.reduce((a, b) => a + b, 0) - seen.tegdi.length;
    for (const c of seen.suv) this.water[c] = 1;
    for (const c of seen.tegdi) this.hit[c] = 1;
    seen.buy.forEach((c, i) => { this.buoy[c] = 1; this.numbers.set(c, seen.raqam[i]); });
    for (const cells of seen.chokdi) this.addShip(cells, true);
  }

  override number(cell: number): number { return this.numbers.get(cell) ?? 0; }

  addShip(cells: readonly number[], sunk: boolean): void {
    if (this.shipAt[cells[0]] >= 0) return;
    for (const c of cells) { this.shipAt[c] = this.ships.length; if (sunk) this.hit[c] = 2; }
    this.ships.push({ place: findPlacement(this.map, cells)!, left: cells.filter((c) => !this.hit[c]).length, sunk });
  }

  /** O'z o'qimning natijasi */
  reveal(cell: number, n: number, flow: readonly FlowStep[], sunk?: readonly number[]): ShotResult {
    for (const f of flow) this.water[f.cell] = 1;
    if (n >= 0) {
      this.buoy[cell] = 1;
      this.numbers.set(cell, n);
      return 'miss';
    }
    this.hit[cell] = 1;
    this.left--;
    // Topilgan bo'lakni sanab turgan buylar bittaga kamayadi
    for (const c of this.map.seenBy[cell]) { const old = this.numbers.get(c); if (old) this.numbers.set(c, old - 1); }
    if (!sunk) return 'hit';
    this.addShip(sunk, true);
    return 'sunk';
  }
}

export class OnlineGame {
  readonly map: SeaMap;
  readonly mode: OnlineMode;
  turn: Player;
  shots: number;
  round: number;
  winner: Player | null = null;
  private readonly mine: Board;
  private readonly foe: SeenBoard;

  constructor(room: RoomState, s: Snapshot) {
    this.map = mapByName(room.xarita);
    this.mode = room.rejim;
    this.mine = Board.load(this.map, { ships: s.kemam, water: s.suvim, buoy: s.buyim, fell: s.tushgan, hit: s.tegdi, phantom: -1 });
    this.foe = new SeenBoard(this.map, config.modes[this.mode].fleet, s.raqib);
    [this.turn, this.shots, this.round] = [s.soat[0] ? ME : FOE, s.soat[1], s.soat[2]];
  }

  board(of: Player): Board { return of === ME ? this.mine : this.foe; }

  check(by: Player, action: Action): Reason | null {
    if (this.winner !== null) return 'tugagan';
    if (this.turn !== by) return 'navbat';
    return action.type === 'oq' && this.board(by === ME ? FOE : ME).isClosed(action.cell) ? null : 'yopiq-emas';
  }

  mineShot(cell: number, n: number, packed: readonly number[], sunk?: readonly number[]): Shot {
    const flow = unpackFlow(this.map, packed), result = this.foe.reveal(cell, n, flow, sunk);
    return this.done({ type: 'oq', by: ME, via: 'oq', cell, result, flow, phantom: false, sunk: sunk ? [...sunk] : null });
  }

  foeShot(cell: number): Shot {
    const flow: FlowStep[] = [], result = this.mine.shoot(cell, flow);
    return this.done({ type: 'oq', by: FOE, via: 'oq', cell, result, flow, phantom: false, sunk: result === 'sunk' ? [...this.mine.ships[this.mine.shipAt[cell]].place.cells] : null });
  }

  /** Serverning soati bilan solishtiradi. false — hisob ajralib qolgan, to'liq holat so'raladi */
  agrees([mine, shots, round]: Clock): boolean {
    this.round = round;
    return (this.turn === ME) === (mine === 1) && this.shots === shots;
  }
  setClock([mine, shots, round]: Clock): void { this.turn = mine ? ME : FOE; this.shots = shots; this.round = round; }

  finish(won: boolean, ships: readonly (readonly number[])[]): void {
    this.winner = won ? ME : FOE;
    for (const cells of ships) this.foe.addShip(cells, false);
  }

  private done(shot: Shot): Shot {
    const by = shot.by;
    if (this.board(by === ME ? FOE : ME).left === 0) return shot;
    this.shots++;
    if (shot.result === 'miss' || this.shots >= (config.modes[this.mode].maxShotsPerTurn ?? Infinity)) { this.turn = by === ME ? FOE : ME; this.shots = 0; }
    return shot;
  }
}
