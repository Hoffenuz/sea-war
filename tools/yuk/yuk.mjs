// Yuk sinovi: bir vaqtda N ta jang boshidan oxirigacha o'ynaladi.
// node tools/yuk/yuk.mjs ws://127.0.0.1:8787/jang 50 [o'qlar orasi, ms] [eng ko'pi bilan sekund]
// Haqiqiy saytda bir manzildan 24 ta ulanishgacha ruxsat: wss://game.izlanish.uz/jang 8
import WebSocket from 'ws';
const [url = 'ws://127.0.0.1:8787/jang', count = '50', gap = '200', limit = '50'] = process.argv.slice(2), N = Number(count);
const waits = [], stats = { in: 0, out: 0, messages: 0, largest: 0, shots: 0, done: 0, errors: 0 };
const origin = process.env.ORIGIN ?? 'https://game.izlanish.uz';

function player(onRoom) {
  const ws = new WebSocket(url, { origin }), me = { ws, closed: null, sent: 0 };
  const send = (m) => { const text = JSON.stringify(m); stats.out += text.length; ws.send(text); };
  const fire = () => setTimeout(() => { if (me.over || !me.closed.length) return; me.sent = performance.now(); send({ t: 'oq', katak: me.closed.splice(Math.floor(Math.random() * me.closed.length), 1)[0] }); }, Number(gap) * (0.5 + Math.random()));
  ws.on('open', () => send({ t: 'salom', v: 1, id: null, ism: 'Yuk' }));
  ws.on('error', () => { stats.errors++; });
  ws.on('message', (raw) => {
    const text = String(raw), m = JSON.parse(text);
    stats.in += text.length; stats.messages++; stats.largest = Math.max(stats.largest, text.length);
    if (m.t === 'salom') onRoom(send);
    if (m.t === 'xona' && m.xona.bosqich === 'kutish') me.host?.(m.xona.kod);
    if (m.t === 'xona' && m.xona.bosqich === 'joylash' && !m.xona.tayyor && !me.placed) { me.placed = true; send({ t: 'flot', kemalar: FLEET }); }
    if (m.t === 'xona' && m.holat) { me.closed = [...Array(64).keys()].filter((c) => !ROCKS.has(c)); if (m.holat.soat[0]) fire(); }
    if (m.t === 'natija') {
      waits.push(performance.now() - me.sent); stats.shots++;
      const open = new Set([...m.o.map((x) => x % 100), ...(m.s ?? [])]);
      me.closed = me.closed.filter((c) => !open.has(c));
      if (m.c[0] && m.q !== null) fire();
    }
    if ((m.t === 'otildi' || m.t === 'navbat') && m.c[0] && m.q !== null) fire();
    if (m.t === 'xato') stats.errors++;
    if (m.t === 'tamom') { me.over = true; stats.done++; ws.close(); }
  });
  return me;
}
const config = JSON.parse((await import('node:fs')).readFileSync(new URL('../../config/sozlamalar.json', import.meta.url), 'utf8'));
const xarita = config.modes.tezkor.maps[0], { mapByName, randomFleet } = await import('../../src/core/map.ts');
const map = mapByName(xarita), ROCKS = new Set([...map.level].flatMap((l, c) => (l < 0 ? [c] : []))), FLEET = randomFleet(map, config.modes.tezkor.fleet, Math.random).map((p) => [...p.cells]);
const start = performance.now();
for (let k = 0; k < N; k++) {
  const a = player((send) => send({ t: 'yarat', rejim: 'tezkor', xarita }));
  a.host = (kod) => { a.host = null; player((send) => send({ t: 'kir', kod, ism: 'B' })); };
}
await new Promise((r) => { const t = setInterval(() => { if (stats.done >= 2 * N || performance.now() - start > Number(limit) * 1000) { clearInterval(t); r(); } }, 200); });
waits.sort((a, b) => a - b);
const at = (q) => Math.round(waits[Math.floor(waits.length * q)] * 10) / 10;
console.log({ janglar: N, tugadi: stats.done / 2, xato: stats.errors, oqlar: stats.shots, sekund: Math.round((performance.now() - start) / 1000), javobMs: { ortacha: at(0.5), p95: at(0.95), eng: at(0.999) }, xabarBayt: Math.round(stats.in / stats.messages), engKattaXabar: stats.largest, birJangKb: Math.round((stats.in + stats.out) / N / 102.4) / 10 });
process.exit();
