// TypeScript yadro eski namuna (tests/namuna) bilan aynan bir xil ishlashi kerak.
import { describe, expect, it } from 'vitest';
import config from '../config/sozlamalar.json' with { type: 'json' };
import { Board, type FlowStep } from '../src/core/board.ts';
import { createMap, mapByName, randomFleet, type MapName } from '../src/core/map.ts';
import { createRandom } from '../src/core/rng.ts';
import * as reference from './namuna/engine.mjs';

const { modes } = config;
const list = (a: ArrayLike<number>) => Array.from(a);

function expectSame(board: Board, ref: InstanceType<typeof reference.Board>, note: string) {
  for (const key of ['water', 'buoy', 'fell', 'hit', 'shipAt'] as const) expect(list(board[key]), `${note}: ${key}`).toEqual(list(ref[key]));
  expect([board.left, board.phantom], note).toEqual([ref.left, ref.phantom]);
}

describe('yadro namuna bilan bir xil', () => {
  for (const mode of ['mavj', 'tezkor', 'klassik'] as const) it(`${mode}: tasodifiy janglar`, () => {
    const games = mode === 'klassik' ? 100 : 500, names = modes[mode].maps as MapName[];
    for (let g = 0; g < games; g++) {
      const name = names[g % names.length], map = mapByName(name), refMap = reference.getMap(name), note = `${name} #${g}`;
      const fleet = randomFleet(map, modes[mode].fleet, createRandom(g + 1))!, refFleet = reference.randomFleet(refMap, modes[mode].fleet, reference.makeRng(g + 1));
      expect(fleet.map((p) => p.cells)).toEqual(refFleet!.map((p: { cells: number[] }) => p.cells));
      const board = new Board(map, fleet, modes[mode].buoys), ref = new reference.Board(refMap, refFleet!, { buoys: modes[mode].buoys });
      const rnd = createRandom(g * 7 + 3), pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
      while (board.left > 0) {
        const x = rnd(), closed = list(board.water).map((_, i) => i).filter((i) => board.isClosed(i)), empty = closed.filter((i) => board.shipAt[i] < 0);
        const moves = board.ships.flatMap((_, i) => board.sailOptions(i).map((p) => [i, p] as const));
        if (x < 0.15 && moves.length) {
          const [i, place] = pick(moves);
          board.moveShip(i, place);
          ref.moveShip(i, refMap.placements[place.length]!.find((p: { cells: number[] }) => p.cells.join() === place.cells.join()));
        } else if (x < 0.25 && board.phantom < 0 && empty.length) {
          board.placePhantom(pick(empty));
          ref.phantom = board.phantom;
        } else if (x < 0.28 && board.phantom >= 0) {
          board.clearPhantom();
          ref.clearPhantom();
        } else if (x < 0.34) {
          const k = Math.floor(rnd() * map.torpedoLines.length);
          expect(board.torpedo(map.torpedoLines[k]).result !== 'miss').toBe(ref.torpedo(refMap.lines[k]!));
        } else {
          const cell = pick(closed);
          expect(board.shoot(cell)).toBe(ref.shoot(cell));
        }
        expectSame(board, ref, note);
      }
    }
  });
});

describe('suv oqimi ro\'yxati', () => {
  it('har ochilgan katak bir marta, manbasidan keyin keladi va pastga tushishni bildiradi', () => {
    const names = modes.mavj.maps as MapName[];
    for (let g = 0; g < 200; g++) {
      const map = mapByName(names[g % names.length]), rnd = createRandom(g + 900), board = new Board(map, randomFleet(map, modes.mavj.fleet, rnd)!);
      while (board.left > 0) {
        const closed = list(board.water).map((_, i) => i).filter((i) => board.isClosed(i)), before = board.water.slice(), flow: FlowStep[] = [];
        board.shoot(closed[Math.floor(rnd() * closed.length)], flow);
        const opened = list(board.water).map((_, i) => i).filter((i) => board.water[i] && !before[i]);
        expect(flow.map((s) => s.cell).sort((a, b) => a - b)).toEqual(opened);
        flow.forEach((s, k) => {
          if (s.from < 0) return;
          expect(before[s.from] || flow.slice(0, k).some((q) => q.cell === s.from)).toBeTruthy();
          expect(map.around[s.from]).toContain(s.cell);
          expect(s.fall).toBe(map.level[s.cell] < map.level[s.from]);
          expect(map.level[s.cell]).toBeLessThanOrEqual(map.level[s.from]); // yuqoriga chiqmaydi
        });
      }
    }
  });

  it('hujjatdagi misol: B2 dan suv C ustuniga va D1, D2 ga yetadi, D3 yopiq qoladi', () => {
    const map = createMap(['221100', '221100', '221100'], 1), kater = map.placements[1].find((p) => p.cells[0] === 15)!;
    const board = new Board(map, [kater]), show = () => [0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5].map((c) => { const i = r * 6 + c; return board.buoy[i] ? board.number(i) : board.water[i] ? '~' : '.'; }).join('')).join(' ');
    board.shoot(7);
    expect(show()).toBe('~~~~.. ~0~~.. ~~~...');
    board.shoot(10);
    expect(show()).toBe('~~~~~~ ~0~~0~ ~~~.~~');
  });
});
