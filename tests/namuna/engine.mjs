// MUZLATILGAN NAMUNA. Balans shu yadroda topilgan; src/core va src/bots undan farq qilmasligi testda tekshiriladi.
// MAVJ qoidalarining sof yadrosi (grafikasiz). Balansni o'lchash uchun yozilgan,
// keyinchalik o'yinning TypeScript yadrosi uchun namuna bo'ladi.
// Chuqurlik: 0 = chuqur, 1 = o'rta, 2 = sayoz, -1 = qoya.
import { readFileSync } from 'node:fs';

export const CFG = JSON.parse(readFileSync(new URL('../../config/sozlamalar.json', import.meta.url), 'utf8'));

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();
export function getMap(name) {
  if (!cache.has(name)) cache.set(name, makeMap(CFG.maps[name]));
  return cache.get(name);
}

export function makeMap(rows, maxLength = 4) {
  const H = rows.length, W = rows[0].length, N = H * W;
  const level = Int8Array.from([...rows.join('')], (ch) => (ch === '#' ? -1 : +ch));
  const around = Array.from({ length: N }, (_, i) => {
    const r = Math.floor(i / W), c = i % W, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if ((dr || dc) && rr >= 0 && cc >= 0 && rr < H && cc < W && level[rr * W + cc] >= 0) out.push(rr * W + cc);
    }
    return out;
  });
  // Suv yetadigan qo'shnilar: teng yoki chuqurroq. seenBy — teskarisi: shu katakni "ko'radigan" qo'shnilar.
  const reach = around.map((list, i) => (level[i] < 0 ? [] : list.filter((j) => level[j] <= level[i])));
  const seenBy = around.map((list, i) => (level[i] < 0 ? [] : list.filter((j) => level[j] >= level[i])));

  const placements = [null];
  for (let L = 1; L <= maxLength; L++) {
    const list = [];
    for (let i = 0; i < N; i++) for (const [dr, dc] of L === 1 ? [[0, 1]] : [[0, 1], [1, 0]]) {
      const r = Math.floor(i / W), c = i % W;
      if (r + dr * (L - 1) >= H || c + dc * (L - 1) >= W) continue;
      const cells = Array.from({ length: L }, (_, k) => (r + dr * k) * W + c + dc * k);
      if (cells.some((x) => level[x] < 0 || level[x] !== level[cells[0]])) continue; // kema bir xil chuqurlikda turadi
      const own = new Set(cells), halo = new Set(), seen = new Map();
      cells.forEach((x, k) => {
        for (const j of around[x]) if (!own.has(j)) halo.add(j);
        for (const d of seenBy[x]) if (!own.has(d)) seen.set(d, (seen.get(d) || 0) | (1 << k));
      });
      list.push({ L, cells, halo: [...halo], seen: [...seen], level: level[cells[0]], step: L > 1 ? cells[1] - cells[0] : 0 });
    }
    placements.push(list);
  }

  // Torpeda yo'llari: chetdan boshlanadi, qoyada yoki yuqoriga pog'onada tugaydi
  const lines = [];
  const walk = (r, c, dr, dc) => {
    const line = [];
    for (let prev = 9; r >= 0 && c >= 0 && r < H && c < W; r += dr, c += dc) {
      const i = r * W + c;
      if (level[i] < 0 || level[i] > prev) break;
      prev = level[i]; line.push(i);
    }
    if (line.length) lines.push(line);
  };
  for (let k = 0; k < W; k++) { walk(0, k, 1, 0); walk(H - 1, k, -1, 0); }
  for (let k = 0; k < H; k++) { walk(k, 0, 0, 1); walk(k, W - 1, 0, -1); }
  return { W, H, N, level, around, reach, seenBy, placements, lines };
}

// Flotni qoidaga mos tasodifiy joylaydi; sig'masa null qaytaradi
export function randomFleet(map, fleet, rnd, tries = 400) {
  for (let t = 0; t < tries; t++) {
    const blocked = new Uint8Array(map.N), out = [];
    for (const L of fleet) {
      const free = map.placements[L].filter((p) => p.cells.every((c) => !blocked[c]));
      if (!free.length) break;
      const p = free[Math.floor(rnd() * free.length)];
      out.push(p);
      for (const c of [...p.cells, ...p.halo]) blocked[c] = 1;
    }
    if (out.length === fleet.length) return out;
  }
  return null;
}

export class Board {
  constructor(map, fleet, { buoys = true } = {}) {
    this.map = map; this.buoysOn = buoys;
    this.ships = fleet.map((place) => ({ place, left: place.L, sunk: false }));
    this.shipAt = new Int8Array(map.N).fill(-1);
    fleet.forEach((p, i) => p.cells.forEach((c) => (this.shipAt[c] = i)));
    this.water = new Uint8Array(map.N); // ochilgan (suv bosgan) katak
    this.buoy = new Uint8Array(map.N);  // bevosita otilgan bo'sh katak: raqam faqat shu yerda
    this.fell = new Uint8Array(map.N);  // suv yuqori pog'onadan tushgan katak
    this.hit = new Uint8Array(map.N);   // 1 = tegilgan, 2 = cho'kkan kemaniki
    this.phantom = -1;                  // Sarob qobiliyati qo'ygan soxta bo'lak
    this.left = fleet.reduce((s, p) => s + p.L, 0);
    this.opened = 0;
  }

  clone() {
    const b = Object.assign(Object.create(Board.prototype), this);
    for (const k of ['shipAt', 'water', 'buoy', 'fell', 'hit']) b[k] = this[k].slice();
    b.ships = this.ships.map((s) => ({ ...s }));
    return b;
  }

  isClosed(c) { return this.map.level[c] >= 0 && !this.water[c] && !this.hit[c]; }
  hasClass(L) { return this.ships.some((s) => s.place.L === L && !s.sunk); }
  lost() { return this.ships.reduce((s, x) => s + x.place.L - x.left, 0); }

  // Suv yetadigan qo'shnilardagi hali topilmagan bo'laklar soni (soxta bo'lak ham sanaladi)
  number(c) {
    let n = 0;
    for (const j of this.map.reach[c]) if ((this.shipAt[j] >= 0 && !this.hit[j]) || this.phantom === j) n++;
    return n;
  }

  // Suv faqat buydan va pog'onadan tushgan joyidan yoyiladi, u ham atrofida kema bo'lmasa
  spread(queue) {
    const { reach, level } = this.map;
    while (queue.length) {
      const c = queue.pop();
      if (!this.water[c]) { this.water[c] = 1; this.opened++; }
      if (!this.buoysOn || !(this.buoy[c] || this.fell[c]) || this.number(c) > 0) continue;
      for (const j of reach[c]) {
        if (this.hit[j]) continue;
        const falls = level[j] < level[c] && !this.fell[j];
        if (falls) this.fell[j] = 1;
        if (!this.water[j] || falls) queue.push(j);
        if (!this.water[j]) { this.water[j] = 1; this.opened++; }
      }
    }
  }

  settle() {
    const live = [];
    for (let i = 0; i < this.map.N; i++) if (this.water[i] && (this.buoy[i] || this.fell[i])) live.push(i);
    this.spread(live);
  }

  // Soxta bo'lak yo'qoladi, uni sanab turgan buylar qayta sanaydi
  clearPhantom() { this.phantom = -1; this.settle(); }

  shoot(c) { // 'miss' | 'hit' | 'sunk'
    const s = this.shipAt[c];
    if (s < 0) {
      this.buoy[c] = 1;
      this.spread([c]);
      if (this.phantom === c) this.clearPhantom();
      return 'miss';
    }
    const ship = this.ships[s];
    this.hit[c] = 1; this.left--; ship.left--;
    if (!ship.left) {
      ship.sunk = true;
      for (const x of ship.place.cells) this.hit[x] = 2;
      this.spread(ship.place.halo.slice());
      if (ship.place.halo.includes(this.phantom)) this.clearPhantom();
    }
    if (this.buoysOn) this.spread(this.map.seenBy[c].filter((d) => this.water[d]));
    return ship.left ? 'hit' : 'sunk';
  }

  torpedo(line) { // yo'ldagi kataklarni buysiz ochadi, birinchi kemada to'xtaydi
    for (const c of line) {
      if (!this.isClosed(c)) continue;
      if (this.shipAt[c] >= 0) { this.shoot(c); return true; }
      this.water[c] = 1; this.opened++;
      if (this.phantom === c) this.clearPhantom();
    }
    return false;
  }

  canStand(place, shipIndex) { // yopiq kataklar, boshqa kemaga tegmaydi
    const free = (c) => this.shipAt[c] < 0 || this.shipAt[c] === shipIndex;
    return place.cells.every((c) => this.isClosed(c) && free(c)) && place.halo.every(free);
  }

  sailOptions(i) { // butun kema bir katak suriladi; sayozda o'tirib qolgani suzolmaydi
    const { place, left, sunk } = this.ships[i], { W, placements } = this.map;
    if (sunk || left < place.L || place.level === CFG.abilities.suzish.blockedLevel) return [];
    const steps = place.L === 1 ? [1, -1, W, -W] : [place.step, -place.step];
    return steps.map((d) => placements[place.L].find((p) => p.cells[0] === place.cells[0] + d && p.step === place.step))
      .filter((p) => p && p.level === place.level && Math.abs((p.cells[0] % W) - (place.cells[0] % W)) <= 1 && this.canStand(p, i));
  }

  moveShip(i, place) {
    for (const c of this.ships[i].place.cells) this.shipAt[c] = -1;
    for (const c of place.cells) { this.shipAt[c] = i; if (this.phantom === c) this.phantom = -1; }
    this.ships[i].place = place;
    this.settle();
  }

  relocateIntact(rnd, tries = 60) { // yakuniy boss: butun kemalar birdan yopiq kataklarga ko'chadi
    const ids = this.ships.map((_, i) => i).filter((i) => this.ships[i].left === this.ships[i].place.L);
    for (let t = 0; t < tries; t++) {
      const b = this.clone();
      for (const i of ids) for (const c of b.ships[i].place.cells) b.shipAt[c] = -1;
      const ok = ids.every((i) => {
        const free = b.map.placements[b.ships[i].place.L].filter((p) => b.canStand(p, i));
        if (!free.length) return false;
        const p = free[Math.floor(rnd() * free.length)];
        for (const c of p.cells) b.shipAt[c] = i;
        b.ships[i].place = p;
        return true;
      });
      if (ok) { if (b.shipAt[b.phantom] >= 0) b.phantom = -1; b.settle(); Object.assign(this, b); return true; }
    }
    return false;
  }
}
