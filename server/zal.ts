// Onlayn zal: o'yinchilar, xonalar, tasodifiy raqib navbati. Tarmoqni bilmaydi: xabar `send` orqali chiqadi,
// vaqt `now` dan olinadi, shuning uchun testda soatni oldinga surib tekshirsa bo'ladi.
// Qoida: o'yinchiga faqat o'z ko'rinishi boradi, raqib kemalari hech qachon yuborilmaydi.
import { randomBytes, randomInt } from 'node:crypto';
import config from '../config/sozlamalar.json' with { type: 'json' };
import { type MapName, type Placement, mapByName, randomFleet, readFleet } from '../src/core/map.ts';
import { Match, type MatchState, type Player } from '../src/core/match.ts';
import { type Clock, CODE_LENGTH, CODE_LETTERS, type EndReason, type Ending, type OnlineMode, type Problem, type RoomState, type Snapshot, type Stage, type ToClient, type ToServer, packFlow } from '../src/online/xabar.ts';

const { placementSec, turnSec, missedTurnsToLose } = config.timers;
/** Raqib o'qining animatsiyasi va tarmoq kechikishi o'yinchining vaqtidan olinmaydi */
const WATCH_MS = 3000, NET_MS = 1000;
const MINUTE = 60_000, MAX_ROOMS = 2000, WAITING_PER_IP = 20, ROOMS_PER_IP = 80, AWAY_MS = 5 * MINUTE;
export const MAPS: Record<OnlineMode, readonly MapName[]> = { mavj: config.modes.mavj.maps as MapName[], tezkor: config.modes.tezkor.maps as MapName[] };

/** manzil faqat xotirada: bir joydan juda ko'p bo'sh xona ochilmasligi uchun, diskka yozilmaydi */
interface Person { id: string; ism: string; manzil: string; online: boolean; kod: string | null; wants: OnlineMode | null; seen: number }
/** manzil — xonani ochganniki: egasi chiqib ketsa yoki tarmog'i almashsa ham xona o'sha joy hisobida qoladi */
interface Room {
  kod: string; manzil: string; ochiq: boolean; rejim: OnlineMode; xarita: MapName; bosqich: Stage; jang: number;
  odam: [string, string | null];
  flot: [number[][] | null, number[][] | null];
  yana: [boolean, boolean]; otkaz: [number, number]; ketdi: [boolean, boolean];
  muddat: number | null; sabab: EndReason | null; yaratildi: number; tugadi: number | null;
  match: Match | null;
}
type SavedRoom = Omit<Room, 'match'> & { match: MatchState | null };
export interface Saved { version: 1; people: Person[]; rooms: SavedRoom[] }

const other = (p: Player): Player => (p === 0 ? 1 : 0);
const BOTH: readonly Player[] = [0, 1];

export class Hall {
  private readonly people = new Map<string, Person>();
  private readonly rooms = new Map<string, Room>();
  private readonly queue: Record<OnlineMode, string[]> = { mavj: [], tezkor: [] };
  private readonly send: (id: string, message: ToClient) => void;
  private readonly now: () => number;
  /** Diskka yozilmagan o'zgarish bor */
  dirty = false;

  constructor(send: (id: string, message: ToClient) => void, now: () => number = Date.now) {
    this.send = send;
    this.now = now;
  }

  get counts(): { odam: number; ulangan: number; xona: number; jang: number; navbat: number } {
    const people = [...this.people.values()], rooms = [...this.rooms.values()];
    return { odam: people.length, ulangan: people.filter((p) => p.online).length, xona: rooms.length, jang: rooms.filter((r) => r.bosqich === 'jang').length, navbat: this.queue.mavj.length + this.queue.tezkor.length };
  }

  // ------------------------------------------------------------ ulanish

  /** Yangi yoki qaytgan o'yinchi. Notanish id qabul qilinmaydi: yangisi beriladi. Ketidan `greet` chaqiriladi */
  admit(id: string | null, ism: string, manzil = ''): string {
    let person = id ? this.people.get(id) : undefined;
    if (!person) {
      person = { id: randomBytes(24).toString('base64url'), ism, manzil, online: true, kod: null, wants: null, seen: this.now() };
      this.people.set(person.id, person);
    }
    Object.assign(person, { ism, manzil, online: true, seen: this.now() });
    this.dirty = true;
    return person.id;
  }

  /** Salomga javob va davom etayotgan jangning holati */
  greet(id: string): void {
    const person = this.people.get(id)!, room = this.roomOf(person);
    this.send(id, { t: 'salom', id, xona: !!room });
    if (room) {
      const me = this.seat(room, id);
      if (me === 0) room.manzil ||= person.manzil; // server qayta ishga tushgach manzil bo'sh edi
      if (!this.begin(room)) this.tell(room, me, true);
      this.tell(room, other(me));
    }
  }

  /** Aloqa uzildi. Jang davom etadi: vaqti tugasa navbat o'tadi, qaytsa o'z joyiga o'tiradi */
  drop(id: string): void {
    const person = this.people.get(id);
    if (!person) return;
    Object.assign(person, { online: false, seen: this.now() });
    this.unqueue(person);
    const room = this.roomOf(person);
    if (room) this.tell(room, other(this.seat(room, id)));
    else this.people.delete(id);
  }

  handle(id: string, m: ToServer): void {
    const person = this.people.get(id);
    if (!person) return;
    person.seen = this.now();
    switch (m.t) {
      case 'yarat': {
        this.leave(person);
        const room = this.open(person, m.rejim, m.xarita, false);
        if (room) this.tell(room, 0);
        break;
      }
      case 'qara': {
        const room = this.joinable(person, m.kod);
        if (room) this.send(id, { t: 'taklif', kod: room.kod, ism: this.people.get(room.odam[0])!.ism, rejim: room.rejim, xarita: room.xarita });
        break;
      }
      case 'kir': {
        const room = this.joinable(person, m.kod);
        if (!room) break;
        this.leave(person);
        person.ism = m.ism;
        this.seatGuest(room, person);
        break;
      }
      case 'izla': this.search(person, m.rejim); break;
      case 'flot': this.place(person, m.kemalar); break;
      case 'oq': this.shoot(person, m.katak); break;
      case 'yana': this.again(person); break;
      case 'chiq': this.leave(person); break;
      case 'holat': { const room = this.roomOf(person); if (room) this.tell(room, this.seat(room, id), true); break; }
      case 'salom': case 'ping': break; // ulanish qatlami javob beradi
    }
    this.dirty = true;
  }

  // ------------------------------------------------------------ xona

  private roomOf(person: Person): Room | null { return (person.kod && this.rooms.get(person.kod)) || null; }
  private seat(room: Room, id: string): Player { return room.odam[0] === id ? 0 : 1; }
  private problem(id: string, sabab: Problem): null { this.send(id, { t: 'xato', sabab }); return null; }

  private open(person: Person, rejim: OnlineMode, xarita: MapName, ochiq: boolean): Room | null {
    if (!ochiq) {
      const near = this.near(person), waiting = near.filter((r) => r.bosqich === 'kutish');
      if (near.length >= ROOMS_PER_IP || (waiting.length >= WAITING_PER_IP && !this.evict(waiting))) return this.problem(person.id, 'toldi');
    }
    if (!this.space()) return this.problem(person.id, 'toldi');
    let kod: string;
    do kod = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join(''); while (this.rooms.has(kod));
    const room: Room = {
      kod, manzil: person.manzil, ochiq, rejim, xarita, bosqich: 'kutish', jang: 1, odam: [person.id, null], flot: [null, null], yana: [false, false], otkaz: [0, 0], ketdi: [false, false],
      muddat: null, sabab: null, yaratildi: this.now(), tugadi: null, match: null,
    };
    this.rooms.set(kod, room);
    person.kod = kod;
    return room;
  }

  /** Shu manzildan ochilgan xonalar */
  private near({ manzil }: Person): Room[] { return manzil ? [...this.rooms.values()].filter((r) => r.manzil === manzil) : []; }
  private space(): boolean { return this.rooms.size < MAX_ROOMS || this.evict([...this.rooms.values()]); }

  /** Bitta tashlab ketilgan xonani yopadi: hech kim kelmagani yoki tugab, hamma ketgani. Havola yuborish uchun boshqa ilovaga o'tgan odamniki turaveradi */
  private evict(rooms: Room[]): boolean {
    const away = (id: string | null) => { const p = id ? this.people.get(id) : null; return !p || (!p.online && this.now() - p.seen > AWAY_MS); };
    const old = rooms.find((r) => r.bosqich === 'tamom' ? r.odam.every((id, p) => r.ketdi[p] || away(id)) : r.bosqich === 'kutish' && !r.odam[1] && away(r.odam[0]));
    if (old) this.close(old);
    return !!old;
  }

  private joinable(person: Person, kod: string): Room | null {
    const room = this.rooms.get(kod);
    if (!room || room.ochiq) return this.problem(person.id, 'yoq');
    if (room.odam.includes(person.id)) return this.problem(person.id, 'ozingiz');
    return room.bosqich === 'kutish' && !room.odam[1] ? room : this.problem(person.id, 'band');
  }

  private seatGuest(room: Room, guest: Person): void {
    room.odam[1] = guest.id;
    guest.kod = room.kod;
    if (!this.begin(room)) for (const p of BOTH) this.tell(room, p);
  }

  /** Joylashtirish ikkalasi ham ulangan paytda boshlanadi: havolani yuborgani chiqib ketgan odamning vaqti yurmaydi */
  private begin(room: Room): boolean {
    if (room.bosqich !== 'kutish' || !room.odam[1] || !room.odam.every((id) => this.people.get(id!)?.online)) return false;
    this.arrange(room);
    return true;
  }

  private arrange(room: Room): void {
    Object.assign(room, { bosqich: 'joylash', flot: [null, null], yana: [false, false], otkaz: [0, 0], sabab: null, tugadi: null, match: null, muddat: this.now() + placementSec * 1000 + NET_MS });
    for (const p of BOTH) this.tell(room, p);
  }

  private place(person: Person, cells: number[][]): void {
    const room = this.roomOf(person);
    if (!room || room.bosqich !== 'joylash') return;
    const me = this.seat(room, person.id);
    if (room.flot[me]) return;
    if (!readFleet(mapByName(room.xarita), config.modes[room.rejim].fleet, cells)) { this.problem(person.id, 'flot'); return; }
    room.flot[me] = cells;
    if (room.flot.every(Boolean)) this.start(room);
    else for (const p of BOTH) this.tell(room, p);
  }

  private start(room: Room): void {
    const map = mapByName(room.xarita), { fleet } = config.modes[room.rejim], random = () => randomInt(2 ** 32) / 2 ** 32;
    // Vaqtida yubormaganning kemalarini server joylaydi
    const sides = room.flot.map((cells): { fleet: Placement[]; abilities: [] } => ({ fleet: cells ? readFleet(map, fleet, cells)! : randomFleet(map, fleet, random)!, abilities: [] }));
    room.match = new Match({ mode: room.rejim, map: room.xarita, seed: randomInt(2 ** 31), first: randomInt(2) as Player, sides: [sides[0], sides[1]] });
    Object.assign(room, { bosqich: 'jang', muddat: this.turnEnds() });
    for (const p of BOTH) this.tell(room, p, true);
  }

  private turnEnds(): number { return this.now() + turnSec * 1000 + WATCH_MS + NET_MS; }

  // ------------------------------------------------------------ jang

  private shoot(person: Person, cell: number): void {
    const room = this.roomOf(person);
    if (!room?.match || room.bosqich !== 'jang') return;
    const me = this.seat(room, person.id);
    if (room.match.check(me, { type: 'oq', cell })) { this.tell(room, me, true); return; } // ekrani eskirgan bo'lishi mumkin: holat qayta boradi
    room.otkaz[me] = 0;
    const { match } = room, foe = other(me), e = match.apply(me, { type: 'oq', cell })[0];
    if (e.type !== 'oq') return;
    room.muddat = match.winner === null ? this.turnEnds() : null;
    const q = this.left(room), sunk = e.sunk ? { s: e.sunk } : {};
    this.to(room, me, { t: 'natija', k: cell, n: e.result === 'miss' ? match.board(foe).number(cell) : -1, o: packFlow(e.flow), ...sunk, c: this.clock(match, me), q });
    this.to(room, foe, { t: 'otildi', k: cell, c: this.clock(match, foe), q });
    if (match.winner !== null) this.end(room, 'jang');
  }

  private clock(match: Match, p: Player): Clock { return [match.turn === p ? 1 : 0, match.shots, match.round]; }
  private to(room: Room, p: Player, message: ToClient): void { if (!room.ketdi[p]) this.send(room.odam[p]!, message); }

  private end(room: Room, sabab: EndReason): void {
    Object.assign(room, { bosqich: 'tamom', sabab, tugadi: this.now(), muddat: null });
    for (const p of BOTH) this.to(room, p, { t: 'tamom', tamom: this.ending(room, p)! });
  }
  private ending(room: Room, p: Player): Ending | null {
    const { match } = room;
    return match && match.winner !== null ? { yutdim: match.winner === p, sabab: room.sabab ?? 'jang', ochildi: match.view(p).foe.revealed! } : null;
  }

  private again(person: Person): void {
    const room = this.roomOf(person);
    if (!room) { this.problem(person.id, 'yoq'); return; }
    if (room.bosqich !== 'tamom' || room.ketdi.includes(true)) return;
    room.yana[this.seat(room, person.id)] = true;
    if (room.yana.every(Boolean)) { room.jang++; this.arrange(room); } else for (const p of BOTH) this.tell(room, p);
  }

  private leave(person: Person): void {
    this.unqueue(person);
    const room = this.roomOf(person);
    person.kod = null;
    if (!room) return;
    const me = this.seat(room, person.id), rest = room.odam[other(me)];
    if (room.bosqich === 'kutish' && me === 1) { room.odam[1] = null; this.tell(room, 0); return; }
    if (room.bosqich === 'kutish' || room.bosqich === 'joylash') {
      this.close(room);
      if (rest) this.problem(rest, 'raqib-chiqdi');
      return;
    }
    room.ketdi[me] = true;
    if (room.bosqich === 'jang') { room.match!.concede(me); this.end(room, 'chiqdi'); }
    this.tell(room, other(me));
    if (room.ketdi.every(Boolean)) this.close(room);
  }

  private close(room: Room): void {
    this.rooms.delete(room.kod);
    for (const id of room.odam) {
      const person = id ? this.people.get(id) : null;
      if (!person || person.kod !== room.kod) continue;
      person.kod = null;
      if (!person.online) this.people.delete(person.id);
    }
  }

  // ------------------------------------------------------------ tasodifiy raqib

  private search(person: Person, rejim: OnlineMode): void {
    this.leave(person);
    // Chegara har kimning o'ziga: xonasi ko'payib ketgan manzil navbatda turib, boshqalarning izlashini to'sib qo'ymaydi
    const allowed = (p: Person) => this.near(p).length < ROOMS_PER_IP;
    if (!allowed(person)) { this.problem(person.id, 'toldi'); return; }
    const list = this.queue[rejim], rival = list.map((id) => this.people.get(id)).find((p) => p?.online && p.id !== person.id && allowed(p));
    if (!rival) {
      person.wants = rejim;
      list.push(person.id);
      this.send(person.id, { t: 'izlash' });
      return;
    }
    if (!this.space()) { this.problem(person.id, 'toldi'); return; }
    this.unqueue(rival);
    const maps = MAPS[rejim];
    this.seatGuest(this.open(rival, rejim, maps[randomInt(maps.length)], true)!, person);
  }

  private unqueue(person: Person): void {
    if (person.wants) { const list = this.queue[person.wants], at = list.indexOf(person.id); if (at >= 0) list.splice(at, 1); }
    person.wants = null;
  }

  // ------------------------------------------------------------ holat va soat

  private left(room: Room): number | null { return room.muddat === null ? null : Math.max(0, room.muddat - NET_MS - this.now()); }

  /** full — jang holati ham qo'shiladi; oddiy xabarda (raqib ulandi, tayyor) u bormaydi */
  private tell(room: Room, p: Player, full = false): void {
    const id = room.odam[p], foeId = room.odam[other(p)], foe = foeId ? this.people.get(foeId) : undefined;
    if (!id || room.ketdi[p]) return;
    const xona: RoomState = {
      kod: room.kod, ochiq: room.ochiq, bosqich: room.bosqich, jang: room.jang, rejim: room.rejim, xarita: room.xarita, tayyor: !!room.flot[p], yana: room.yana[p],
      raqib: foe && !room.ketdi[other(p)] ? { ism: foe.ism, ulangan: foe.online, tayyor: !!room.flot[other(p)], yana: room.yana[other(p)] } : null,
      qoldi: this.left(room),
    };
    this.send(id, full && room.match ? { t: 'xona', xona, holat: this.snapshot(room, p) } : { t: 'xona', xona });
  }

  private snapshot(room: Room, p: Player): Snapshot {
    const match = room.match!, { mine, foe } = match.view(p);
    return {
      kemam: mine.ships, suvim: mine.water, buyim: mine.buoy, tushgan: mine.fell, tegdi: mine.hit,
      raqib: { suv: foe.water, buy: foe.buoys.map(([c]) => c), raqam: foe.buoys.map(([, n]) => n), tegdi: foe.hit, chokdi: foe.sunk },
      soat: this.clock(match, p), tamom: this.ending(room, p),
    };
  }

  /** Sekundiga bir necha marta chaqiriladi: muddati o'tgan narsalar */
  tick(): void {
    const now = this.now();
    for (const room of this.rooms.values()) {
      if (room.muddat !== null && now >= room.muddat) {
        this.dirty = true;
        if (room.bosqich === 'joylash') this.start(room);
        else if (room.match) {
          const { match } = room, late = match.turn;
          if (match.shots === 0) room.otkaz[late]++;
          if (room.otkaz[late] >= missedTurnsToLose) { match.concede(late); this.end(room, 'vaqt'); } else {
            match.skip(late);
            room.muddat = this.turnEnds();
            for (const p of BOTH) this.to(room, p, { t: 'navbat', c: this.clock(match, p), q: this.left(room) });
          }
        }
      }
      const host = this.people.get(room.odam[0]);
      if (room.bosqich === 'kutish' && (now - room.yaratildi > 180 * MINUTE || (!host?.online && now - (host?.seen ?? 0) > 30 * MINUTE))) {
        for (const id of room.odam) if (id) this.problem(id, 'yoq');
        this.close(room);
      }
      if (room.tugadi !== null && now - room.tugadi > 10 * MINUTE) this.close(room);
    }
  }

  // ------------------------------------------------------------ saqlash

  save(): Saved {
    const rooms = [...this.rooms.values()].map((r): SavedRoom => ({ ...r, manzil: '', match: r.match?.save() ?? null }));
    return { version: 1, people: [...this.people.values()].filter((p) => p.kod).map((p) => ({ ...p, manzil: '' })), rooms };
  }

  /** Server qayta ishga tushdi: janglar joyidan davom etadi, hammaga qaytib ulanish uchun vaqt beriladi */
  load(saved: Saved): void {
    const now = this.now();
    for (const p of saved.people) this.people.set(p.id, { ...p, online: false, wants: null, seen: now });
    for (const r of saved.rooms) this.rooms.set(r.kod, { ...r, manzil: '', match: r.match ? Match.load(r.match) : null, muddat: r.muddat === null ? null : Math.max(r.muddat, now + 30_000) });
  }
}
