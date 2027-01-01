// MUZLATILGAN NAMUNA. Balans shu yadroda topilgan; src/core va src/bots undan farq qilmasligi testda tekshiriladi.
// Bitta jang (yoki bir tomonlama "topib tugatish") simulyatsiyasi. Ishchi oqimlar `run` ni chaqiradi.
import { CFG, Board, getMap, makeRng, randomFleet } from './engine.mjs';
import { bestTorpedo, makeBot, pickShot, useSarob, useSonar, useSuzish, useYaylim } from './bots.mjs';

const { pressure: PRESSURE, abilities: AB } = CFG;
const ATTACKS = ['yaylim', 'torpeda'];

// sides[i]: { bot, botTune, abilities, fleet, pressure, scouted }, bossRules faqat 1-tomonga (raqibga) tegishli.
// scouted — Saqo razvedkasi: raqibning shuncha kateri joyi jang boshidan ma'lum
export function duel(map, rnd, { mode, sides, first = 0, bossRules = {} }) {
  const M = CFG.modes[mode], maxShots = bossRules.maxShotsPerTurn ?? M.maxShotsPerTurn ?? Infinity;
  const S = sides.map((s, i) => ({
    board: new Board(map, randomFleet(map, s.fleet ?? M.fleet, rnd), { buoys: M.buoys }), bot: makeBot(s.bot, s.botTune),
    abilities: s.abilities ?? M.abilities, pressure: s.pressure ?? (i === first ? 0 : M.secondPlayerPressure), phantomTurns: 0, used: {},
  }));
  sides.forEach((s, i) => { S[i].known = S[1 - i].board.ships.filter((x) => x.place.L === 1).slice(0, s.scouted ?? 0).map((x) => x.place.cells[0]); });
  let shots = 0, relocated = false;
  for (let round = 1; round <= 80; round++) for (const s of [first, 1 - first]) {
    const me = S[s], foe = S[1 - s], boss = s === 1 ? bossRules : {};
    me.pressure = Math.min(PRESSURE.max, me.pressure + PRESSURE.perTurn);
    if (me.phantomTurns && --me.phantomTurns === 0 && me.board.phantom >= 0) me.board.clearPhantom();
    const can = (k) => me.abilities.includes(k) && me.pressure >= AB[k].cost && (AB[k].shipLength === null || me.board.hasClass(AB[k].shipLength));
    const pay = (k) => { me.pressure -= AB[k].cost; me.used[k] = (me.used[k] || 0) + 1; };
    const setPhantom = () => useSarob(me.board, foe.bot, rnd) && (me.phantomTurns = AB.sarob.enemyTurns);

    if (boss.freeSarobEvery && round % boss.freeSarobEvery === 0 && me.board.phantom < 0) setPhantom();
    if (boss.freeSuzishEvery && round % boss.freeSuzishEvery === 0) useSuzish(me.board, foe.bot);
    if (boss.relocateAtLost && !relocated && me.board.lost() >= boss.relocateAtLost) relocated = me.board.relocateIntact(rnd);

    // Yordamchi amal: navbatni olmaydi, bir navbatda bittadan ko'p emas
    const attacks = ATTACKS.some((k) => me.abilities.includes(k));
    if (!attacks || (round > 2 && rnd() < 0.45)) {
      const r = rnd();
      if (r < 0.4 && can('sonar')) { useSonar(foe.board, me.bot); pay('sonar'); }
      else if (r < 0.7 && can('sarob') && me.board.phantom < 0 && setPhantom()) pay('sarob');
      else if (can('suzish') && useSuzish(me.board, foe.bot)) pay('suzish');
    }

    const sunkBefore = foe.board.ships.filter((x) => x.sunk).length;
    let used = 0, hit = true;
    if (can('yaylim')) { pay('yaylim'); hit = useYaylim(foe.board, me.bot, rnd); used = 1; }
    else if (can('torpeda') && (!me.abilities.includes('yaylim') || !me.board.hasClass(4) || rnd() < 0.3)) {
      const t = bestTorpedo(foe.board, me.bot);
      if (t.score > 0.6) { pay('torpeda'); hit = foe.board.torpedo(t.line); used = 1; }
    }
    const hideBuoys = s === 0 && !!bossRules.hideBuoysEvery && round % bossRules.hideBuoysEvery === 0;
    while (hit && used < maxShots && foe.board.left > 0) {
      used++; shots++;
      const known = me.known.shift();
      hit = foe.board.shoot(known !== undefined && foe.board.isClosed(known) ? known : pickShot(foe.board, me.bot, rnd, { hideBuoys })) !== 'miss';
    }
    foe.pressure = Math.min(PRESSURE.max, foe.pressure + PRESSURE.perOwnShipSunk * (foe.board.ships.filter((x) => x.sunk).length - sunkBefore));
    if (foe.board.left === 0) return { win: s, rounds: round, left: me.board.left, shots, sunk: S.flatMap((x) => x.board.ships.filter((y) => y.sunk).map((y) => y.place.L)), used: S.map((x) => x.used), loserOpened: me.board.opened + me.board.lost() };
  }
  throw new Error('Jang 80 raundda tugamadi — qoidalarda xato bor');
}

// Bitta tomonning raqib flotini qobiliyatsiz topib tugatishi
export function solo(map, rnd, { mode, bot }) {
  const M = CFG.modes[mode], board = new Board(map, randomFleet(map, M.fleet, rnd), { buoys: M.buoys }), b = makeBot(bot);
  let turns = 0, shots = 0;
  const foundAt = board.ships.map(() => 0); // har bir kema nechanchi navbatda birinchi marta tegilgani
  while (board.left > 0) {
    turns++;
    for (let k = 0; k < (M.maxShotsPerTurn ?? Infinity) && board.left > 0; k++) {
      shots++;
      const result = board.shoot(pickShot(board, b, rnd));
      board.ships.forEach((x, i) => { if (!foundAt[i] && x.left < x.place.L) foundAt[i] = turns; });
      if (result === 'miss') break;
    }
  }
  // seenBy: kemani o'rtacha nechta qo'shni katak "ko'radi"
  const ships = board.ships.map((x, i) => ({ L: x.place.L, level: x.place.level, seenBy: x.place.cells.reduce((a, c) => a + map.seenBy[c].length, 0) / x.place.L, foundAt: foundAt[i] }));
  return { turns, shots, ships };
}

export function run({ kind, games, seed, maps, setup }) {
  const rnd = makeRng(seed), out = [];
  for (let g = 0; g < games; g++) out.push((kind === 'solo' ? solo : duel)(getMap(maps[g % maps.length]), rnd, setup));
  return out;
}
