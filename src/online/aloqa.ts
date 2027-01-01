// Server bilan aloqa: uzilsa o'zi qayta ulanadi, qaytganda jang o'sha joydan davom etadi.
import { type OnlineMode, PROTOCOL, type ToClient, type ToServer } from './xabar.ts';
import type { MapName } from '../core/map.ts';

const KEPT = 'mavj.onlayn', PING_MS = 15_000, SILENT_MS = 7_000, WAITS = [300, 800, 1500, 3000, 5000];
export type LinkState = 'ulandi' | 'uzildi' | 'topilmadi';

const stores = (): Storage[] => { try { return [sessionStorage, localStorage]; } catch { return []; } };

/** Har oyna — alohida o'yinchi. Qulf yopilgan oynaning o'rnini olishga ruxsat beradi, ochiq turganinikini esa yo'q */
function hold(id: string): Promise<boolean> {
  return new Promise((done) => {
    if (!navigator.locks) { done(true); return; }
    navigator.locks.request('mavj-' + id, { ifAvailable: true }, (lock) => { done(!!lock); return lock ? new Promise<void>(() => {}) : undefined; }).catch(() => done(false));
  });
}

/** Tugallanmagan jangning maxfiy belgisi, agar u boshqa ochiq oynada bo'lmasa */
export async function unfinished(): Promise<string | null> {
  const [own, shared] = stores().map((s) => s.getItem(KEPT));
  // Sahifa yangilanganda eski nusxasi qulfni bir lahza kech qo'yib yuborishi mumkin
  for (let k = 0; own && k < 4; k++) { if (await hold(own)) return own; await new Promise((r) => setTimeout(r, 120)); }
  return shared && shared !== own && navigator.locks && (await hold(shared)) ? shared : null;
}

export class Link {
  private socket: WebSocket | null = null;
  private id: string | null;
  private tries = 0;
  private closed = false;
  private retry = 0;
  private heard = 0;
  /** Javobi kutilayotgan ping yuborilgan payt */
  private asked = 0;
  private readonly beat: number;
  /** Xonada yoki izlashda: qayta ulangach davom ettiriladi */
  private searching: OnlineMode | null = null;
  /** Javobi hali kelmagan taklif so'rovi */
  private looking: string | null = null;
  private inRoom: boolean;
  private waiting: ToServer[] = [];
  private readonly name: () => string;
  private readonly heardMessage: (m: ToClient) => void;
  private readonly changed: (state: LinkState) => void;

  constructor(id: string | null, name: () => string, message: (m: ToClient) => void, changed: (state: LinkState) => void) {
    this.id = id;
    this.inRoom = id !== null;
    this.name = name;
    this.heardMessage = message;
    this.changed = changed;
    this.beat = window.setInterval(() => this.check(), 2000);
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.open();
  }

  get ready(): boolean { return this.socket?.readyState === WebSocket.OPEN && this.heard > 0; }

  /** Ulanmagan bo'lsa false. Jang amallari navbatga qo'yilmaydi: qaytganda holat boshqacha bo'lishi mumkin */
  send(m: ToServer): boolean {
    if (!this.ready) return false;
    this.socket!.send(JSON.stringify(m));
    return true;
  }
  /** Xonaga kirish kabi buyruqlar ulanishni kutadi */
  private ask(m: ToServer): void { if (!this.send(m)) this.waiting.push(m); }

  create(rejim: OnlineMode, xarita: MapName): void { this.searching = null; this.ask({ t: 'yarat', rejim, xarita }); }
  look(kod: string): void { this.looking = kod; this.send({ t: 'qara', kod }); }
  join(kod: string): void { this.looking = null; this.ask({ t: 'kir', kod, ism: this.name() }); }
  search(rejim: OnlineMode): void { this.searching = rejim; if (this.ready) this.send({ t: 'izla', rejim }); }

  /** Butunlay chiqish: server raqibga darhol aytadi */
  close(): void {
    this.send({ t: 'chiq' });
    this.closed = true;
    this.remember(null);
    clearInterval(this.beat);
    clearTimeout(this.retry);
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.socket?.close(1000);
    this.socket = null;
  }

  private remember(id: string | null): void { for (const s of stores()) try { if (id) s.setItem(KEPT, id); else if (s.getItem(KEPT) === this.id) s.removeItem(KEPT); } catch { /* xotira yopiq */ } }

  private open(): void {
    clearTimeout(this.retry);
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/jang`);
    this.socket = socket;
    this.heard = this.asked = 0;
    const started = performance.now(), slow = setTimeout(() => socket.close(), 9000);
    socket.onopen = () => { clearTimeout(slow); socket.send(JSON.stringify({ t: 'salom', v: PROTOCOL, id: this.id, ism: this.name() } satisfies ToServer)); };
    socket.onmessage = (e) => { if (socket === this.socket) this.receive(JSON.parse(e.data as string) as ToClient); };
    socket.onclose = () => {
      clearTimeout(slow);
      if (socket !== this.socket || this.closed) return;
      this.socket = null;
      this.changed('uzildi');
      if (performance.now() - started > 10_000) this.tries = 0;
      this.retry = window.setTimeout(() => this.open(), WAITS[Math.min(this.tries++, WAITS.length - 1)] * (0.8 + Math.random() * 0.4));
    };
  }

  private receive(m: ToClient): void {
    this.heard = performance.now();
    if (m.t === 'ping') return;
    if (m.t === 'salom') {
      if (m.id !== this.id) { this.id = m.id; void hold(m.id); }
      this.tries = 0;
      this.changed(this.inRoom && !m.xona ? 'topilmadi' : 'ulandi');
      this.inRoom = m.xona;
      if (this.searching && !m.xona) this.send({ t: 'izla', rejim: this.searching });
      if (this.looking) this.send({ t: 'qara', kod: this.looking });
      for (const w of this.waiting.splice(0)) this.send(w);
      return;
    }
    if (m.t === 'xona') { this.inRoom = true; this.searching = null; this.remember(this.id); }
    if (m.t === 'taklif' || m.t === 'xato') this.looking = null;
    if (m.t === 'xato') {
      if (m.sabab === 'almashdi' || m.sabab === 'eski') { const socket = this.socket; this.socket = null; this.closed = true; clearInterval(this.beat); socket?.close(); }
      else if (m.sabab === 'raqib-chiqdi' || (m.sabab === 'yoq' && this.inRoom)) { this.inRoom = false; this.remember(null); }
    }
    this.heardMessage(m);
  }

  private check(): void {
    if (!this.ready) return;
    const now = performance.now();
    if (this.asked > this.heard) { if (now - this.asked > SILENT_MS) this.socket!.close(); } // javob yo'q: telefon tarmog'i jim uzilgan
    else if (now - this.heard > PING_MS) this.ping();
  }

  private ping(): void { this.asked = performance.now(); this.send({ t: 'ping' }); }

  /** Internet qaytdi yoki o'yinga qaytildi: kutib o'tirmay tekshiriladi */
  private readonly wake = (): void => {
    if (this.closed || document.hidden) return;
    if (!this.socket) { this.tries = 0; this.open(); } else if (this.ready) this.ping();
  };
}
