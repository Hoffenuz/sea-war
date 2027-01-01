// Bitta jang (yoki bir tomonlama "topib tugatish") simulyatsiyasi. O'yinning o'zi ishlatadigan yadro va botlar bilan.
// Ishchi oqimlar `run` ni chaqiradi.
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { type BotName, type BotTune, makeBot, pickShot, takeTurn } from '../../src/bots/bots.ts';
import { foeLook } from '../../src/bots/look.ts';
import { Board } from '../../src/core/board.ts';
import { type MapName, type SeaMap, mapByName, randomFleet } from '../../src/core/map.ts';
import { type Ability, Match, type ModeName, type Player, type SideRules } from '../../src/core/match.ts';
import { type Random, createRandom } from '../../src/core/rng.ts';

/** scouted — Saqo razvedkasi: raqibning shuncha kateri joyi jang boshidan ma'lum */
export interface DuelSide { bot: BotName; botTune?: BotTune; abilities?: Ability[]; fleet?: number[]; pressure?: number; scouted?: number }
/** bossRules faqat 1-tomonga (raqibga) tegishli */
export interface DuelSetup { mode: ModeName; sides: [DuelSide, DuelSide]; first?: Player; bossRules?: SideRules }
export interface SoloSetup { mode: ModeName; bot: BotName }

export function duel(map: SeaMap, random: Random, { mode, sides, first = 0, bossRules = {} }: DuelSetup) {
  const setups = sides.map((s, i) => ({ fleet: randomFleet(map, s.fleet ?? config.modes[mode].fleet, random)!, abilities: s.abilities, pressure: s.pressure, scouted: s.scouted, rules: i === 1 ? bossRules : {} }));
  const match = new Match({ mode, map, first, sides: [setups[0], setups[1]] }), bots = sides.map((s) => makeBot(s.bot, s.botTune)), used: Partial<Record<Ability, number>>[] = [{}, {}];
  let shots = 0;
  while (match.winner === null) {
    if (match.round > 80) throw new Error("Jang 80 raundda tugamadi — qoidalarda xato bor");
    const me = match.turn;
    for (const action of takeTurn(() => match.view(me), map, bots[me], bots[1 - me], random)) {
      if (action.type === 'oq') shots++;
      else if (action.type !== 'kochish' && !('free' in action && action.free)) used[me][action.type] = (used[me][action.type] ?? 0) + 1;
      match.apply(me, action, random);
    }
  }
  const win = match.winner, winner = match.board(win), sunk = ([0, 1] as const).flatMap((p) => match.board(p).ships.filter((s) => s.sunk).map((s) => s.place.length));
  return { win, rounds: match.round, left: winner.left, shots, sunk, used, loserOpened: winner.water.reduce((s, v) => s + v, 0) + winner.lost };
}

/** Bitta tomonning raqib flotini qobiliyatsiz topib tugatishi */
export function solo(map: SeaMap, random: Random, { mode, bot: name }: SoloSetup) {
  const { fleet, buoys, maxShotsPerTurn } = config.modes[mode], match = new Match({ mode, map, sides: [{ fleet: [] }, { fleet: randomFleet(map, fleet, random)! }] }), board: Board = match.board(1), bot = makeBot(name);
  let turns = 0, shots = 0;
  const foundAt = board.ships.map(() => 0); // har bir kema nechanchi navbatda birinchi marta tegilgani
  while (board.left > 0) {
    turns++;
    for (let k = 0; k < (maxShotsPerTurn ?? Infinity) && board.left > 0; k++) {
      shots++;
      const result = board.shoot(pickShot(foeLook(match.view(0), map, buoys), bot, random));
      board.ships.forEach((x, i) => { if (!foundAt[i] && x.left < x.place.length) foundAt[i] = turns; });
      if (result === 'miss') break;
    }
  }
  // seenBy: kemani o'rtacha nechta qo'shni katak "ko'radi"
  const ships = board.ships.map(({ place }, i) => ({ L: place.length, level: place.level, seenBy: place.cells.reduce((a, c) => a + map.seenBy[c].length, 0) / place.length, foundAt: foundAt[i] }));
  return { turns, shots, ships };
}

export type Job = { games: number; seed: number; maps: MapName[] } & ({ kind: 'solo'; setup: SoloSetup } | { kind: 'duel'; setup: DuelSetup });
export function run(job: Job) {
  const random = createRandom(job.seed), play = (map: SeaMap) => (job.kind === 'solo' ? solo(map, random, job.setup) : duel(map, random, job.setup));
  return Array.from({ length: job.games }, (_, g) => play(mapByName(job.maps[g % job.maps.length])));
}
