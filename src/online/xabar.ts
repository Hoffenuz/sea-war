// Brauzer va server orasidagi xabarlar. Ikkalasi ham shu fayldan foydalanadi.
// Ixchamlik: jang paytida faqat o'zgargan narsa boradi. Suv, buy va navbatni brauzerning o'z yadrosi hisoblaydi,
// serverdan faqat u bila olmaydigan narsa keladi: raqib taxtasidagi natija va raqib qayerga otgani.
import type { FlowStep } from '../core/board.ts';
import type { MapName, SeaMap } from '../core/map.ts';

/** Xabar shakli o'zgarsa oshiriladi: eski sahifa «yangilang» degan javob oladi */
export const PROTOCOL = 1;
export const ONLINE_MODES = ['mavj', 'tezkor'] as const;
export type OnlineMode = (typeof ONLINE_MODES)[number];
/** Adashtiradigan belgilarsiz: 0 va O, 1 va I yo'q */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE_LENGTH = 6;
export const NAME_MAX = 16;

export type ToServer =
  /** id — serverdan avval olingan maxfiy belgi: uzilgan jangga shu bilan qaytiladi */
  | { t: 'salom'; v: number; id: string | null; ism: string }
  | { t: 'yarat'; rejim: OnlineMode; xarita: MapName }
  | { t: 'qara'; kod: string }
  /** Ism shu yerda ham boradi: taklif ochilganda u hali yozilmagan bo'ladi */
  | { t: 'kir'; kod: string; ism: string }
  | { t: 'izla'; rejim: OnlineMode }
  | { t: 'flot'; kemalar: number[][] }
  | { t: 'oq'; katak: number }
  | { t: 'yana' }
  /** Xona, jang yoki izlashdan chiqish */
  | { t: 'chiq' }
  /** Hozirgi holatni to'liq qayta yuborish */
  | { t: 'holat' }
  | { t: 'ping' };

export type Stage = 'kutish' | 'joylash' | 'jang' | 'tamom';
export type EndReason = 'jang' | 'chiqdi' | 'vaqt';
export type Problem = 'yoq' | 'band' | 'ozingiz' | 'eski' | 'toldi' | 'raqib-chiqdi' | 'flot' | 'almashdi';

export interface RoomState {
  kod: string;
  /** Do'stga havolami yoki tasodifiy raqibmi */
  ochiq: boolean;
  bosqich: Stage;
  /** Shu xonadagi nechanchi jang: «yana o'ynash» dan keyin oshadi */
  jang: number;
  rejim: OnlineMode;
  xarita: MapName;
  tayyor: boolean;
  yana: boolean;
  raqib: { ism: string; ulangan: boolean; tayyor: boolean; yana: boolean } | null;
  /** Muddatgacha qolgan millisekund */
  qoldi: number | null;
}

/** Navbat menikimi, shu navbatda nechta o'q otilgan, raund. Brauzer o'z hisobini shu bilan solishtiradi */
export type Clock = [mine: 0 | 1, shots: number, round: number];

/** Jangning to'liq holati: faqat boshida va qayta ulanganda keladi */
export interface Snapshot {
  kemam: number[][]; suvim: number[]; buyim: number[]; tushgan: number[]; tegdi: number[];
  raqib: { suv: number[]; buy: number[]; raqam: number[]; tegdi: number[]; chokdi: number[][] };
  soat: Clock;
  tamom: Ending | null;
}
export interface Ending { yutdim: boolean; sabab: EndReason; ochildi: number[][] }

export type ToClient =
  /** xona — davom etayotgan jangi bor, uning holati ketidan keladi */
  | { t: 'salom'; id: string; xona: boolean }
  | { t: 'taklif'; kod: string; ism: string; rejim: OnlineMode; xarita: MapName }
  | { t: 'izlash' }
  /** holat bo'lsa, ekran shundan noldan chiziladi */
  | { t: 'xona'; xona: RoomState; holat?: Snapshot }
  /** Mening o'qim: n — buy raqami yoki -1 (tegdi), o — suv ochgan kataklar, s — cho'kkan kema */
  | { t: 'natija'; k: number; n: number; o: number[]; s?: number[]; c: Clock; q: number | null }
  /** Raqib mening shu katagimga otdi: qolganini brauzer o'zi hisoblaydi */
  | { t: 'otildi'; k: number; c: Clock; q: number | null }
  /** Vaqt tugab, navbat o'tdi */
  | { t: 'navbat'; c: Clock; q: number | null }
  | { t: 'tamom'; tamom: Ending }
  | { t: 'xato'; sabab: Problem }
  | { t: 'ping' };

/** Ism faqat oddiy matn: boshqaruvchi va yo'nalish almashtiruvchi belgilar olib tashlanadi */
export function cleanName(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim() : '';
  return [...text].slice(0, NAME_MAX).join('').trim() || 'Mehmon';
}

const isCode = (x: unknown): x is string => typeof x === 'string' && x.length === CODE_LENGTH && [...x].every((c) => CODE_LETTERS.includes(c));
const isCell = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 100;

/** Tarmoqdan kelgan matn: shakli to'g'ri bo'lmasa null. Qoidani keyin yadro tekshiradi */
export function readMessage(text: string, maps: Record<OnlineMode, readonly string[]>): ToServer | null {
  let m: Record<string, unknown>;
  try { m = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (typeof m !== 'object' || m === null) return null;
  const mode = ONLINE_MODES.find((x) => x === m.rejim);
  switch (m.t) {
    case 'salom': return typeof m.v === 'number' && (m.id === null || (typeof m.id === 'string' && /^[\w-]{20,64}$/.test(m.id))) ? { t: 'salom', v: m.v, id: m.id, ism: cleanName(m.ism) } : null;
    case 'yarat': return mode && maps[mode].includes(m.xarita as string) ? { t: 'yarat', rejim: mode, xarita: m.xarita as MapName } : null;
    case 'izla': return mode ? { t: 'izla', rejim: mode } : null;
    case 'qara': return isCode(m.kod) ? { t: 'qara', kod: m.kod } : null;
    case 'kir': return isCode(m.kod) ? { t: 'kir', kod: m.kod, ism: cleanName(m.ism) } : null;
    case 'oq': return isCell(m.katak) ? { t: 'oq', katak: m.katak } : null;
    case 'flot': {
      const fleet = m.kemalar;
      return Array.isArray(fleet) && fleet.length <= 12 && fleet.every((s) => Array.isArray(s) && s.length >= 1 && s.length <= 4 && s.every(isCell)) ? { t: 'flot', kemalar: fleet as number[][] } : null;
    }
    case 'yana': case 'chiq': case 'holat': case 'ping': return { t: m.t };
    default: return null;
  }
}

/** Suv yo'li bitta songa sig'adi: katak va u qayerdan kelgani. Pog'onadan tushganini xarita aytadi */
export const packFlow = (flow: readonly FlowStep[]): number[] => flow.map((f) => f.cell + 100 * (f.from + 1));
export const unpackFlow = (map: SeaMap, packed: readonly number[]): FlowStep[] => packed.map((x) => {
  const cell = x % 100, from = Math.floor(x / 100) - 1;
  return { cell, from, fall: from >= 0 && map.level[cell] < map.level[from] };
});
