// MUZLATILGAN NAMUNA. Balans shu yadroda topilgan; src/core va src/bots undan farq qilmasligi testda tekshiriladi.
// Botlar faqat o'yinchi ko'radigan ma'lumotdan foydalanadi: suv, buy raqamlari, tegishlar, cho'kkan kemalar.
import { CFG } from './engine.mjs';

const BITS = Uint8Array.from({ length: 16 }, (_, i) => (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1) + ((i >> 3) & 1));

// tune — bitta jang uchun bot sozlamasini o'zgartirish (kampaniyadagi botTune)
export const makeBot = (name, tune) => ({ ...CFG.bots[name], ...tune, areas: [] });

// Har bir yopiq katakda kema bo'lagi bo'lish ehtimoli (yopiq bo'lmaganlarda -1).
// Barcha mumkin joylashuvlarga vazn beriladi va vaznlar raqamlarga mos kelguncha takroran tuzatiladi.
export function estimate(board, bot, { hideBuoys = false } = {}) {
  const { map } = board, { N, around, reach, placements } = map, p = new Float64Array(N);
  const remaining = [0, 0, 0, 0, 0];
  for (const s of board.ships) if (!s.sunk) remaining[s.place.L]++;

  const group = new Int8Array(N).fill(-1), groups = []; // yonma-yon tegishlar bitta kemaniki
  for (let i = 0; i < N; i++) if (board.hit[i] === 1 && group[i] < 0) {
    const cells = [], stack = [i]; group[i] = groups.length;
    while (stack.length) { const x = stack.pop(); cells.push(x); for (const j of around[x]) if (board.hit[j] === 1 && group[j] < 0) { group[j] = groups.length; stack.push(j); } }
    groups.push(cells);
  }

  const exact = new Int8Array(N).fill(-1), atLeastOne = new Uint8Array(N);
  if (board.buoysOn && !hideBuoys) for (let i = 0; i < N; i++) if (board.water[i]) {
    if (board.buoy[i]) exact[i] = board.number(i);
    else if (bot.readsStoppedWater && board.fell[i] && reach[i].some((j) => board.isClosed(j))) atLeastOne[i] = 1; // suv to'xtagan: yonida kema bor
  }

  const free = [null, [], [], [], []], target = groups.map(() => []), limits = new Map();
  const link = (key, entry, k) => { if (!limits.has(key)) limits.set(key, []); limits.get(key).push([entry, k]); };
  for (let L = 1; L <= 4; L++) for (const P of remaining[L] ? placements[L] : []) {
    let ok = true, g = -1, hits = 0;
    P.cells.forEach((c, k) => {
      if (board.hit[c] === 1) { hits |= 1 << k; if (g < 0) g = group[c]; else if (g !== group[c]) ok = false; }
      else if (!board.isClosed(c)) ok = false;
    });
    if (!ok || (g >= 0 && (BITS[hits] !== groups[g].length || hits === (1 << L) - 1))) continue;
    if (P.halo.some((c) => board.hit[c] === 1)) continue; // kemalar bir-biriga tegmaydi
    const seen = [];
    for (const [d, mask] of P.seen) {
      const k = BITS[mask & ~hits];
      if (exact[d] >= 0 && k > exact[d]) { ok = false; break; }
      if (k && (exact[d] >= 0 || atLeastOne[d])) seen.push([d, k]);
    }
    if (!ok) continue;
    const entry = { P, L, hits, w: 1 };
    (g >= 0 ? target[g] : free[L]).push(entry);
    for (const [d, k] of seen) link(d, entry, k);
    bot.areas.forEach((area, a) => { const k = P.cells.filter((c, q) => !(hits & (1 << q)) && area.has(c)).length; if (k) link(-1 - a, entry, k); });
  }

  for (const list of target) for (const e of list) e.w = remaining[e.L] / Math.max(1, free[e.L].length);
  const sum = (list) => list.reduce((s, e) => s + e.w, 0);
  const normalize = () => {
    const used = [0, 0, 0, 0, 0];
    for (const list of target) { const s = sum(list) || 1; for (const e of list) { e.w /= s; used[e.L] += e.w; } }
    for (let L = 1; L <= 4; L++) { const f = Math.max(0, remaining[L] - used[L]) / (sum(free[L]) || 1); for (const e of free[L]) e.w = Math.min(1, e.w * f); }
  };
  normalize();
  const areaCount = (area) => [...area].filter((c) => (board.shipAt[c] >= 0 && !board.hit[c]) || board.phantom === c).length;
  const rules = [...limits].map(([d, list]) => ({ list, least: d >= 0 && atLeastOne[d], want: d < 0 ? areaCount(bot.areas[-1 - d]) : exact[d] }));
  for (let it = 0; it < 14 && rules.length; it++) {
    for (const { list, least, want } of rules) {
      const s = list.reduce((a, [e, k]) => a + e.w * k, 0);
      if (least && s >= 1) continue;
      const f = (least ? 1 : want) / Math.max(s, 1e-9);
      for (const [e] of list) e.w = Math.min(1, e.w * f);
    }
    normalize();
  }
  for (const list of [...free.slice(1), ...target]) for (const e of list) e.P.cells.forEach((c, k) => { if (!(e.hits & (1 << k))) p[c] += e.w; });
  for (let i = 0; i < N; i++) p[i] = board.isClosed(i) ? Math.min(1, p[i]) : -1;
  return p;
}

export function pickShot(board, bot, rnd, { hideBuoys = false } = {}) {
  const { N, W, reach } = board.map, closed = [];
  for (let i = 0; i < N; i++) if (board.isClosed(i)) closed.push(i);
  if (bot.method === 'random') { // tegsa — yonidagi to'rt katakni sinaydi
    const near = [];
    for (let i = 0; i < N; i++) if (board.hit[i] === 1) for (const j of [i - W, i + W, i % W ? i - 1 : -1, (i + 1) % W ? i + 1 : -1]) if (j >= 0 && j < N && board.isClosed(j)) near.push(j);
    const list = near.length ? near : closed;
    return list[Math.floor(rnd() * list.length)];
  }
  const p = estimate(board, bot, { hideBuoys: hideBuoys || rnd() < bot.ignoreBuoysChance });
  let best = -1, top = -1;
  for (const c of closed) {
    const info = reach[c].filter((j) => board.isClosed(j)).length / 8;
    const score = p[c] + bot.infoWeight * (1 - p[c]) * info + rnd() * (bot.noise || 1e-4);
    if (score > top) { top = score; best = c; }
  }
  return best;
}

export function useYaylim(board, bot, rnd) {
  const p = estimate(board, bot), order = [];
  for (let i = 0; i < p.length; i++) if (p[i] >= 0) order.push([p[i] + rnd() * 1e-3, i]);
  order.sort((a, b) => b[0] - a[0]);
  let hits = 0;
  for (const [, c] of order.slice(0, CFG.abilities.yaylim.shots)) if (board.isClosed(c) && board.shoot(c) !== 'miss') hits++;
  return hits > 0;
}

export function bestTorpedo(board, bot) {
  const p = estimate(board, bot);
  let best = null, top = -1;
  for (const line of board.map.lines) {
    let alive = 1, s = 0;
    for (const c of line) if (p[c] >= 0) { s += alive * (p[c] + (1 - p[c]) * 0.035); alive *= 1 - p[c]; }
    if (s > top) { top = s; best = line; }
  }
  return { line: best, score: top };
}

export function useSonar(board, bot) { // eng noaniq 3×3 maydonni tanlaydi; raqam keyin ham jonli qoladi
  const p = estimate(board, bot), { W, H, level } = board.map, R = (CFG.abilities.sonar.areaSize - 1) / 2;
  let best = null, top = -1;
  for (let r = R; r < H - R; r++) for (let c = R; c < W - R; c++) {
    const area = new Set(); let v = 0;
    for (let y = r - R; y <= r + R; y++) for (let x = c - R; x <= c + R; x++) { const i = y * W + x; if (level[i] >= 0) area.add(i); if (p[i] > 0) v += p[i] * (1 - p[i]); }
    if (v > top) { top = v; best = area; }
  }
  bot.areas.push(best);
}

// Himoya: raqib boti kemalarimni qanchalik aniq "ko'rayotganini" kamaytiradigan amal
const exposure = (board, enemyBot) => { const p = estimate(board, enemyBot); let s = 0; for (let i = 0; i < p.length; i++) if (board.shipAt[i] >= 0 && p[i] > 0) s += p[i]; return s; };

export function useSuzish(board, enemyBot) {
  const p = estimate(board, enemyBot), risk = (i) => board.ships[i].place.cells.reduce((s, c) => s + p[c], 0) / board.ships[i].place.L;
  const ids = board.ships.map((_, i) => i).filter((i) => board.sailOptions(i).length).sort((a, b) => risk(b) - risk(a)).slice(0, 3);
  let best = null, low = exposure(board, enemyBot) - 0.15;
  for (const i of ids) for (const place of board.sailOptions(i)) {
    const b = board.clone(); b.moveShip(i, place);
    const v = exposure(b, enemyBot);
    if (v < low) { low = v; best = b; }
  }
  if (best) Object.assign(board, best);
  return !!best;
}

export function useSarob(board, enemyBot, rnd) {
  const cells = [];
  for (let i = 0; i < board.map.N; i++) if (board.isClosed(i) && board.shipAt[i] < 0 && board.map.seenBy[i].some((d) => board.buoy[d])) cells.push(i);
  let best = -1, low = exposure(board, enemyBot) - 0.1;
  for (let t = 0; t < 6 && cells.length; t++) {
    const c = cells.splice(Math.floor(rnd() * cells.length), 1)[0], b = board.clone(); b.phantom = c;
    const v = exposure(b, enemyBot);
    if (v < low) { low = v; best = c; }
  }
  if (best >= 0) board.phantom = best;
  return best >= 0;
}
