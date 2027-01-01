// Balans o'lchovi. Ishlatish (loyiha papkasidan):
//   node tools/balans/measure.mjs                 — hammasi
//   node tools/balans/measure.mjs tekshir qoidalar xaritalar xavf strategiya navbat kampaniya   — keraklilari
// Muhit o'zgaruvchisi OQIM — parallel oqimlar soni (odatda protsessordagidan 2 ta kam, ko'pi bilan 10).
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import CFG from '../../config/sozlamalar.json' with { type: 'json' };
import { Board } from '../../src/core/board.ts';
import { mapByName, randomFleet } from '../../src/core/map.ts';
import { createRandom } from '../../src/core/rng.ts';

const THREADS = +process.env.OQIM || Math.max(1, Math.min(10, availableParallelism() - 2)), PARTS = process.argv.slice(2), want = (p) => !PARTS.length || PARTS.includes(p);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (x) => `${Math.round(100 * x)}%`;
const quantile = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)];
const beats = (a, b) => { let w = 0; for (const x of a) for (const y of b) w += x < y ? 1 : x === y ? 0.5 : 0; return w / (a.length * b.length); };

// Ishlar 100 o'yinlik bo'laklarga bo'linadi: oqimlar bir tekis band bo'ladi
async function pool(jobs) {
  const queue = jobs.flatMap((job, i) => Array.from({ length: Math.ceil(job.games / 100) }, (_, k) => ({ i: [i, k], job: { ...job, games: Math.min(100, job.games - 100 * k), seed: job.seed * 1000 + k } })));
  const parts = jobs.map(() => []);
  await Promise.all(Array.from({ length: Math.min(THREADS, queue.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL('./worker.mjs', import.meta.url));
    const next = () => { const j = queue.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', ({ i: [job, k], result }) => { parts[job][k] = result; next(); }); w.on('error', fail); next();
  })));
  return parts.map((p) => p.flat());
}

const failures = [];
const need = (ok, text) => { if (!ok) failures.push(text); };

if (want('tekshir')) {
  const rnd = createRandom(1);
  for (const [name, rows] of Object.entries(CFG.maps)) need(rows.every((r) => r.length === rows.length && /^[012#]+$/.test(r)), `Xarita noto'g'ri: ${name}`);
  for (const [name, m] of Object.entries(CFG.modes)) for (const x of m.maps) {
    need(CFG.maps[x]?.length === m.size, `${name}: ${x} o'lchami mos emas`);
    need(Array.from({ length: 200 }, () => randomFleet(mapByName(x), m.fleet, rnd, 20)).every(Boolean), `${name}: flot ${x} xaritasiga ishonchli sig'maydi`);
  }
  const ids = new Set(), all = Object.keys(CFG.abilities);
  for (const b of CFG.campaign.battles) {
    need(!ids.has(b.id), `Takror jang: ${b.id}`); ids.add(b.id);
    need(CFG.modes[b.mode] && CFG.bots[b.bot] && CFG.maps[b.map]?.length === CFG.modes[b.mode].size, `${b.id}: rejim, bot yoki xarita noto'g'ri`);
    for (const f of [b.fleet, b.enemyFleet]) if (f) need(Array.from({ length: 200 }, () => randomFleet(mapByName(b.map), f, rnd, 20)).every(Boolean), `${b.id}: flot sig'maydi`);
    for (const k of [...b.player, ...b.enemy]) need(all.includes(k), `${b.id}: noma'lum qobiliyat ${k}`);
  }
  need(ids.size * CFG.campaign.seaLevelPerBattle === 100, 'Dengiz sathi 100% ga yetmaydi');
  for (const [L, s] of Object.entries(CFG.ships)) need(CFG.modes.mavj.fleet.filter((x) => x === +L).length === s.names.length, `${L} katakli kemalar nomi soni mos emas`);
  // Yadro qoidalari har o'qdan keyin saqlanishi kerak
  for (let g = 0; g < 400; g++) {
    const name = CFG.modes.mavj.maps[g % CFG.modes.mavj.maps.length], map = mapByName(name), b = new Board(map, randomFleet(map, CFG.modes.mavj.fleet, rnd));
    while (b.left > 0) {
      const closed = Array.from({ length: map.size }, (_, i) => i).filter((i) => b.isClosed(i)), sail = b.ships.flatMap((_, i) => b.sailOptions(i).map((p) => [i, p]));
      const empty = closed.filter((i) => b.shipAt[i] < 0), any = (a) => a[Math.floor(rnd() * a.length)], x = rnd();
      if (x < 0.15 && sail.length) b.moveShip(...any(sail));
      else if (x < 0.3 && b.phantom < 0 && empty.length) b.phantom = any(empty);
      else if (x < 0.35) b.torpedo(any(map.torpedoLines));
      else if (x < 0.37) b.relocateIntact(rnd);
      else if (x < 0.4 && b.phantom >= 0) b.clearPhantom();
      else b.shoot(any(closed));
      need(b.phantom < 0 || (b.isClosed(b.phantom) && b.shipAt[b.phantom] < 0), `${name}: soxta bo'lak ochiq yoki kemali katakda qoldi`);
      for (let i = 0; i < map.size; i++) {
        need(!(b.water[i] && b.shipAt[i] >= 0), `${name}: suv kema ustini ochib qo'ydi`);
        if (b.buoy[i] && b.water[i] && b.number(i) === 0) need(map.reach[i].every((j) => b.water[j] || b.hit[j]), `${name}: 0 raqamli buydan suv oqmadi`);
        need(b.number(i) <= (b.phantom < 0 ? 6 : 7), `${name}: raqam chegaradan katta`);
      }
      if (failures.length) break;
    }
  }
  console.log(failures.length ? `SOZLAMADA XATO:\n  ${failures.join('\n  ')}` : `Sozlamalar to'g'ri: ${Object.keys(CFG.maps).length} xarita, ${ids.size} jang, ${all.length} qobiliyat. Yadro 400 o'yinda qoidani buzmadi.`);
}

if (want('qoidalar')) {
  const bots = Object.keys(CFG.bots), modes = Object.keys(CFG.modes);
  const res = await pool(modes.flatMap((mode, m) => bots.map((bot, b) => ({ kind: 'solo', games: 400, seed: 100 + m * 10 + b, maps: CFG.modes[mode].maps, setup: { mode, bot } }))));
  console.log('\nREJIMLAR: raqib flotini qobiliyatsiz topib tugatish (navbat, qavsda o\'q)');
  modes.forEach((mode, m) => {
    const r = res.slice(m * bots.length, (m + 1) * bots.length), T = r.map((x) => x.map((y) => y.turns));
    console.log(`  ${mode.padEnd(8)} ${bots.map((b, i) => `${b} ${avg(T[i]).toFixed(1)} (${avg(r[i].map((y) => y.shots)).toFixed(0)})`).join(', ')} | kapitan matrosni ${pct(beats(T[2], T[0]))}, kapitan shturmanni ${pct(beats(T[2], T[1]))} yutadi`);
  });
}

if (want('xaritalar')) {
  const names = [...CFG.modes.mavj.maps, ...CFG.modes.tezkor.maps], mode = (n) => (CFG.modes.mavj.maps.includes(n) ? 'mavj' : 'tezkor');
  const res = await pool(names.flatMap((n, i) => ['shturman', 'kapitan'].map((bot, b) => ({ kind: 'solo', games: 300, seed: 300 + i * 10 + b, maps: [n], setup: { mode: mode(n), bot } }))));
  console.log('\nXARITALAR: navbat shturman / kapitan | kataklar chuqur-o\'rta-sayoz-qoya | joylashuvlar soni 4-3-2-1 katakli');
  names.forEach((n, i) => { const m = mapByName(n), cnt = (l) => m.level.filter((x) => x === l).length;
    console.log(`  ${n.padEnd(12)} ${avg(res[2 * i].map((x) => x.turns)).toFixed(1)} / ${avg(res[2 * i + 1].map((x) => x.turns)).toFixed(1)} | ${[0, 1, 2, -1].map(cnt).join('-')} | ${[4, 3, 2, 1].map((L) => m.placements[L].length).join('-')}`); });
}

if (want('xavf')) {
  const res = (await pool(Array.from({ length: 6 }, (_, i) => ({ kind: 'solo', games: 500, seed: 500 + i, maps: CFG.modes.mavj.maps, setup: { mode: 'mavj', bot: 'shturman' } })))).flat().flatMap((x) => x.ships);
  const at = (list) => avg(list.map((x) => x.foundAt)).toFixed(1);
  console.log("\nJOYLASHTIRISH XAVFI: kema o'rtacha nechanchi navbatda topiladi\n  katak | chuqur, o'rta, sayoz | \"ko'radigan\" qo'shni 4 tagacha, 4–6, 6 dan ko'p");
  for (const L of [4, 3, 2, 1]) { const l = res.filter((x) => x.L === L);
    console.log(`  ${L}     | ${[0, 1, 2].map((v) => at(l.filter((x) => x.level === v))).join(', ')} | ${at(l.filter((x) => x.seenBy <= 4))}, ${at(l.filter((x) => x.seenBy > 4 && x.seenBy <= 6))}, ${at(l.filter((x) => x.seenBy > 6))}`); }
}

if (want('strategiya')) {
  const styles = { "qobiliyatsiz": [], "faqat Yaylim": ['yaylim'], "faqat Torpeda": ['torpeda'], "faqat yordam": ['sonar', 'sarob', 'suzish'], "hammasi": CFG.modes.mavj.abilities };
  const keys = Object.keys(styles), pairs = keys.flatMap((_, i) => keys.map((_, j) => [i, j])).filter(([i, j]) => i < j), games = 240;
  const res = await pool(pairs.flatMap(([i, j], k) => [0, 1].map((first) => ({ kind: 'duel', games, seed: 700 + k * 10 + first, maps: CFG.modes.mavj.maps, setup: { mode: 'mavj', first, sides: [i, j].map((s) => ({ bot: 'shturman', abilities: styles[keys[s]] })) } }))));
  const win = keys.map(() => keys.map(() => null));
  pairs.forEach(([i, j], k) => { const w = [...res[2 * k], ...res[2 * k + 1]].filter((x) => x.win === 0).length / (2 * games); win[i][j] = w; win[j][i] = 1 - w; });
  console.log(`\nSTRATEGIYALAR: qatordagisi ustundagisini necha foiz yutadi (±5%)\n  ${''.padEnd(14)}${keys.map((k) => k.padStart(15)).join('')}`);
  keys.forEach((k, i) => console.log(`  ${k.padEnd(14)}${keys.map((_, j) => (win[i][j] === null ? '-' : pct(win[i][j])).padStart(15)).join('')}`));
}

if (want('navbat')) {
  const starts = [0, 1, 2, 3];
  const res = await pool(starts.map((p, k) => ({ kind: 'duel', games: 1500, seed: 900 + k, maps: CFG.modes.mavj.maps, setup: { mode: 'mavj', sides: [{ bot: 'shturman', pressure: 0 }, { bot: 'shturman', pressure: p }] } })));
  console.log('\nBIRINCHI YURISH: ikkinchi o\'yinchining boshlang\'ich bosimi → birinchi yurgan necha foiz yutadi (±2,5%)');
  starts.forEach((p, k) => { const r = res[k], t = r.map((x) => x.rounds);
    console.log(`  +${p}: ${pct(r.filter((x) => x.win === 0).length / r.length)} | navbat ${avg(t).toFixed(1)} (ko'pincha ${quantile(t, 0.1)}–${quantile(t, 0.9)}) | g'olibda qolgan bo'lak ${avg(r.map((x) => x.left)).toFixed(1)} | mag'lub ochgan katak ${avg(r.map((x) => x.loserOpened)).toFixed(0)}`); });
}

if (want('kampaniya')) {
  const { battles, stars: st, assist } = CFG.campaign, A = CFG.animation, THINK = 12; // THINK — o'yinchi bir raundda o'ylash va nishonga olishga sarflaydigan soniya (taxmin)
  const job = (b, seed, games, me) => ({ kind: 'duel', games, seed, maps: [b.map], setup: { mode: b.mode, bossRules: b.rules ?? {}, sides: [{ bot: 'shturman', abilities: b.player, fleet: b.fleet, ...me }, { bot: b.bot, botTune: b.botTune, abilities: b.enemy, fleet: b.enemyFleet ?? b.fleet }] } });
  const res = await pool(battles.flatMap((b, i) => [job(b, 2000 + i, 500, {}), job(b, 3000 + i, 200, { scouted: assist.scoutKaters })]));
  const used = (x, keys) => x.used.reduce((s, u) => s + keys.reduce((a, k) => a + (u[k] || 0), 0), 0), won = (r) => r.filter((x) => x.win === 0);
  const sum = { min: 0, all: 0, water: 0 };
  console.log("\nKAMPANIYA: o'rtacha o'yinchi (shturman boti o'rnida) yutishi ±4% | Saqo yordami bilan ±6% | raund | 2 va 3 yulduz ulushi g'alabalarda | daqiqa");
  battles.forEach((b, i) => {
    const r = res[2 * i], W = won(r), p = W.length / r.length, helped = won(res[2 * i + 1]).length / res[2 * i + 1].length;
    const segments = (b.fleet ?? CFG.modes[b.mode].fleet).reduce((s, x) => s + x, 0) + (b.enemyFleet ?? b.fleet ?? CFG.modes[b.mode].fleet).reduce((s, x) => s + x, 0);
    const min = avg(r.map((x) => x.shots * A.shotSec + (segments - x.left) * A.hitExtraSec + x.sunk.reduce((s, L) => s + (L === 1 ? A.sunkKaterSec : A.sunkSec), 0) + used(x, ['yaylim', 'torpeda']) * A.attackAbilitySec
      + used(x, ['sonar', 'sarob', 'suzish']) * A.supportAbilitySec + 2 * x.rounds * A.turnSwitchSec + A.victorySec + x.rounds * (THINK + A.botPauseSec))) / 60;
    const two = W.filter((x) => x.left >= st.two.minSegmentsLeft), three = two.filter((x) => x.rounds <= (b.starTurns ?? st.three.maxTurns[b.mode]));
    const tries = 1 + (1 - p) + (1 - p) ** 2 / helped; // ikki mag'lubiyatdan keyin yordam yoqiladi
    sum.min += min; sum.all += min * tries; sum.water += CFG.rewards.waterPerWin + (tries - 1) * CFG.rewards.waterPerOpenedCellOnLoss * avg(r.filter((x) => x.win === 1).map((x) => x.loserOpened));
    console.log(`  ${b.id} ${(b.boss ? 'BOSS ' : '') + b.title}`.padEnd(30) + `${pct(p).padStart(5)} | ${pct(helped).padStart(4)} | ${avg(r.map((x) => x.rounds)).toFixed(1).padStart(4)} | ${pct(two.length / W.length).padStart(4)} ${pct(three.length / W.length).padStart(4)} | ${min.toFixed(1)}`);
  });
  let left = sum.water; const raised = CFG.rewards.wreckPrices.filter((x) => (left -= x) >= 0).length;
  console.log(`  JAMI: birinchi urinishda ${sum.min.toFixed(0)} daqiqa, qayta urinishlar bilan ${sum.all.toFixed(0)} daqiqa | suv ${sum.water.toFixed(0)}, ya'ni ${CFG.rewards.wreckPrices.length} kemadan ${raised} tasi`);
}

if (failures.length) process.exitCode = 1;
