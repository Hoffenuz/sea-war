// Bitta tomonning taxtasi: kemalar, suv, buylar. Grafikani ham, navbatni ham bilmaydi.
// Qoida ta'rifi: docs/02-qoidalar.md
import { type Placement, type SeaMap, findPlacement } from './map.ts';
import type { Random } from './rng.ts';

export type ShotResult = 'miss' | 'hit' | 'sunk';

/** Suv bitta katakka qayerdan kelgani. Ekran animatsiyasi shu ro'yxatdan quriladi */
export interface FlowStep {
  readonly cell: number;
  /** Suv qaysi katakdan keldi; -1 — o'q yoki cho'kkan kema ochgan */
  readonly from: number;
  /** Yuqori pog'onadan tushdimi (sharshara) */
  readonly fall: boolean;
}

export interface Ship {
  place: Placement;
  left: number;
  sunk: boolean;
}

const SHALLOW = 2;

/** Taxtaning JSON ko'rinishi: faqat katak raqamlari */
export interface BoardState {
  ships: number[][];
  water: number[];
  buoy: number[];
  fell: number[];
  hit: number[];
  phantom: number;
}
const listed = (a: Uint8Array): number[] => { const out: number[] = []; a.forEach((v, i) => { if (v) out.push(i); }); return out; };

export class Board {
  readonly map: SeaMap;
  readonly buoysOn: boolean;
  readonly ships: Ship[];
  readonly shipAt: Int8Array;
  /** Suv ochgan katak */
  readonly water: Uint8Array;
  /** Bevosita otilgan bo'sh katak: raqam faqat shu yerda chiqadi */
  readonly buoy: Uint8Array;
  /** Suv yuqori pog'onadan tushgan katak: u ham suv manbai */
  readonly fell: Uint8Array;
  /** 1 — tegilgan, 2 — cho'kkan kemaniki */
  readonly hit: Uint8Array;
  /** Sarob qobiliyati qo'ygan soxta bo'lak, yo'q bo'lsa -1 */
  phantom = -1;
  left: number;

  constructor(map: SeaMap, fleet: readonly Placement[], buoysOn = true) {
    this.map = map;
    this.buoysOn = buoysOn;
    this.ships = fleet.map((place) => ({ place, left: place.length, sunk: false }));
    this.shipAt = new Int8Array(map.size).fill(-1);
    fleet.forEach((p, i) => p.cells.forEach((c) => (this.shipAt[c] = i)));
    this.water = new Uint8Array(map.size);
    this.buoy = new Uint8Array(map.size);
    this.fell = new Uint8Array(map.size);
    this.hit = new Uint8Array(map.size);
    this.left = fleet.reduce((sum, p) => sum + p.length, 0);
  }

  static load(map: SeaMap, state: BoardState, buoysOn = true): Board {
    const board = new Board(map, state.ships.map((cells) => {
      const place = findPlacement(map, cells);
      if (!place) throw new Error("Saqlangan jangda kema noto'g'ri joyda");
      return place;
    }), buoysOn);
    for (const key of ['water', 'buoy', 'fell', 'hit'] as const) for (const c of state[key]) board[key][c] = 1;
    board.phantom = state.phantom;
    for (const ship of board.ships) {
      ship.left = ship.place.cells.filter((c) => !board.hit[c]).length;
      ship.sunk = ship.left === 0;
      if (ship.sunk) for (const c of ship.place.cells) board.hit[c] = 2;
    }
    board.left = board.ships.reduce((sum, s) => sum + s.left, 0);
    return board;
  }

  save(): BoardState {
    return { ships: this.ships.map((s) => [...s.place.cells]), water: listed(this.water), buoy: listed(this.buoy), fell: listed(this.fell), hit: listed(this.hit), phantom: this.phantom };
  }

  clone(): Board {
    const copy = Object.assign(Object.create(Board.prototype) as Board, this);
    return Object.assign(copy, {
      shipAt: this.shipAt.slice(), water: this.water.slice(), buoy: this.buoy.slice(), fell: this.fell.slice(), hit: this.hit.slice(), ships: this.ships.map((s) => ({ ...s })),
    });
  }

  /** Shu uzunlikdagi kemalardan cho'kmagani bormi */
  hasClass(length: number): boolean { return this.ships.some((s) => s.place.length === length && !s.sunk); }
  /** Topilgan bo'laklar */
  get lost(): number { return this.ships.reduce((sum, s) => sum + s.place.length - s.left, 0); }

  isClosed(cell: number): boolean {
    return this.map.level[cell] >= 0 && !this.water[cell] && !this.hit[cell];
  }

  /** Buy raqami: suv yetadigan qo'shnilardagi hali topilmagan bo'laklar (soxtasi ham sanaladi) */
  number(cell: number): number {
    let n = 0;
    for (const j of this.map.reach[cell]) if ((this.shipAt[j] >= 0 && !this.hit[j]) || this.phantom === j) n++;
    return n;
  }

  /** Bitta o'q. Suv ochgan kataklar ochilish tartibida `flow` ga yoziladi */
  shoot(cell: number, flow: FlowStep[] = []): ShotResult {
    const index = this.shipAt[cell];
    if (index < 0) {
      this.buoy[cell] = 1;
      this.spread([cell], flow);
      if (this.phantom === cell) this.clearPhantom(flow);
      return 'miss';
    }
    const ship = this.ships[index];
    this.hit[cell] = 1;
    this.left--;
    ship.left--;
    if (ship.left === 0) {
      ship.sunk = true;
      for (const c of ship.place.cells) this.hit[c] = 2;
      this.spread(ship.place.halo, flow);
      if (ship.place.halo.includes(this.phantom)) this.clearPhantom(flow);
    }
    // Topilgan bo'lakni sanab turgan buylar kamaydi, 0 bo'lganidan suv oqadi
    this.spread(this.map.seenBy[cell].filter((c) => this.water[c]), flow);
    return ship.sunk ? 'sunk' : 'hit';
  }

  /** Torpeda yo'lidagi kataklarni buysiz ochadi, birinchi yashirin bo'lakka tegib to'xtaydi */
  torpedo(line: readonly number[], flow: FlowStep[] = []): { result: ShotResult; cell: number } {
    let last = line[0];
    for (const cell of line) {
      last = cell;
      if (!this.isClosed(cell)) continue;
      if (this.shipAt[cell] >= 0) return { result: this.shoot(cell, flow), cell };
      this.open(cell, -1, flow);
      if (this.phantom === cell) this.clearPhantom(flow);
    }
    return { result: 'miss', cell: last };
  }

  placePhantom(cell: number): void {
    if (!this.isClosed(cell) || this.shipAt[cell] >= 0) throw new Error("Soxta bo'lak faqat bo'sh yopiq katakka qo'yiladi");
    this.phantom = cell;
  }

  /** Soxta bo'lak yo'qoladi, uni sanab turgan buylar qayta sanaydi */
  clearPhantom(flow: FlowStep[] = []): void {
    this.phantom = -1;
    this.settle(flow);
  }

  /** Kema suzib o'tishi mumkin bo'lgan joylar */
  sailOptions(index: number): Placement[] {
    const { place, left, sunk } = this.ships[index], { width, placements } = this.map;
    if (sunk || left < place.length || place.level === SHALLOW) return [];
    const steps = place.length === 1 ? [1, -1, width, -width] : [place.step, -place.step];
    return steps
      .map((d) => placements[place.length].find((p) => p.cells[0] === place.cells[0] + d && p.step === place.step))
      .filter((p): p is Placement => !!p && p.level === place.level
        && Math.abs((p.cells[0] % width) - (place.cells[0] % width)) <= 1 && this.canStand(p, index));
  }

  moveShip(index: number, place: Placement, flow: FlowStep[] = []): void {
    for (const c of this.ships[index].place.cells) this.shipAt[c] = -1;
    for (const c of place.cells) {
      this.shipAt[c] = index;
      if (this.phantom === c) this.phantom = -1;
    }
    this.ships[index].place = place;
    this.settle(flow);
  }

  /** Yakuniy boss: butun qolgan kemalar birdan yangi yopiq kataklarga ko'chadi */
  relocateIntact(random: Random, flow: FlowStep[] = [], tries = 60): boolean {
    const ids = this.ships.map((_, i) => i).filter((i) => this.ships[i].left === this.ships[i].place.length);
    const before = ids.map((i) => this.ships[i].place);
    const clear = () => { for (const i of ids) for (const c of this.ships[i].place.cells) if (this.shipAt[c] === i) this.shipAt[c] = -1; };
    const stand = (i: number, p: Placement) => { for (const c of p.cells) this.shipAt[c] = i; this.ships[i].place = p; };
    for (let t = 0; t < tries; t++) {
      clear();
      const ok = ids.every((i) => {
        const free = this.map.placements[this.ships[i].place.length].filter((p) => this.canStand(p, i));
        if (!free.length) return false;
        stand(i, free[Math.floor(random() * free.length)]);
        return true;
      });
      if (ok) {
        if (this.phantom >= 0 && this.shipAt[this.phantom] >= 0) this.phantom = -1;
        this.settle(flow);
        return true;
      }
      clear();
      ids.forEach((i, k) => stand(i, before[k]));
    }
    return false;
  }

  private canStand(place: Placement, index: number): boolean {
    const free = (c: number) => this.shipAt[c] < 0 || this.shipAt[c] === index;
    return place.cells.every((c) => this.isClosed(c) && free(c)) && place.halo.every(free);
  }

  private open(cell: number, from: number, flow: FlowStep[]): void {
    this.water[cell] = 1;
    flow.push({ cell, from, fall: from >= 0 && this.map.level[cell] < this.map.level[from] });
  }

  /** Raqamlar o'zgargach, hamma manbani qayta ko'rib chiqadi */
  private settle(flow: FlowStep[]): void {
    const sources: number[] = [];
    for (let i = 0; i < this.map.size; i++) if (this.water[i] && (this.buoy[i] || this.fell[i])) sources.push(i);
    this.spread(sources, flow);
  }

  // Suv faqat buydan va pog'onadan tushgan joyidan yoyiladi, u ham atrofida kema bo'lmasa.
  // Navbat bilan (BFS) yuriladi: `flow` tartibi — suvning haqiqiy yoyilish tartibi.
  private spread(start: readonly number[], flow: FlowStep[]): void {
    const { reach, level } = this.map, queue = [...start];
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head];
      if (!this.water[c]) this.open(c, -1, flow);
      if (!this.buoysOn || !(this.buoy[c] || this.fell[c]) || this.number(c) > 0) continue;
      for (const j of reach[c]) {
        if (this.hit[j]) continue;
        const falls = level[j] < level[c] && !this.fell[j];
        if (falls) this.fell[j] = 1;
        const fresh = !this.water[j];
        if (fresh) this.open(j, c, flow);
        if (fresh || falls) queue.push(j);
      }
    }
  }
}
