// Uchta bot. Hammasi faqat o'yinchi ko'rinishidan (PlayerView) foydalanadi.
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { Board } from '../core/board.ts';
import type { Placement, SeaMap } from '../core/map.ts';
import { type Ability, type Action, type Direction, type PlayerView, abilityReason, stepOf } from '../core/match.ts';
import type { Random } from '../core/rng.ts';
import { type Look, foeLook, isClosed, ownLook } from './look.ts';

export type BotName = keyof typeof config.bots;
export interface Bot {
  method: string;
  ignoreBuoysChance: number;
  noise: number;
  infoWeight: number;
  readsStoppedWater: boolean;
  /** Razvedka aytgan kataklardan hali otilmaganlari */
  known?: number[];
}
export type BotTune = Partial<Omit<Bot, 'known'>>;

/** tune — bitta jang uchun bot sozlamasini o'zgartirish (kampaniyadagi botTune) */
export const makeBot = (name: BotName, tune?: BotTune): Bot => ({ ignoreBuoysChance: 0, noise: 0, infoWeight: 0, readsStoppedWater: false, ...config.bots[name], ...tune });

const { abilities: ABILITIES } = config;
const BITS = Uint8Array.from({ length: 16 }, (_, i) => (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1) + ((i >> 3) & 1));
interface Guess { place: Placement; length: number; hits: number; w: number }

/**
 * Har bir yopiq katakda kema bo'lagi bo'lish ehtimoli (yopiq bo'lmaganlarda -1).
 * Barcha mumkin joylashuvlarga vazn beriladi va vaznlar raqamlarga mos kelguncha takroran tuzatiladi.
 */
export function estimate(look: Look, bot: Bot, hideBuoys = false): Float64Array {
  const { map, hit, afloat, sonars } = look, { size, around, reach, placements } = map, p = new Float64Array(size);
  const closed = Uint8Array.from({ length: size }, (_, i) => (isClosed(look, i) ? 1 : 0));

  const group = new Int8Array(size).fill(-1), groups: number[][] = []; // yonma-yon tegishlar bitta kemaniki
  for (let i = 0; i < size; i++) if (hit[i] === 1 && group[i] < 0) {
    const cells: number[] = [], stack = [i];
    group[i] = groups.length;
    while (stack.length) {
      const x = stack.pop()!;
      cells.push(x);
      for (const j of around[x]) if (hit[j] === 1 && group[j] < 0) { group[j] = groups.length; stack.push(j); }
    }
    groups.push(cells);
  }

  const exact = new Int8Array(size).fill(-1), atLeastOne = new Uint8Array(size);
  if (look.buoysOn && !hideBuoys) for (let i = 0; i < size; i++) if (look.water[i]) {
    if (look.buoy[i]) exact[i] = look.numbers[i];
    else if (bot.readsStoppedWater && look.fell[i] && reach[i].some((j) => closed[j])) atLeastOne[i] = 1; // suv to'xtagan: yonida kema bor
  }

  const free: Guess[][] = [[], [], [], [], []], target: Guess[][] = groups.map(() => []), limits = new Map<number, [Guess, number][]>();
  const link = (key: number, guess: Guess, k: number) => { let list = limits.get(key); if (!list) limits.set(key, (list = [])); list.push([guess, k]); };
  for (let length = 1; length <= 4; length++) for (const place of afloat[length] ? placements[length] : []) {
    let ok = true, g = -1, hits = 0;
    place.cells.forEach((c, k) => {
      if (hit[c] === 1) { hits |= 1 << k; if (g < 0) g = group[c]; else if (g !== group[c]) ok = false; }
      else if (!closed[c]) ok = false;
    });
    if (!ok || (g >= 0 && (BITS[hits] !== groups[g].length || hits === (1 << length) - 1))) continue;
    if (place.halo.some((c) => hit[c] === 1)) continue; // kemalar bir-biriga tegmaydi
    const seen: [number, number][] = [];
    for (const [d, mask] of place.seen) {
      const k = BITS[mask & ~hits];
      if (exact[d] >= 0 && k > exact[d]) { ok = false; break; }
      if (k && (exact[d] >= 0 || atLeastOne[d])) seen.push([d, k]);
    }
    if (!ok) continue;
    const guess: Guess = { place, length, hits, w: 1 };
    (g >= 0 ? target[g] : free[length]).push(guess);
    for (const [d, k] of seen) link(d, guess, k);
    sonars.forEach(({ cells }, a) => { const k = place.cells.filter((c, q) => !(hits & (1 << q)) && cells.has(c)).length; if (k) link(-1 - a, guess, k); });
  }

  for (const list of target) for (const e of list) e.w = afloat[e.length] / Math.max(1, free[e.length].length);
  const sum = (list: readonly Guess[]) => list.reduce((s, e) => s + e.w, 0);
  const normalize = () => {
    const used = [0, 0, 0, 0, 0];
    for (const list of target) { const s = sum(list) || 1; for (const e of list) { e.w /= s; used[e.length] += e.w; } }
    for (let l = 1; l <= 4; l++) { const f = Math.max(0, afloat[l] - used[l]) / (sum(free[l]) || 1); for (const e of free[l]) e.w = Math.min(1, e.w * f); }
  };
  normalize();
  const rules = [...limits].map(([d, list]) => ({ list, least: d >= 0 && atLeastOne[d], want: d < 0 ? sonars[-1 - d].count : exact[d] }));
  for (let it = 0; it < 14 && rules.length; it++) {
    for (const { list, least, want } of rules) {
      const s = list.reduce((a, [e, k]) => a + e.w * k, 0);
      if (least && s >= 1) continue;
      const f = (least ? 1 : want) / Math.max(s, 1e-9);
      for (const [e] of list) e.w = Math.min(1, e.w * f);
    }
    normalize();
  }
  for (const list of [...free.slice(1), ...target]) for (const e of list) e.place.cells.forEach((c, k) => { if (!(e.hits & (1 << k))) p[c] += e.w; });
  for (let i = 0; i < size; i++) p[i] = closed[i] ? Math.min(1, p[i]) : -1;
  return p;
}

export function pickShot(look: Look, bot: Bot, random: Random, hideBuoys = false): number {
  const { size, width, reach } = look.map, closed: number[] = [];
  for (let i = 0; i < size; i++) if (isClosed(look, i)) closed.push(i);
  if (bot.method === 'random') { // tegsa — yonidagi to'rt katakni sinaydi
    const near: number[] = [];
    for (let i = 0; i < size; i++) if (look.hit[i] === 1) for (const j of [i - width, i + width, i % width ? i - 1 : -1, (i + 1) % width ? i + 1 : -1]) if (j >= 0 && j < size && isClosed(look, j)) near.push(j);
    const list = near.length ? near : closed;
    return list[Math.floor(random() * list.length)];
  }
  const p = estimate(look, bot, hideBuoys || random() < bot.ignoreBuoysChance);
  let best = -1, top = -1;
  for (const c of closed) {
    const info = reach[c].filter((j) => isClosed(look, j)).length / 8;
    const score = p[c] + bot.infoWeight * (1 - p[c]) * info + random() * (bot.noise || 1e-4);
    if (score > top) { top = score; best = c; }
  }
  return best;
}

function pickYaylim(look: Look, bot: Bot, random: Random): number[] {
  const p = estimate(look, bot), order: [number, number][] = [];
  for (let i = 0; i < p.length; i++) if (p[i] >= 0) order.push([p[i] + random() * 1e-3, i]);
  return order.sort((a, b) => b[0] - a[0]).slice(0, ABILITIES.yaylim.shots).map(([, c]) => c);
}

function pickTorpedo(look: Look, bot: Bot): { line: number; score: number } {
  const p = estimate(look, bot);
  let best = 0, top = -1;
  look.map.torpedoLines.forEach((line, i) => {
    let alive = 1, s = 0;
    for (const c of line) if (p[c] >= 0) { s += alive * (p[c] + (1 - p[c]) * 0.035); alive *= 1 - p[c]; }
    if (s > top) { top = s; best = i; }
  });
  return { line: best, score: top };
}

/** Eng noaniq 3×3 maydon; raqam keyin ham jonli qoladi */
function pickSonar(look: Look, bot: Bot): number {
  const p = estimate(look, bot), { width, height } = look.map, r0 = (ABILITIES.sonar.areaSize - 1) / 2;
  let best = -1, top = -1;
  for (let r = r0; r < height - r0; r++) for (let c = r0; c < width - r0; c++) {
    let v = 0;
    for (let y = r - r0; y <= r + r0; y++) for (let x = c - r0; x <= c + r0; x++) { const i = y * width + x; if (p[i] > 0) v += p[i] * (1 - p[i]); }
    if (v > top) { top = v; best = r * width + c; }
  }
  return best;
}

/** Raqib kemalarimni qanchalik aniq «ko'rayotgani»: himoya harakati shuni kamaytiradi */
const exposure = (board: Board, centers: readonly number[], fear: Bot): number => {
  const p = estimate(ownLook(board, centers), fear);
  let s = 0;
  for (let i = 0; i < p.length; i++) if (board.shipAt[i] >= 0 && p[i] > 0) s += p[i];
  return s;
};

const directionOf = (map: SeaMap, delta: number): Direction => (['ong', 'chap', 'past', 'tepa'] as const).find((d) => stepOf(map, d) === delta)!;

function pickSuzish(board: Board, centers: readonly number[], fear: Bot): { ship: number; to: Direction } | null {
  const p = estimate(ownLook(board, centers), fear), risk = (i: number) => board.ships[i].place.cells.reduce((s, c) => s + p[c], 0) / board.ships[i].place.length;
  const ids = board.ships.map((_, i) => i).filter((i) => board.sailOptions(i).length).sort((a, b) => risk(b) - risk(a)).slice(0, 3);
  let best: { ship: number; to: Direction } | null = null, low = exposure(board, centers, fear) - 0.15;
  for (const i of ids) for (const place of board.sailOptions(i)) {
    const b = board.clone();
    b.moveShip(i, place);
    const v = exposure(b, centers, fear);
    if (v < low) { low = v; best = { ship: i, to: directionOf(board.map, place.cells[0] - board.ships[i].place.cells[0]) }; }
  }
  return best;
}

function pickSarob(board: Board, centers: readonly number[], fear: Bot, random: Random): number {
  const cells: number[] = [];
  for (let i = 0; i < board.map.size; i++) if (board.isClosed(i) && board.shipAt[i] < 0 && board.map.seenBy[i].some((d) => board.buoy[d])) cells.push(i);
  let best = -1, low = exposure(board, centers, fear) - 0.1;
  for (let t = 0; t < 6 && cells.length; t++) {
    const c = cells.splice(Math.floor(random() * cells.length), 1)[0], b = board.clone();
    b.phantom = c;
    const v = exposure(b, centers, fear);
    if (v < low) { low = v; best = c; }
  }
  return best;
}

/**
 * Botning bitta navbati. Har `yield` — bitta amal: chaqiruvchi uni bajarib, davom ettiradi.
 * `look` har safar yangi ko'rinishni beradi. `fear` — himoyada raqib qanday o'ylaydi deb hisoblanadi.
 */
export function* takeTurn(look: () => PlayerView, map: SeaMap, bot: Bot, fear: Bot, random: Random): Generator<Action, void> {
  const { buoys } = config.modes[look().mode], foe = () => foeLook(look(), map, buoys), mine = () => Board.load(map, look().mine, buoys);
  const centers = () => look().watched.map((s) => s.center), has = (kind: Ability) => look().abilities.includes(kind);
  const can = (kind: Ability) => { const v = look(), b = mine(); return abilityReason(kind, { ...v, afloat: (l) => b.hasClass(l) }) === null; };
  const start = look(), { round, rules, me } = start;
  bot.known ??= [...start.known];

  if (start.shots === 0) {
    if (rules.freeSarobEvery && round % rules.freeSarobEvery === 0 && !look().free[0] && mine().phantom < 0) {
      const cell = pickSarob(mine(), centers(), fear, random);
      if (cell >= 0) yield { type: 'sarob', cell, free: true };
    }
    if (rules.freeSuzishEvery && round % rules.freeSuzishEvery === 0 && !look().free[1]) {
      const move = pickSuzish(mine(), centers(), fear);
      if (move) yield { type: 'suzish', ...move, free: true };
    }
    if (rules.relocateAtLost && !look().relocated && mine().lost >= rules.relocateAtLost) yield { type: 'kochish' };

    // Yordamchi amal: navbatni olmaydi, bir navbatda bittadan ko'p emas
    const attacks = has('yaylim') || has('torpeda');
    if (!look().supported && (!attacks || (round > 2 && random() < 0.45))) {
      const r = random();
      let sarob = -1;
      if (r < 0.4 && can('sonar')) yield { type: 'sonar', center: pickSonar(foe(), bot) };
      else if (r < 0.7 && can('sarob') && mine().phantom < 0 && (sarob = pickSarob(mine(), centers(), fear, random)) >= 0) yield { type: 'sarob', cell: sarob };
      else if (can('suzish')) { const move = pickSuzish(mine(), centers(), fear); if (move) yield { type: 'suzish', ...move }; }
    }

    if (can('yaylim')) yield { type: 'yaylim', cells: pickYaylim(foe(), bot, random) };
    else if (can('torpeda') && (!has('yaylim') || !mine().hasClass(4) || random() < 0.3)) {
      const { line, score } = pickTorpedo(foe(), bot);
      if (score > 0.6) yield { type: 'torpeda', line };
    }
  }
  while (look().turn === me && look().round === round && look().winner === null) {
    const known = bot.known.shift(), now = foe();
    yield { type: 'oq', cell: known !== undefined && isClosed(now, known) ? known : pickShot(now, bot, random, look().buoysHidden) };
  }
}
