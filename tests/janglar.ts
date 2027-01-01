// Bir xil urug'dan boshlangan jang eski namunada va o'yin yadrosida bir xil tugashi kerak: bot qarorlari ham, natija ham.
import { expect, it } from 'vitest';
import config from '../config/sozlamalar.json' with { type: 'json' };
import type { MapName } from '../src/core/map.ts';
import { type DuelSetup, duel } from '../tools/balans/duel.ts';
import { mapByName } from '../src/core/map.ts';
import { createRandom } from '../src/core/rng.ts';
import * as oldEngine from './namuna/engine.mjs';
import * as old from './namuna/duel.mjs';

function same(map: MapName, seed: number, setup: DuelSetup, note: string) {
  const now = duel(mapByName(map), createRandom(seed), setup), before = (old.duel as (...a: unknown[]) => unknown)(oldEngine.getMap(map), oldEngine.makeRng(seed), setup);
  expect(now, note).toEqual(before);
}

/** Sinov to'rt faylga bo'lingan: ular alohida oqimlarda birga yuradi */
export function duels(part: number): void {
  it(`mavj va tezkor, hamma qobiliyat: ${part}-bo'lak`, () => {
    for (let g = 0; g < 150; g++) {
      const mode = g % 3 === 2 ? 'tezkor' : 'mavj', { maps } = config.modes[mode], bots = ['shturman', 'kapitan', 'matros'] as const;
      same(maps[g % maps.length] as MapName, part * 10_000 + g, { mode, first: (g % 2) as 0 | 1, sides: [{ bot: bots[g % 3] }, { bot: bots[(g >> 1) % 3] }] }, `${mode} #${g}`);
    }
  });
  it(`kampaniyaning 25 jangi, boss qoidalari bilan: ${part}-bo'lak`, () => {
    for (let k = 0; k < 4; k++) for (const [i, b] of config.campaign.battles.entries()) {
      const battle = b as typeof b & { fleet?: number[]; enemyFleet?: number[]; rules?: object; botTune?: object };
      const setup = { mode: battle.mode, bossRules: battle.rules ?? {}, sides: [{ bot: 'shturman', abilities: battle.player, fleet: battle.fleet, scouted: k % 2 ? 2 : 0 }, { bot: battle.bot, botTune: battle.botTune, abilities: battle.enemy, fleet: battle.enemyFleet ?? battle.fleet }] } as DuelSetup;
      same(battle.map as MapName, part * 100_000 + k * 100 + i, setup, `${battle.id} #${k}`);
    }
  });
}
