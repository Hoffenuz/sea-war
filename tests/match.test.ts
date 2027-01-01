import { describe, expect, it } from 'vitest';
import config from '../config/sozlamalar.json' with { type: 'json' };
import { makeBot, takeTurn } from '../src/bots/bots.ts';
import { type MapName, mapByName, randomFleet, readFleet } from '../src/core/map.ts';
import { type GameEvent, Match, type Player, eventsFor } from '../src/core/match.ts';
import { createRandom } from '../src/core/rng.ts';

const { mavj } = config.modes;
const start = (seed: number, extra: { pressure?: number } = {}) => {
  const name = mavj.maps[seed % mavj.maps.length] as MapName, map = mapByName(name), rnd = createRandom(seed), side = () => ({ fleet: randomFleet(map, mavj.fleet, rnd)!, ...extra });
  return { map, rnd, match: new Match({ mode: 'mavj', map: name, seed, first: (seed % 2) as Player, sides: [side(), side()] }) };
};
/** Botlar o'ynaydi; har amaldan keyin `after` chaqiriladi */
function play(seed: number, after: (match: Match, events: GameEvent[], by: Player) => void | boolean) {
  const { map, rnd, match } = start(seed), bots = [makeBot('kapitan'), makeBot('shturman')];
  while (match.winner === null) {
    const me = match.turn;
    for (const action of takeTurn(() => match.view(me), map, bots[me], bots[1 - me], rnd)) if (after(match, match.apply(me, action), me) === false) return match;
  }
  return match;
}

describe('raqib siri', () => {
  it("faqat yashirin narsasi farq qiladigan ikki holat raqibga bir xil ko'rinadi", () => {
    let compared = 0;
    for (let seed = 1; seed <= 60; seed++) play(seed, (match) => {
      if (match.winner !== null) return;
      const view = JSON.stringify(match.view(0)), state = match.save(), hidden = state.sides[1];
      const twin = (change: (m: Match, s: typeof state) => void) => { const s = structuredClone(state); change(match, s); return Match.load(s); };
      // Bosim, tekin harakatlar, Sarob muddati
      const other = twin((_, s) => { s.sides[1].pressure = (hidden.pressure + 3) % 9; s.sides[1].phantomTurns = 2; if (s.turn === 1) { s.supported = !s.supported; s.free = [true, true]; } });
      expect(JSON.stringify(other.view(0))).toBe(view);
      // Hech bir raqam yoki sonar sezmaydigan joyga suzgan kema va soxta bo'lak
      const board = match.board(1), sees = (c: number) => match.map.seenBy[c].some((d) => board.buoy[d] || board.fell[d]) || match.view(0).sonars.some((s) => Math.abs((s.center % 10) - (c % 10)) < 2 && Math.abs(Math.floor(s.center / 10) - Math.floor(c / 10)) < 2);
      board.ships.forEach((ship, i) => { for (const place of board.sailOptions(i)) if (![...ship.place.cells, ...place.cells].some(sees)) {
        expect(JSON.stringify(twin((_, s) => { s.sides[1].board.ships[i] = [...place.cells]; }).view(0))).toBe(view);
        compared++;
      } });
    });
    expect(compared).toBeGreaterThan(500);
  });

  it("ko'rinishda va voqealarda raqibning topilmagan kemasi, bosimi yoki yashirin harakati yo'q", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) play(seed, (match, events, by) => {
      const view = match.view(0);
      if (match.winner === null) {
        expect(view.foe.revealed).toBeNull();
        expect(Object.keys(view.foe).sort()).toEqual(['afloat', 'buoys', 'fell', 'hit', 'revealed', 'sunk', 'water']);
        for (const ship of view.foe.sunk) for (const c of ship) expect(match.board(1).hit[c]).toBe(2);
      }
      for (const e of eventsFor(events, 0)) { seen.add(e.type); if (['sarob', 'suzish', 'kochish', 'sarob-tugadi'].includes(e.type)) expect((e as { by: Player }).by).toBe(0); }
      for (const e of events) if (by === 1 && (e.type === 'sarob' || e.type === 'suzish')) seen.add('raqib ' + e.type);
    });
    expect([...seen]).toEqual(expect.arrayContaining(['oq', 'torpeda', 'sonar', 'ozgarish', 'navbat', 'tamom', 'raqib sarob', 'raqib suzish']));
  });
});

describe('navbat va qobiliyatlar', () => {
  it("bo'sh o'q navbatni o'tkazadi, tegsa uch o'qgacha davom etadi", () => {
    const { match } = start(2), foe = match.board(1), pieces = [...foe.shipAt].flatMap((s, c) => (s >= 0 ? [c] : []));
    expect(match.check(1, { type: 'oq', cell: 0 })).toBe('navbat');
    for (const [i, c] of pieces.slice(0, 3).entries()) { expect([match.turn, match.shots]).toEqual([0, i]); match.apply(0, { type: 'oq', cell: c }); }
    expect(match.turn).toBe(1);
    expect(match.check(0, { type: 'oq', cell: pieces[4] })).toBe('navbat');
  });

  it("bosim: +1 har navbatda, ikkinchi yurgan 2 bilan boshlaydi, narx yechiladi, chegara 8", () => {
    const { match } = start(2);
    expect([match.pressure(0), match.pressure(1)]).toEqual([1, 2]);
    expect(match.check(0, { type: 'sonar', center: 44 })).toBe('bosim');
    match.skip(0);
    expect(match.pressure(1)).toBe(3);
    match.apply(1, { type: 'sonar', center: 44 });
    expect(match.pressure(1)).toBe(1);
    expect(match.turn).toBe(1); // yordamchi amal navbatni olmaydi
    expect(match.check(1, { type: 'suzish', ship: 0, to: 'ong' })).toBe('bittadan');
    for (let i = 0; i < 30; i++) match.skip(match.turn);
    expect(match.pressure(0)).toBe(8);
  });

  it("Sarob raqibning uch navbatidan keyin tarqaladi va raqibga aytilmaydi", () => {
    const { match } = start(2, { pressure: 5 }), board = match.board(0), cell = [...board.shipAt].findIndex((s, c) => s < 0 && board.isClosed(c));
    match.apply(0, { type: 'sarob', cell });
    for (let turn = 0; turn < 3; turn++) { match.skip(0); expect(board.phantom).toBe(cell); const events = match.skip(1); if (turn === 2) { expect(events.map((e) => e.type)).toContain('sarob-tugadi'); expect(eventsFor(events, 1).map((e) => e.type)).not.toContain('sarob-tugadi'); } }
    expect(board.phantom).toBe(-1);
  });
});

it("saqlangan jang o'sha joydan aynan davom etadi", () => {
  for (let seed = 1; seed <= 20; seed++) {
    let steps = 0;
    const half = play(seed, () => ++steps < 12), copy = Match.load(JSON.parse(JSON.stringify(half.save())));
    expect(copy.save()).toEqual(half.save());
    expect(copy.view(0)).toEqual(half.view(0));
    if (half.winner !== null) continue;
    const cell = [...Array(100).keys()].find((c) => half.board(half.turn ? 0 : 1).isClosed(c))!, by = half.turn;
    expect(copy.apply(by, { type: 'oq', cell })).toEqual(half.apply(by, { type: 'oq', cell }));
    expect(copy.save()).toEqual(half.save());
  }
});

it("begona flot tekshiriladi", () => {
  const map = mapByName('borsakelmas'), fleet = randomFleet(map, mavj.fleet, createRandom(3))!.map((p) => [...p.cells]);
  expect(readFleet(map, mavj.fleet, fleet)).toHaveLength(10);
  expect(readFleet(map, mavj.fleet, fleet.slice(1))).toBeNull();
  expect(readFleet(map, mavj.fleet, [fleet[0].map((c) => c + 500), ...fleet.slice(1)])).toBeNull();
  expect(readFleet(map, mavj.fleet, [...fleet.slice(0, 9), [...fleet[0].slice(0, 1)]])).toBeNull(); // ustma-ust
});
