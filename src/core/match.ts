// Butun jang: navbat, bosim, beshta qobiliyat, boss qoidalari. Grafika, tarmoq va botlarni bilmaydi.
// Qoida ta'rifi: docs/02-qoidalar.md
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { Board, type BoardState, type FlowStep, type ShotResult } from './board.ts';
import { type MapName, type Placement, type SeaMap, mapByName } from './map.ts';
import { type Random, createRandom } from './rng.ts';

export type Player = 0 | 1;
export type ModeName = keyof typeof config.modes;
export type Ability = keyof typeof config.abilities;
export type Direction = 'chap' | 'ong' | 'tepa' | 'past';

export type Action =
  | { type: 'oq'; cell: number }
  | { type: 'yaylim'; cells: number[] }
  /** Yo'l raqami: SeaMap.torpedoLines */
  | { type: 'torpeda'; line: number }
  | { type: 'sonar'; center: number }
  /** free — boss qoidasi bo'yicha tekin */
  | { type: 'sarob'; cell: number; free?: boolean }
  | { type: 'suzish'; ship: number; to: Direction; free?: boolean }
  /** Yakuniy boss: butun kemalarini birdan ko'chiradi */
  | { type: 'kochish' };

export type Reason = 'tugagan' | 'navbat' | 'yopiq-emas' | 'qobiliyat-yoq' | 'kema-yoq' | 'bosim' | 'kech' | 'bittadan' | 'joy';

export type GameEvent =
  | { type: 'oq'; by: Player; via: 'oq' | 'yaylim' | 'torpeda'; cell: number; result: ShotResult; flow: FlowStep[]; phantom: boolean; sunk: number[] | null }
  | { type: 'torpeda'; by: Player; path: number[]; flow: FlowStep[] }
  | { type: 'sonar'; by: Player; center: number; count: number }
  | { type: 'sarob'; by: Player; cell: number }
  | { type: 'suzish'; by: Player; ship: number; to: Direction }
  | { type: 'kochish'; by: Player }
  | { type: 'sarob-tugadi'; by: Player }
  /** Yashirin harakatdan keyin taxtada ko'ringan o'zgarish: sababi aytilmaydi */
  | { type: 'ozgarish'; board: Player; flow: FlowStep[]; buoys: [number, number][] }
  | { type: 'navbat'; turn: Player; round: number }
  | { type: 'tamom'; winner: Player };

/** Boss jangining maxsus qoidalari */
export interface SideRules {
  /** Ikkala tomonga ham tegishli */
  maxShotsPerTurn?: number;
  freeSarobEvery?: number;
  freeSuzishEvery?: number;
  relocateAtLost?: number;
  /** Har shuncha raundda raqibining buylari o'qilmaydi */
  hideBuoysEvery?: number;
}

export interface SideSetup {
  fleet: readonly Placement[];
  abilities?: readonly Ability[];
  pressure?: number;
  rules?: SideRules;
  /** Saqo razvedkasi: raqibning shuncha kateri joyi ma'lum */
  scouted?: number;
}

export interface MatchSetup {
  mode: ModeName;
  map: MapName | SeaMap;
  sides: readonly [SideSetup, SideSetup];
  first?: Player;
  seed?: number;
}

interface SideState {
  board: Board;
  pressure: number;
  abilities: Ability[];
  rules: SideRules;
  phantomTurns: number;
  /** Raqib shu taxtaga qo'ygan sonar markazlari */
  sonars: number[];
  known: number[];
  relocated: boolean;
}

export interface MatchState {
  version: 1;
  mode: ModeName;
  map: MapName;
  seed: number;
  first: Player;
  turn: Player;
  round: number;
  shots: number;
  supported: boolean;
  free: boolean[];
  winner: Player | null;
  sides: (Omit<SideState, 'board'> & { board: BoardState })[];
}

export interface Sonar { center: number; count: number }

/** Bitta o'yinchi bilishi mumkin bo'lgan narsaning hammasi. Raqib siri bu yerga kirmaydi */
export interface PlayerView {
  mode: ModeName;
  me: Player;
  turn: Player;
  round: number;
  /** Shu navbatda otilgan o'qlar */
  shots: number;
  winner: Player | null;
  pressure: number;
  abilities: Ability[];
  rules: SideRules;
  /** Shu navbatda yordamchi qobiliyat ishlatdimmi */
  supported: boolean;
  free: boolean[];
  relocated: boolean;
  mine: BoardState;
  /** Raqib mening taxtamga qo'ygan sonarlar */
  watched: Sonar[];
  foe: {
    water: number[];
    buoys: [number, number][];
    fell: number[];
    hit: number[];
    sunk: number[][];
    /** Hali suzayotgan kemalar uzunligi: flot tarkibi ikkalasiga ma'lum */
    afloat: number[];
    /** Jang tugagach hamma kema ochiladi */
    revealed: number[][] | null;
  };
  sonars: Sonar[];
  known: number[];
  /** Bu raundda buylar o'qilmaydi (boss qoidasi) */
  buoysHidden: boolean;
}

const { pressure: PRESSURE, abilities: ABILITIES } = config;
const other = (p: Player): Player => (p === 0 ? 1 : 0);
const FREE = { sarob: 0, suzish: 1 };

export function sonarArea(map: SeaMap, center: number): number[] | null {
  const r = (ABILITIES.sonar.areaSize - 1) / 2, row = Math.floor(center / map.width), col = center % map.width, out: number[] = [];
  if (!Number.isInteger(center) || row < r || col < r || row >= map.height - r || col >= map.width - r) return null;
  for (let y = row - r; y <= row + r; y++) for (let x = col - r; x <= col + r; x++) if (map.level[y * map.width + x] >= 0) out.push(y * map.width + x);
  return out;
}

export const stepOf = (map: SeaMap, to: Direction): number => ({ chap: -1, ong: 1, tepa: -map.width, past: map.width })[to];

/** Qobiliyatni hozir ishlatib bo'lmasa — sababi. Tugmalar, botlar va yadro shu bitta javobdan foydalanadi */
export function abilityReason(kind: Ability, side: { abilities: readonly Ability[]; pressure: number; shots: number; supported: boolean; afloat: (length: number) => boolean }): Reason | null {
  const a = ABILITIES[kind];
  if (!side.abilities.includes(kind)) return 'qobiliyat-yoq';
  if (side.shots > 0) return 'kech';
  if (a.kind === 'support' && side.supported) return 'bittadan';
  if (a.shipLength !== null && !side.afloat(a.shipLength)) return 'kema-yoq';
  return side.pressure < a.cost ? 'bosim' : null;
}

export class Match {
  readonly mode: ModeName;
  readonly map: SeaMap;
  readonly mapName: MapName | null;
  readonly first: Player;
  readonly seed: number;
  turn: Player;
  round = 1;
  shots = 0;
  supported = false;
  winner: Player | null = null;
  /** Shu navbatdagi tekin Sarob va Suzish ishlatildimi */
  private free = [false, false];
  private readonly sides: [SideState, SideState];

  constructor({ mode, map, sides, first = 0, seed = 1 }: MatchSetup) {
    const rules = config.modes[mode];
    this.mode = mode;
    this.mapName = typeof map === 'string' ? map : null;
    this.map = typeof map === 'string' ? mapByName(map) : map;
    this.first = this.turn = first;
    this.seed = seed;
    this.sides = sides.map((s, i): SideState => ({
      board: new Board(this.map, s.fleet, rules.buoys), pressure: s.pressure ?? (i === first ? 0 : rules.secondPlayerPressure),
      abilities: [...(s.abilities ?? (rules.abilities as Ability[]))], rules: s.rules ?? {}, phantomTurns: 0, sonars: [], relocated: false,
      known: sides[1 - i].fleet.filter((p) => p.length === 1).slice(0, s.scouted ?? 0).map((p) => p.cells[0]),
    })) as [SideState, SideState];
    this.sides[first].pressure = Math.min(PRESSURE.max, this.sides[first].pressure + PRESSURE.perTurn);
  }

  static load(state: MatchState): Match {
    const { mode, map, seed, first } = state, on = config.modes[mode].buoys, match = new Match({ mode, map, seed, first, sides: [{ fleet: [] }, { fleet: [] }] });
    Object.assign(match, { turn: state.turn, round: state.round, shots: state.shots, supported: state.supported, winner: state.winner, free: [...state.free] });
    state.sides.forEach((s, i) => { match.sides[i] = { ...structuredClone(s), board: Board.load(match.map, s.board, on) }; });
    return match;
  }

  save(): MatchState {
    if (!this.mapName) throw new Error("Faqat sozlamadagi xaritada o'ynalgan jang saqlanadi");
    const { mode, mapName: map, seed, first, turn, round, shots, supported, winner } = this;
    return { version: 1, mode, map, seed, first, turn, round, shots, supported, free: [...this.free], winner, sides: this.sides.map((s) => ({ ...structuredClone({ ...s, board: null }), board: s.board.save() })) };
  }

  board(of: Player): Board { return this.sides[of].board; }
  pressure(of: Player): number { return this.sides[of].pressure; }
  /** Bir navbatda ko'pi bilan nechta o'q */
  get maxShots(): number {
    const limits = this.sides.map((s) => s.rules.maxShotsPerTurn ?? Infinity);
    return Math.min(config.modes[this.mode].maxShotsPerTurn ?? Infinity, ...limits);
  }

  /** null — amalni bajarsa bo'ladi */
  check(by: Player, action: Action): Reason | null {
    if (this.winner !== null) return 'tugagan';
    if (this.turn !== by) return 'navbat';
    const { map } = this, me = this.sides[by], foe = this.sides[other(by)];
    if (action.type === 'oq') return foe.board.isClosed(action.cell) ? null : 'yopiq-emas';
    if (action.type === 'kochish') {
      if (!me.rules.relocateAtLost || me.relocated) return 'qobiliyat-yoq';
      return this.shots ? 'kech' : me.board.lost >= me.rules.relocateAtLost ? null : 'bosim';
    }
    if ('free' in action && action.free) {
      const every = action.type === 'sarob' ? me.rules.freeSarobEvery : me.rules.freeSuzishEvery;
      if (!every || this.round % every !== 0) return 'qobiliyat-yoq';
      if (this.free[FREE[action.type]]) return 'bittadan';
      if (this.shots) return 'kech';
    } else {
      const reason = abilityReason(action.type, { ...me, shots: this.shots, supported: this.supported, afloat: (l) => me.board.hasClass(l) });
      if (reason) return reason;
    }
    switch (action.type) {
      case 'yaylim': {
        const { cells } = action;
        return cells.length > 0 && cells.length <= ABILITIES.yaylim.shots && new Set(cells).size === cells.length && cells.every((c) => foe.board.isClosed(c)) ? null : 'joy';
      }
      case 'torpeda': return map.torpedoLines[action.line] ? null : 'joy';
      case 'sonar': return sonarArea(map, action.center) ? null : 'joy';
      case 'sarob':
        if (me.board.phantom >= 0) return 'bittadan';
        return me.board.isClosed(action.cell) && me.board.shipAt[action.cell] < 0 ? null : 'joy';
      case 'suzish': return this.sailTo(me.board, action.ship, action.to) ? null : 'joy';
    }
  }

  /** Amalni bajaradi va nima bo'lganini tartib bilan qaytaradi */
  apply(by: Player, action: Action, random?: Random): GameEvent[] {
    const reason = this.check(by, action);
    if (reason) throw new Error(`Mumkin bo'lmagan amal (${reason}): ${JSON.stringify(action)}`);
    const events: GameEvent[] = [], me = this.sides[by], foe = this.sides[other(by)];
    if (action.type !== 'oq' && action.type !== 'kochish' && !('free' in action && action.free)) {
      me.pressure -= ABILITIES[action.type].cost;
      if (ABILITIES[action.type].kind === 'support') this.supported = true;
    }
    let hit: boolean | null = null; // null — amal navbatni sarflamaydi
    switch (action.type) {
      case 'oq':
        hit = this.shoot(by, action.cell, 'oq', events);
        break;
      case 'yaylim':
        hit = false;
        for (const c of action.cells) if (foe.board.isClosed(c) && foe.board.left > 0 && this.shoot(by, c, 'yaylim', events)) hit = true;
        break;
      case 'torpeda':
        hit = this.torpedo(by, this.map.torpedoLines[action.line], events);
        break;
      case 'sonar':
        foe.sonars.push(action.center);
        events.push({ type: 'sonar', by, center: action.center, count: this.count(foe.board, action.center) });
        break;
      case 'sarob':
        if (action.free) this.free[FREE.sarob] = true;
        events.push({ type: 'sarob', by, cell: action.cell });
        me.phantomTurns = ABILITIES.sarob.enemyTurns;
        this.quietly(by, events, () => me.board.placePhantom(action.cell));
        break;
      case 'suzish':
        if (action.free) this.free[FREE.suzish] = true;
        events.push({ type: 'suzish', by, ship: action.ship, to: action.to });
        this.quietly(by, events, (flow) => me.board.moveShip(action.ship, this.sailTo(me.board, action.ship, action.to)!, flow));
        break;
      case 'kochish':
        events.push({ type: 'kochish', by });
        this.quietly(by, events, (flow) => { me.relocated = me.board.relocateIntact(random ?? createRandom(this.seed * 977 + this.round), flow); });
        break;
    }
    if (foe.board.left === 0) {
      this.winner = by;
      events.push({ type: 'tamom', winner: by });
    } else if (hit !== null) {
      this.shots++;
      if (!hit || this.shots >= this.maxShots) this.pass(events);
    }
    return events;
  }

  /** Vaqti tugagan o'yinchi navbatini o'tkazib yuboradi */
  skip(by: Player): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.winner === null && this.turn === by) this.pass(events);
    return events;
  }

  /** Jangdan chiqish yoki vaqt bo'yicha yutqazish */
  concede(by: Player): GameEvent[] {
    if (this.winner !== null) return [];
    this.winner = other(by);
    return [{ type: 'tamom', winner: this.winner }];
  }

  view(me: Player): PlayerView {
    const mine = this.sides[me], his = this.sides[other(me)], { board } = his, myTurn = this.turn === me, every = his.rules.hideBuoysEvery;
    const { water, fell, hit, buoy } = board.save();
    return {
      mode: this.mode, me, turn: this.turn, round: this.round, shots: this.shots, winner: this.winner,
      pressure: mine.pressure, abilities: [...mine.abilities], rules: { ...mine.rules }, supported: myTurn && this.supported, free: myTurn ? [...this.free] : [false, false], relocated: mine.relocated,
      mine: mine.board.save(), watched: mine.sonars.map((center) => ({ center, count: this.count(mine.board, center) })),
      foe: {
        water, fell, hit, buoys: buoy.map((c) => [c, board.number(c)]),
        sunk: board.ships.filter((s) => s.sunk).map((s) => [...s.place.cells]), afloat: board.ships.filter((s) => !s.sunk).map((s) => s.place.length),
        revealed: this.winner === null ? null : board.ships.map((s) => [...s.place.cells]),
      },
      sonars: his.sonars.map((center) => ({ center, count: this.count(board, center) })), known: [...mine.known], buoysHidden: !!every && this.round % every === 0,
    };
  }

  private count(board: Board, center: number): number {
    return sonarArea(this.map, center)!.filter((c) => (board.shipAt[c] >= 0 && !board.hit[c]) || board.phantom === c).length;
  }

  private sailTo(board: Board, ship: number, to: Direction): Placement | undefined {
    if (!board.ships[ship]) return undefined;
    const target = board.ships[ship].place.cells[0] + stepOf(this.map, to);
    return board.sailOptions(ship).find((p) => p.cells[0] === target);
  }

  private shoot(by: Player, cell: number, via: 'oq' | 'yaylim' | 'torpeda', events: GameEvent[]): boolean {
    const foe = this.sides[other(by)], { board } = foe, flow: FlowStep[] = [], phantom = board.phantom === cell, result = board.shoot(cell, flow);
    if (result === 'sunk') foe.pressure = Math.min(PRESSURE.max, foe.pressure + PRESSURE.perOwnShipSunk);
    events.push({ type: 'oq', by, via, cell, result, flow, phantom, sunk: result === 'sunk' ? [...board.ships[board.shipAt[cell]].place.cells] : null });
    return result !== 'miss';
  }

  private torpedo(by: Player, line: readonly number[], events: GameEvent[]): boolean {
    const { board } = this.sides[other(by)], end = line.findIndex((c) => board.isClosed(c) && board.shipAt[c] >= 0), path = end < 0 ? [...line] : line.slice(0, end), flow: FlowStep[] = [];
    if (path.length) board.torpedo(path, flow);
    events.push({ type: 'torpeda', by, path: end < 0 ? path : [...path, line[end]], flow });
    return end >= 0 && this.shoot(by, line[end], 'torpeda', events);
  }

  /** Yashirin harakat: raqib faqat suv va raqamlardagi o'zgarishni ko'radi */
  private quietly(of: Player, events: GameEvent[], work: (flow: FlowStep[]) => void): void {
    const { board } = this.sides[of], flow: FlowStep[] = [], buoys = board.save().buoy, before = buoys.map((c) => board.number(c));
    work(flow);
    const changed = buoys.map((c): [number, number] => [c, board.number(c)]).filter(([, n], i) => n !== before[i]);
    if (flow.length || changed.length) events.push({ type: 'ozgarish', board: of, flow, buoys: changed });
  }

  private pass(events: GameEvent[]): void {
    this.turn = other(this.turn);
    if (this.turn === this.first) this.round++;
    this.shots = 0;
    this.supported = false;
    this.free = [false, false];
    const me = this.sides[this.turn];
    me.pressure = Math.min(PRESSURE.max, me.pressure + PRESSURE.perTurn);
    events.push({ type: 'navbat', turn: this.turn, round: this.round });
    if (me.phantomTurns && --me.phantomTurns === 0 && me.board.phantom >= 0) {
      events.push({ type: 'sarob-tugadi', by: this.turn });
      this.quietly(this.turn, events, (flow) => me.board.clearPhantom(flow));
    }
  }
}

/** Raqibning yashirin harakatlarisiz voqealar: o'yinchiga (va tarmoqqa) faqat shu beriladi */
export function eventsFor(events: readonly GameEvent[], me: Player): GameEvent[] {
  return events.filter((e) => !(e.type === 'sarob' || e.type === 'suzish' || e.type === 'kochish' || e.type === 'sarob-tugadi') || e.by === me);
}
