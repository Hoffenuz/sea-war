// Onlayn server: WebSocket ulanishlari, chegaralar va holatni diskka saqlash. Jang mantig'i zal.ts da.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { type WebSocket, WebSocketServer } from 'ws';
import { PROTOCOL, type ToClient, readMessage } from '../src/online/xabar.ts';
import { network } from './manzil.ts';
import { Hall, MAPS, type Saved } from './zal.ts';

const PORT = Number(process.env.PORT ?? 8787), HOST = process.env.HOST ?? '127.0.0.1', FILE = process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, 'holat.json') : null;
const ORIGINS = (process.env.ORIGINS ?? 'https://game.izlanish.uz,https://mavj-dengiz.pages.dev').split(',');
/** Cloudflare funksiyasi bilan umumiy sir. Berilgan bo'lsa, faqat sayt orqali kirish mumkin */
const KEY = process.env.KALIT ?? '';
// Mobil operatorda yuzlab odam bitta manzildan chiqadi, shuning uchun chegara keng
const PER_IP = Number(process.env.PER_IP ?? 60), MAX_SOCKETS = 1500, BURST = 30, PER_SECOND = 6;
const log = (...x: unknown[]) => console.log(...x);

interface Link { id: string | null; ip: string; tokens: number; at: number; strikes: number; alive: boolean }
const links = new Map<WebSocket, Link>(), sockets = new Map<string, WebSocket>(), ips = new Map<string, number>();
const say = (ws: WebSocket, message: ToClient) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message)); };
const hall = new Hall((id, message) => { const ws = sockets.get(id); if (ws) say(ws, message); });

if (FILE) try { hall.load(JSON.parse(readFileSync(FILE, 'utf8')) as Saved); log('Holat tiklandi', hall.counts); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Saqlangan holat ochilmadi', e); }
const keep = () => {
  if (!FILE || !hall.dirty) return;
  hall.dirty = false;
  try { writeFileSync(FILE + '.yangi', JSON.stringify(hall.save()), { mode: 0o600 }); renameSync(FILE + '.yangi', FILE); } catch (e) { hall.dirty = true; console.error("Holat saqlanmadi", e); }
};

const http = createServer((req, res) => {
  const ok = req.url === '/holat';
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' }).end(ok ? JSON.stringify({ ok: true, ...hall.counts, xotiraMb: Math.round(process.memoryUsage().rss / 1e6) }) : '{}');
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
const hash = (x: unknown) => createHash('sha256').update(String(x ?? '')).digest();
const trusted = (h: NodeJS.Dict<string | string[]>) => KEY !== '' && timingSafeEqual(hash(h['x-mavj-kalit']), hash(KEY));
/** x-mavj-ip ga faqat siri to'g'ri kelgan funksiyadan ishoniladi: uni istagan odam yozib yuborishi mumkin */
const address = (h: NodeJS.Dict<string | string[]>, direct = '') => network(trusted(h) ? String(h['x-mavj-ip'] ?? '') : direct);

/** Bir manzildan yangi ulanishlar tezligi: uzib-ulab turish ham cheklanadi. Rad etilgani hisobga yozilmaydi: umumiy manzil uzoq qulflanib qolmasin */
const arrivals = new Map<string, { tokens: number; at: number }>();
const tooFast = (ip: string): boolean => {
  const now = Date.now(), a = arrivals.get(ip) ?? { tokens: PER_IP * 2, at: now };
  a.tokens = Math.min(PER_IP * 2, a.tokens + ((now - a.at) / 1000) * 2);
  a.at = now;
  arrivals.set(ip, a);
  if (a.tokens < 1) return true;
  a.tokens--;
  return false;
};
setInterval(() => { const old = Date.now() - 5 * 60_000; for (const [ip, a] of arrivals) if (a.at < old) arrivals.delete(ip); }, 60_000);
const local = (origin: string) => /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin);

http.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy()); // rad etilayotganda uzilib qolsa, server yiqilmasin
  const origin = req.headers.origin ?? '', ip = address(req.headers, req.socket.remoteAddress);
  const refuse = (status: string) => { socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`); };
  if (req.url?.split('?')[0] !== '/jang') return refuse('404 Not Found');
  if (!ORIGINS.includes(origin) && !local(origin)) return refuse('403 Forbidden');
  if (KEY && !trusted(req.headers)) return refuse('403 Forbidden');
  if (tooFast(ip) || links.size >= MAX_SOCKETS || (ips.get(ip) ?? 0) >= PER_IP) return refuse('429 Too Many Requests');
  wss.handleUpgrade(req, socket, head, (ws) => open(ws, ip));
});

function open(ws: WebSocket, ip: string): void {
  const link: Link = { id: null, ip, tokens: BURST, at: Date.now(), strikes: 0, alive: true };
  links.set(ws, link);
  ips.set(ip, (ips.get(ip) ?? 0) + 1);
  ws.on('pong', () => { link.alive = true; });
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    links.delete(ws);
    const n = (ips.get(ip) ?? 1) - 1;
    if (n > 0) ips.set(ip, n); else ips.delete(ip);
    if (link.id && sockets.get(link.id) === ws) { sockets.delete(link.id); hall.drop(link.id); hall.dirty = true; }
  });
  ws.on('message', (data, binary) => {
    const now = Date.now();
    link.tokens = Math.min(BURST, link.tokens + ((now - link.at) / 1000) * PER_SECOND) - 1;
    link.at = now;
    link.alive = true;
    const m = binary ? null : readMessage(String(data), MAPS);
    if (link.tokens < 0 || (!m && ++link.strikes > 5)) { ws.close(1008, 'chegara'); return; }
    if (!m) return;
    if (m.t === 'ping') { say(ws, { t: 'ping' }); return; }
    if (m.t === 'salom') {
      if (link.id) return;
      if (m.v !== PROTOCOL) { say(ws, { t: 'xato', sabab: 'eski' }); ws.close(1000); return; }
      // Shu o'yinchi boshqa oynadan kirgan bo'lsa, eskisi yopiladi
      const old = m.id ? sockets.get(m.id) : undefined;
      if (old && m.id) { sockets.delete(m.id); say(old, { t: 'xato', sabab: 'almashdi' }); old.close(1000); }
      link.id = hall.admit(m.id, m.ism, link.ip);
      sockets.set(link.id, ws);
      hall.greet(link.id);
      return;
    }
    if (link.id) hall.handle(link.id, m);
  });
}

setInterval(() => { try { hall.tick(); } catch (e) { console.error('Soat xatosi', e); } }, 250);
setInterval(keep, 3000);
// Jim qolgan ulanishlar: 50 soniyagacha javob bermasa uziladi. Cloudflare orqasidagi jimlikni brauzerning o'z pingi buzadi
setInterval(() => { for (const [ws, link] of links) { if (!link.alive) ws.terminate(); else { link.alive = false; ws.ping(); } } }, 25_000);

const stop = () => { hall.dirty = true; keep(); log('Server to\'xtadi, janglar saqlandi'); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
http.listen(PORT, HOST, () => log(`Mavj serveri ${HOST}:${PORT} da`));
