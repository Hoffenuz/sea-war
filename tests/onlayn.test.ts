import { describe, expect, it } from 'vitest';
import config from '../config/sozlamalar.json' with { type: 'json' };
import { network } from '../server/manzil.ts';
import { Hall, MAPS, type Saved } from '../server/zal.ts';
import { mapByName, randomFleet } from '../src/core/map.ts';
import type { Match } from '../src/core/match.ts';
import { createRandom } from '../src/core/rng.ts';
import { OnlineGame } from '../src/online/jang.ts';
import { type OnlineMode, type ToClient, cleanName, readMessage } from '../src/online/xabar.ts';

type Kind<T extends ToClient['t']> = Extract<ToClient, { t: T }>;

/** Serverning ichki jangi: faqat test uchun */
const inside = (hall: Hall, kod: string) => (hall as unknown as { rooms: Map<string, { match: Match; odam: string[] }> }).rooms.get(kod)!;

class World {
  time = 1_000_000;
  readonly box = new Map<string, ToClient[]>();
  hall: Hall;
  constructor() { this.hall = this.build(); }
  private build() { return new Hall((id, m) => { const text = JSON.stringify(m); this.box.set(id, [...(this.box.get(id) ?? []), JSON.parse(text) as ToClient]); }, () => this.time); }
  join(ism: string, id: string | null = null) { const got = this.hall.admit(id, ism); this.hall.greet(got); return got; }
  /** Serverni o'chirib yoqadi */
  restart() { const saved = JSON.parse(JSON.stringify(this.hall.save())) as Saved; this.hall = this.build(); this.hall.load(saved); }
  wait(ms: number) { for (const end = this.time + ms; this.time < end;) { this.time += 250; this.hall.tick(); } }
  take(id: string) { const got = this.box.get(id) ?? []; this.box.set(id, []); return got; }
  last<T extends ToClient['t']>(id: string, t: T) { return (this.box.get(id) ?? []).findLast((m) => m.t === t) as Kind<T> | undefined; }
}

function pair(mode: OnlineMode = 'mavj', xarita = MAPS[mode][0]) {
  const w = new World(), a = w.join('Ali'), b = w.join('Vali');
  w.hall.handle(a, { t: 'yarat', rejim: mode, xarita });
  const { kod } = w.last(a, 'xona')!.xona;
  w.hall.handle(b, { t: 'kir', kod, ism: 'B' });
  return { w, ids: [a, b] as const, kod, map: mapByName(xarita), lengths: config.modes[mode].fleet };
}
function battle(seed: number, mode: OnlineMode = 'mavj', xarita = MAPS[mode][seed % MAPS[mode].length]) {
  const p = pair(mode, xarita), rnd = createRandom(seed), fleets = [0, 1].map(() => randomFleet(p.map, p.lengths, rnd)!.map((s) => [...s.cells]));
  p.ids.forEach((id, i) => p.w.hall.handle(id, { t: 'flot', kemalar: fleets[i] }));
  const games = p.ids.map((id) => { const m = p.w.last(id, 'xona')!; return new OnlineGame(m.xona, m.holat!); });
  for (const id of p.ids) p.w.take(id);
  return { ...p, rnd, fleets, games, match: inside(p.w.hall, p.kod).match };
}

describe('onlayn jang', () => {
  it('brauzer hisobi har oʻqdan keyin server bilan bir xil, raqib kemalari esa hech qachon yuborilmaydi', () => {
    let bytes = 0, shots = 0, most = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { w, ids, map, rnd, fleets, games, match } = battle(seed, seed % 3 ? 'mavj' : 'tezkor');
      while (match.winner === null) {
        const me = match.turn, foe = 1 - me, closed = [...Array(map.size).keys()].filter((c) => match.board(foe as 0 | 1).isClosed(c));
        // Ba'zan ataylab kemaga otadi: aks holda jang cho'zilib ketadi
        const hits = closed.filter((c) => match.board(foe as 0 | 1).shipAt[c] >= 0), pool = rnd() < 0.3 ? hits : closed, cell = pool[Math.floor(rnd() * pool.length)];
        w.hall.handle(ids[me], { t: 'oq', katak: cell });
        ids.forEach((id, i) => {
          const game = games[i], news = w.take(id);
          for (const m of news) {
            const text = JSON.stringify(m);
            bytes += text.length; shots++; most = Math.max(most, text.length);
            if (m.t === 'natija') { expect(m.k).toBe(cell); game.mineShot(m.k, m.n, m.o, m.s); expect(game.agrees(m.c)).toBe(true); }
            else if (m.t === 'otildi') { game.foeShot(m.k); expect(game.agrees(m.c)).toBe(true); expect(Object.keys(m).sort()).toEqual(['c', 'k', 'q', 't']); }
            else if (m.t === 'tamom') {
              game.finish(m.tamom.yutdim, m.tamom.ochildi);
              expect(m.tamom.ochildi).toHaveLength(fleets[1 - i].length);
            } else throw new Error('Kutilmagan xabar: ' + m.t);
          }
          const view = match.view(i as 0 | 1), seen = game.board(1), mine = game.board(0);
          expect([...seen.water]).toEqual([...match.board(1 - i as 0 | 1).water]);
          expect([...seen.hit]).toEqual([...match.board(1 - i as 0 | 1).hit]);
          expect(view.foe.buoys.map(([c]) => [c, seen.number(c)])).toEqual(view.foe.buoys);
          expect(JSON.stringify(mine.save())).toBe(JSON.stringify(match.board(i as 0 | 1).save()));
          expect([game.winner, seen.left]).toEqual([match.winner === null ? null : match.winner === i ? 0 : 1, match.board(1 - i as 0 | 1).left]);
          // Topilmagan kema brauzer xotirasida ham yo'q
          if (match.winner === null) for (const s of seen.ships) expect(s.place.cells.every((c) => match.board(1 - i as 0 | 1).hit[c] === 2)).toBe(true);
        });
      }
    }
    expect(bytes / shots).toBeLessThan(90);
    expect(most).toBeLessThan(700);
  });

  it("aldab bo'lmaydi: begona navbat, ochilgan katak va noto'g'ri flot o'tmaydi", () => {
    const { w, ids, match } = battle(5), me = match.turn, foe = (1 - me) as 0 | 1, before = JSON.stringify(match.save());
    w.hall.handle(ids[foe], { t: 'oq', katak: 0 });
    expect(JSON.stringify(match.save())).toBe(before);
    expect(w.last(ids[foe], 'xona')!.holat).toBeDefined(); // ekrani to'g'rilanadi
    w.hall.handle(ids[me], { t: 'flot', kemalar: [[0]] });
    w.hall.handle(ids[me], { t: 'yana' });
    expect(JSON.stringify(match.save())).toBe(before);

    const p = pair();
    for (const bad of [[], [[0]], Array.from({ length: 10 }, () => [0])]) p.w.hall.handle(p.ids[0], { t: 'flot', kemalar: bad });
    expect(p.w.last(p.ids[0], 'xato')!.sabab).toBe('flot');
    expect(p.w.last(p.ids[0], 'xona')!.xona.tayyor).toBe(false);
  });

  it('bir daqiqaga uzilgan oʻyinchi davom ettiradi, qaytmagan uch navbatdan keyin yutqazadi', () => {
    const { w, ids, match, games } = battle(8), gone = match.turn, stay = 1 - gone;
    w.hall.drop(ids[gone]);
    expect(w.last(ids[stay], 'xona')!.xona.raqib!.ulangan).toBe(false);
    w.wait(60_000);
    expect(match.winner).toBeNull();
    expect(w.join('Ali', ids[gone])).toBe(ids[gone]);
    const back = w.last(ids[gone], 'xona')!;
    expect(new OnlineGame(back.xona, back.holat!).board(0).save()).toEqual(games[gone].board(0).save());
    w.hall.drop(ids[gone]);
    for (let k = 0; k < 8 && match.winner === null; k++) {
      w.wait(5_000);
      if (match.turn === stay) w.hall.handle(ids[stay], { t: 'oq', katak: [...Array(100).keys()].find((c) => match.board(gone).isClosed(c) && match.board(gone).shipAt[c] < 0)! });
      w.wait(30_000);
    }
    expect(match.winner).toBe(stay);
    expect(w.last(ids[stay], 'tamom')!.tamom).toMatchObject({ yutdim: true, sabab: 'vaqt' });
  });

  it("server qayta ishga tushsa ham jang yo'qolmaydi", () => {
    const { w, ids, kod, match } = battle(9);
    w.hall.handle(ids[match.turn], { t: 'oq', katak: [...Array(100).keys()].find((c) => match.board((1 - match.turn) as 0 | 1).isClosed(c))! });
    const before = JSON.stringify(match.save());
    w.restart();
    for (const id of ids) expect(w.join('X', id)).toBe(id);
    expect(JSON.stringify(inside(w.hall, kod).match.save())).toBe(before);
    for (const id of ids) expect(w.box.get(id)!.some((m) => m.t === 'xona' && m.holat)).toBe(true);
  });

  it('chiqib ketgan yutqazadi; ikkalasi xohlasa yangi jang boshlanadi', () => {
    const one = battle(3);
    one.w.hall.handle(one.ids[0], { t: 'chiq' });
    expect(one.w.last(one.ids[1], 'tamom')!.tamom).toMatchObject({ yutdim: true, sabab: 'chiqdi' });
    expect(one.w.last(one.ids[1], 'xona')!.xona.raqib).toBeNull();
    one.w.hall.handle(one.ids[1], { t: 'chiq' });
    expect(one.w.hall.counts).toMatchObject({ xona: 0 });

    const two = battle(4);
    two.match.concede(0);
    (two.w.hall as unknown as { end(r: unknown, s: string): void }).end(inside(two.w.hall, two.kod), 'jang');
    two.w.hall.handle(two.ids[0], { t: 'yana' });
    expect(two.w.last(two.ids[1], 'xona')!.xona.raqib!.yana).toBe(true);
    two.w.hall.handle(two.ids[1], { t: 'yana' });
    expect(two.w.last(two.ids[0], 'xona')!.xona).toMatchObject({ bosqich: 'joylash', jang: 2, tayyor: false });
  });
});

describe('xona va navbat', () => {
  it('havola: egasi chiqib tursa vaqt yurmaydi, uchinchi odam kirolmaydi, yaroqsiz kod aytiladi', () => {
    const w = new World(), a = w.join('Ali');
    w.hall.handle(a, { t: 'yarat', rejim: 'mavj', xarita: 'delta' });
    const { kod } = w.last(a, 'xona')!.xona;
    w.hall.handle(a, { t: 'qara', kod });
    expect(w.last(a, 'xato')!.sabab).toBe('ozingiz');
    w.hall.drop(a); // havolani yuborgani Telegram'ga o'tdi
    w.wait(5 * 60_000);
    const b = w.join('Vali'), c = w.join('Gani');
    w.hall.handle(b, { t: 'qara', kod });
    expect(w.last(b, 'taklif')).toMatchObject({ ism: 'Ali', rejim: 'mavj', xarita: 'delta' });
    w.hall.handle(b, { t: 'kir', kod, ism: 'B' });
    expect(w.last(b, 'xona')!.xona).toMatchObject({ bosqich: 'kutish', raqib: { ulangan: false } });
    w.hall.handle(c, { t: 'kir', kod, ism: 'B' });
    expect(w.last(c, 'xato')!.sabab).toBe('band');
    w.hall.handle(c, { t: 'kir', kod: 'ZZZZZZ', ism: 'B' });
    expect(w.last(c, 'xato')!.sabab).toBe('yoq');
    w.join('Ali', a);
    for (const id of [a, b]) expect(w.last(id, 'xona')!.xona).toMatchObject({ bosqich: 'joylash', qoldi: 90_000 });
    // Hech kim ulgurmasa, kemalarni server joylaydi
    w.wait(92_000);
    for (const id of [a, b]) { expect(w.last(id, 'xona')!.xona.bosqich).toBe('jang'); expect(w.last(id, 'xona')!.holat!.kemam).toHaveLength(10); }
  });

  it('tasodifiy raqib: bir xil jang turidagilar juftlanadi, chiqib ketgan navbatda qolmaydi', () => {
    const w = new World(), [a, b, c, d] = ['a', 'b', 'c', 'd'].map((x) => w.join(x));
    w.hall.handle(a, { t: 'izla', rejim: 'mavj' });
    w.hall.handle(a, { t: 'izla', rejim: 'mavj' }); // ikki marta bosish o'zi bilan o'zini juftlamaydi
    w.hall.handle(b, { t: 'izla', rejim: 'tezkor' });
    expect(w.hall.counts).toMatchObject({ xona: 0, navbat: 2 });
    w.hall.drop(a);
    w.hall.handle(c, { t: 'izla', rejim: 'mavj' });
    expect(w.hall.counts.xona).toBe(0);
    w.hall.handle(d, { t: 'izla', rejim: 'mavj' });
    expect(w.last(c, 'xona')!.xona).toMatchObject({ bosqich: 'joylash', ochiq: true, rejim: 'mavj', raqib: { ism: 'd' } });
    expect(MAPS.mavj).toContain(w.last(d, 'xona')!.xona.xarita);
    w.hall.handle(c, { t: 'chiq' });
    expect(w.last(d, 'xato')!.sabab).toBe('raqib-chiqdi');
    expect(w.hall.counts).toMatchObject({ xona: 0, navbat: 1 });
  });
});

it("tarmoqdan kelgan buzuq xabar o'tmaydi, ism tozalanadi", () => {
  for (const bad of ['', '{', 'null', '[]', '{"t":"oq"}', '{"t":"oq","katak":"5"}', '{"t":"oq","katak":1.5}', '{"t":"oq","katak":100}', '{"t":"kir","kod":"abc"}', '{"t":"yarat","rejim":"mavj","xarita":"__proto__"}', '{"t":"izla","rejim":"klassik"}', '{"t":"flot","kemalar":[[0,1,2,3,4]]}', '{"t":"salom","v":1,"id":"qisqa"}']) expect(readMessage(bad, MAPS)).toBeNull();
  expect(readMessage('{"t":"oq","katak":5,"ortiqcha":1}', MAPS)).toEqual({ t: 'oq', katak: 5 });
  expect(cleanName('  Ali\u202e \u0000 <b>botir</b> juda uzun ism')).toBe('Ali <b>botir</b>');
  expect([cleanName(''), cleanName(7), cleanName('\u200b')]).toEqual(['Mehmon', 'Mehmon', 'Mehmon']);
});

it("bir manzildan ochilgan bo'sh xonalar cheklangan, egasi ketgani o'rnini beradi", () => {
  const got: ToClient[] = [], hall = new Hall((_, m) => { got.push(m); }, () => clock), ids: string[] = [];
  let clock = 1e12;
  const host = (ip: string) => { const id = hall.admit(null, 'A', ip); got.length = 0; hall.handle(id, { t: 'yarat', rejim: 'mavj', xarita: 'borsakelmas' as never }); return id; };
  for (let k = 0; k < 20; k++) ids.push(host('1.1.1.1'));
  host('1.1.1.1');
  expect(got).toContainEqual({ t: 'xato', sabab: 'toldi' });
  host('2.2.2.2');
  expect(got.at(-1)).toMatchObject({ t: 'xona' });
  hall.drop(ids[3]);
  host('1.1.1.1');
  expect(got.at(-1)).toEqual({ t: 'xato', sabab: 'toldi' }); // egasi hozirgina chiqqan, qaytishi mumkin
  clock += 6 * 60_000;
  host('1.1.1.1');
  expect(got.at(-1)).toMatchObject({ t: 'xona' });
  expect(hall.counts.xona).toBe(21);
  expect(JSON.stringify(hall.save())).not.toContain('1.1.1.1');
});

it("xona chegarasi: egasi ketsa ham hisobda qoladi, begonaning izlashini to'smaydi", () => {
  const last = new Map<string, ToClient>(), hall = new Hall((id, m) => { last.set(id, m); }, () => 1e12), come = (ip: string) => hall.admit(null, 'A', ip);
  const host = () => { const id = come('1.1.1.1'); hall.handle(id, { t: 'yarat', rejim: 'mavj', xarita: 'borsakelmas' as never }); return id; };
  const queued = come('1.1.1.1');
  hall.handle(queued, { t: 'izla', rejim: 'mavj' });
  // 80 ta jang boshlanadi, keyin egalari tashlab ketadi: mehmonlari hali o'yinda
  for (let k = 0; k < 80; k++) {
    const id = host(), m = last.get(id)!, guest = come('3.3.3.3');
    if (m.t !== 'xona') throw new Error(m.t);
    hall.handle(guest, { t: 'kir', kod: m.xona.kod, ism: 'B' });
    for (const p of [id, guest]) hall.handle(p, { t: 'flot', kemalar: randomFleet(mapByName('borsakelmas'), config.modes.mavj.fleet, createRandom(k + 1))!.map((s) => [...s.cells]) });
    hall.handle(id, { t: 'chiq' });
    hall.drop(id);
  }
  expect(hall.counts.xona).toBe(80);
  expect(last.get(host())).toEqual({ t: 'xato', sabab: 'toldi' });
  // Navbatdagi chegaraga yetgan odam o'tkazib yuboriladi: begona xato emas, navbat oladi va keyingi begona bilan uchrashadi
  const [a, b] = [come('4.4.4.4'), come('5.5.5.5')];
  hall.handle(a, { t: 'izla', rejim: 'mavj' });
  expect(last.get(a)).toEqual({ t: 'izlash' });
  hall.handle(b, { t: 'izla', rejim: 'mavj' });
  expect([last.get(a), last.get(b)]).toMatchObject([{ t: 'xona' }, { t: 'xona' }]);
  expect(last.get(queued)).toEqual({ t: 'izlash' });
});

it("manzil: IPv6 dan faqat uyga berilgan qismi olinadi", () => {
  expect(['::ffff:1.2.3.4', '1.2.3.4', '2a02:1:2:3:4:5:6:7', '2A02:1:2:3::9', '2a02:0001:2::1', '::1', 'x', ''].map(network))
    .toEqual(['1.2.3.4', '1.2.3.4', '2a02:1:2:3::/64', '2a02:1:2:3::/64', '2a02:1:2:0::/64', '0:0:0:0::/64', 'nomalum', 'nomalum']);
});
