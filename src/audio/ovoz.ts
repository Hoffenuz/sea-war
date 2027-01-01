// O'yin ovozi: tovush va musiqa balandligi, manzara nisbati, brauzer ruxsati. Tovushlarning o'zi asbob.ts da.
// Asosiy g'oya: ovoz ham dengiz bilan qaytadi. Suv ochilgan sari shamol pasayib, to'lqin va chag'alay kuchayadi.
import { type Mood, Synth, Tune, finale } from './asbob.ts';

const KEPT = 'mavj.ovoz';
export interface Volumes { tovush: number; musiqa: number }
type Name = 'tap' | 'lift' | 'drop' | 'wrong' | 'paper' | 'tick' | 'turn' | 'hit' | 'sand';

const live = (): boolean => 'AudioContext' in window;
const curve = (x: number): number => (x / 100) ** 1.6; // quloq balandlikni tekis emas, darajali sezadi

export class Sound {
  volumes: Volumes = { tovush: 80, musiqa: 45 };
  private ctx: AudioContext | null = null;
  private effects!: Synth;
  private music!: Synth;
  private gains!: Record<keyof Volumes, GainNode>;
  private air!: { wind: AudioParam; sea: AudioParam };
  private readonly tune = new Tune();
  private next = 0;
  /** Yakun kuyi chalinayotganda asosiy kuy kutib turadi */
  private hush = 0;
  private share = 0.15;
  private gullAt = 0;

  constructor() {
    try { const old = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Volumes | null; if (old) for (const k of ['tovush', 'musiqa'] as const) if (Number.isFinite(old[k])) this.volumes[k] = Math.max(0, Math.min(100, old[k])); } catch { /* xotira yopiq */ }
    if (!live()) return;
    // Brauzer ovozni faqat birinchi bosishdan keyin yoqadi
    const wake = () => { this.open(); if (this.ctx?.state === 'suspended' && !document.hidden) void this.ctx.resume(); };
    for (const type of ['pointerup', 'keydown', 'touchend']) addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (this.ctx) void (document.hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => { /* keyingi bosishda yoqiladi */ }); });
  }

  private open(): void {
    if (this.ctx) return;
    const ctx = new AudioContext({ latencyHint: 'interactive' }), limit = ctx.createDynamicsCompressor();
    this.ctx = ctx;
    limit.threshold.value = -12;
    limit.ratio.value = 8;
    limit.attack.value = 0.003;
    limit.connect(ctx.destination);
    this.gains = { tovush: ctx.createGain(), musiqa: ctx.createGain() };
    for (const g of Object.values(this.gains)) { g.gain.value = 0; g.connect(limit); }
    this.effects = new Synth(ctx, this.gains.tovush);
    this.music = new Synth(ctx, this.gains.musiqa);
    this.air = this.effects.ambience();
    this.next = ctx.currentTime + 0.4;
    this.gullAt = ctx.currentTime + 6;
    this.apply();
    this.sea(this.share);
    setInterval(() => this.ahead(), 150);
  }

  set(kind: keyof Volumes, value: number): void {
    this.volumes[kind] = value;
    try { localStorage.setItem(KEPT, JSON.stringify(this.volumes)); } catch { /* xotira yopiq */ }
    this.apply();
  }
  private apply(): void { if (this.ctx) for (const k of ['tovush', 'musiqa'] as const) this.gains[k].gain.setTargetAtTime(curve(this.volumes[k]), this.ctx.currentTime, 0.05); }

  private get ready(): boolean { return this.ctx?.state === 'running' && this.volumes.tovush > 0; }
  /** Hozirdan `wait` soniya keyin */
  private at(wait = 0): number { return this.ctx!.currentTime + 0.01 + wait; }

  play(name: Name, wait = 0): void { if (this.ready) this.effects[name](this.at(wait)); }
  shot(mine: boolean): void { if (this.ready) this.effects.shot(this.at(), !mine); }

  /** O'q tushdi. `n` — buy raqami, `cells` — suv ochgan kataklar, `dry` — quruq qumga */
  land(e: { result: 'miss' | 'hit' | 'sunk'; n: number; cells: number; length: number; dry: boolean }): void {
    if (!this.ready) return;
    const s = this.effects, t = this.at();
    if (e.dry) s.sand(t); else s.splash(t, e.result === 'miss' ? 1 : 0.6);
    if (e.result === 'miss') { if (e.n) s.bell(t + 0.12, e.n); } else s.hit(t);
    if (e.result === 'sunk') s.sink(t + 0.1, e.length);
    if (e.cells > 1) s.flow(t + 0.1, e.cells);
  }

  end(won: boolean): void {
    if (this.ready) this.effects.flow(this.at(), 60);
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.hush = this.ctx.currentTime + 6;
    if (this.volumes.musiqa) finale(this.music, this.at(0.5), won);
  }

  mood(mood: Mood): void { this.tune.mood = mood; }

  /** Qaytgan dengiz ulushi, 0–1 */
  sea(share: number): void {
    this.share = share;
    if (!this.ctx) return;
    this.air.wind.setTargetAtTime(0.34 * (1 - share * 0.75), this.ctx.currentTime, 1.5);
    this.air.sea.setTargetAtTime(0.05 + 0.2 * share, this.ctx.currentTime, 1.5);
  }

  /** Kuy oldindan yarim soniyaga yozib boriladi: sahna og'irlashsa ham ritm buzilmaydi */
  private ahead(): void {
    const { ctx } = this;
    if (ctx?.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.next < now) this.next = now + 0.1;
    if (this.hush > now) this.next = Math.max(this.next, this.hush);
    while (this.next < now + 0.5) this.next += this.volumes.musiqa ? this.tune.play(this.music, this.next) : 0.25;
    if (now > this.gullAt) { this.gullAt = now + 9 + Math.random() * 16; if (Math.random() < this.share * 1.4) this.effects.gull(now + 0.1); }
  }
}
