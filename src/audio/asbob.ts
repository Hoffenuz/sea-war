// Hamma tovush shu yerda hisoblab chiqariladi: tayyor ovoz fayli yo'q, yuklanish og'irlashmaydi.
// Har tovush berilgan vaqtda boshlanadi va o'zi tugaydi, shuning uchun sinovda yozib olib o'lchasa bo'ladi.
import { createRandom } from '../core/rng.ts';

export class Synth {
  readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private readonly hiss: AudioBuffer;
  private readonly deep: AudioBuffer;
  private readonly strings = new Map<number, AudioBuffer>();
  private readonly random = createRandom(7);

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.hiss = this.buffer(2, () => this.random() * 2 - 1);
    let low = 0;
    this.deep = this.buffer(4, () => { low = (low + 0.02 * (this.random() * 2 - 1)) / 1.02; return low * 3.5; });
  }

  private buffer(sec: number, sample: (i: number) => number): AudioBuffer {
    const { sampleRate } = this.ctx, made = this.ctx.createBuffer(1, Math.round(sec * sampleRate), sampleRate), data = made.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = sample(i);
    // Takrorlanganda chertmasin: oxiri boshiga qo'shilib ketadi
    const join = Math.min(2000, data.length >> 2);
    for (let i = 0; i < join; i++) { const k = i / join, at = data.length - join + i; data[at] = data[at] * (1 - k) + data[i] * k; }
    return made;
  }

  /** Balandlik: tez ko'tarilib, `sec` ichida so'nadi */
  private fade(at: number, peak: number, sec: number, attack = 0.005, out: AudioNode = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = 0; // boshlanguncha jim: aks holda birinchi lahzada chertadi
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + sec);
    g.connect(out);
    return g;
  }
  private noise(at: number, sec: number, to: AudioNode, kind: 'hiss' | 'deep' = 'hiss'): void {
    const s = this.ctx.createBufferSource(), from = kind === 'hiss' ? this.hiss : this.deep;
    s.buffer = from;
    s.loop = true;
    s.connect(to);
    s.start(at, this.random() * from.duration * 0.9);
    s.stop(at + sec + 0.1);
  }
  private filter(type: BiquadFilterType, hz: number, q: number, to: AudioNode): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(to);
    return f;
  }
  private tone(at: number, sec: number, from: number, to: number, peak: number, type: OscillatorType = 'sine', attack = 0.005): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + sec);
    o.connect(this.fade(at, peak, sec, attack));
    o.start(at);
    o.stop(at + sec + attack + 0.05);
  }

  // ------------------------------------------------------------ jang

  /** To'p otildi; `far` — raqibniki, uzoqroqdan */
  shot(at: number, far: boolean): void {
    const k = far ? 0.5 : 1;
    this.tone(at, 0.42, far ? 95 : 130, 38, 0.75 * k);
    this.noise(at, 0.3, this.filter('lowpass', far ? 420 : 1100, 0.6, this.fade(at, 0.55 * k, 0.26)));
    const g = this.fade(at + 0.1, 0.085 * k, 0.5, 0.16), f = this.filter('bandpass', 1500, 2.2, g);
    f.frequency.setValueAtTime(1900, at + 0.1);
    f.frequency.exponentialRampToValueAtTime(520, at + 0.72);
    this.noise(at + 0.1, 0.66, f);
  }

  splash(at: number, power = 1): void {
    const f = this.filter('bandpass', 1400, 0.7, this.fade(at, 0.42 * power, 0.6, 0.012));
    f.frequency.setValueAtTime(2400, at);
    f.frequency.exponentialRampToValueAtTime(480, at + 0.55);
    this.noise(at, 0.65, f);
    this.tone(at, 0.2, 210, 75, 0.3 * power);
    for (let i = 0; i < 6; i++) { const t = at + 0.16 + this.random() * 0.45, hz = 650 + this.random() * 1100; this.tone(t, 0.07, hz, hz * 1.5, 0.035 * power); }
  }

  /** Quruq qumga tushdi: bo'g'iq zarba va sochilgan qum */
  sand(at: number): void {
    this.tone(at, 0.16, 120, 48, 0.5);
    this.noise(at, 0.3, this.filter('lowpass', 900, 0.5, this.fade(at, 0.4, 0.28)));
    this.noise(at + 0.06, 0.5, this.filter('highpass', 3200, 0.5, this.fade(at + 0.06, 0.05, 0.45, 0.05)));
  }

  /** Buy qo'ng'irog'i buydagi raqamga teng marta uriladi */
  bell(at: number, times: number): void {
    for (let i = 0; i < times; i++) {
      const t = at + i * 0.17, last = i === times - 1, soft = 0.7 + 0.3 * Math.min(1, i / 2);
      for (const [ratio, peak, sec] of [[0.5, 0.05, 1.1], [1, 0.13, 1.2], [2.01, 0.055, 0.8], [2.76, 0.045, 0.5], [5.4, 0.022, 0.22]]) this.tone(t, sec * (last ? 1.3 : 0.55), 784 * ratio, 784 * ratio, peak * soft, 'sine', 0.002);
    }
  }

  hit(at: number): void {
    this.tone(at, 0.28, 170, 52, 0.65);
    for (let i = 0; i < 5; i++) { const t = at + i * 0.035 * (1 + this.random()); this.noise(t, 0.06, this.filter('bandpass', 900 + this.random() * 1900, 2.5, this.fade(t, 0.5 - i * 0.07, 0.05, 0.001))); }
    for (const [hz, peak] of [[312, 0.1], [497, 0.07], [831, 0.045]]) this.tone(at + 0.01, 0.55, hz, hz * 0.985, peak, 'triangle', 0.002); // korpusning jaranglashi
  }

  /** Kema cho'kmoqda: zang g'ijirlaydi, ichidan havo chiqadi */
  sink(at: number, length: number): void {
    const sec = 0.9 + length * 0.4, { ctx } = this;
    for (let i = 0; i < 2; i++) {
      const t = at + 0.25 + i * sec * 0.42, o = ctx.createOscillator(), wob = ctx.createOscillator(), depth = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(74 - i * 9 - length * 3, t);
      o.frequency.linearRampToValueAtTime(52 - length * 3, t + sec * 0.5);
      wob.frequency.value = 7 + i * 3;
      depth.gain.value = 9;
      wob.connect(depth).connect(o.frequency);
      o.connect(this.filter('bandpass', 620 - i * 160, 5, this.fade(t, 0.8, sec * 0.7, 0.14)));
      for (const x of [o, wob]) { x.start(t); x.stop(t + sec * 0.5 + 0.25); }
    }
    this.noise(at, sec, this.filter('lowpass', 260, 0.7, this.fade(at, 1.1, sec * 1.2, 0.08)), 'deep');
    for (let i = 0; i < 6 + length * 3; i++) { const t = at + 0.3 + this.random() * sec, hz = 160 + this.random() * 420; this.tone(t, 0.1, hz, hz * 1.9, 0.1); }
  }

  /** Suv yoyilmoqda: qancha ko'p katak ochilsa, shuncha uzoq */
  flow(at: number, cells: number): void {
    const sec = Math.min(3, 0.5 + cells * 0.05), g = this.fade(at, Math.min(0.7, 0.3 + cells * 0.014), sec * 1.25, 0.18), f = this.filter('bandpass', 700, 0.8, g);
    f.frequency.setValueAtTime(420, at);
    f.frequency.linearRampToValueAtTime(1150, at + sec * 0.45);
    f.frequency.linearRampToValueAtTime(520, at + sec);
    this.noise(at, sec + 0.2, f);
    for (let i = 0; i < Math.min(16, cells); i++) { const t = at + this.random() * sec, hz = 480 + this.random() * 800; this.tone(t, 0.08, hz, hz * 1.35, 0.045); }
  }

  // ------------------------------------------------------------ interfeys

  tap(at: number): void { this.tone(at, 0.05, 520, 300, 0.1, 'triangle', 0.001); this.noise(at, 0.03, this.filter('bandpass', 2600, 1, this.fade(at, 0.06, 0.025, 0.001))); }
  lift(at: number): void { this.tone(at, 0.09, 260, 410, 0.1, 'triangle'); }
  drop(at: number): void { this.tone(at, 0.12, 190, 90, 0.34, 'triangle', 0.002); this.noise(at, 0.06, this.filter('lowpass', 1500, 0.6, this.fade(at, 0.16, 0.05, 0.001))); }
  wrong(at: number): void { this.tone(at, 0.13, 165, 150, 0.16, 'triangle'); this.tone(at + 0.13, 0.18, 130, 118, 0.16, 'triangle'); }
  paper(at: number): void { for (let i = 0; i < 3; i++) { const t = at + i * 0.07; this.noise(t, 0.12, this.filter('highpass', 2200 + i * 700, 0.6, this.fade(t, 0.06, 0.09, 0.02))); } }
  tick(at: number): void { this.tone(at, 0.035, 1250, 900, 0.14, 'triangle', 0.001); }
  /** Navbat keldi: kema qo'ng'irog'i ikki marta */
  turn(at: number): void { for (const d of [0, 0.16]) for (const [hz, p] of [[1174, 0.07], [2360, 0.025]]) this.tone(at + d, 0.5, hz, hz, p, 'sine', 0.002); }

  gull(at: number): void {
    const n = 2 + Math.floor(this.random() * 3), base = 900 + this.random() * 250;
    for (let i = 0; i < n; i++) {
      const t = at + i * 0.3, o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 0.9, t);
      o.frequency.linearRampToValueAtTime(base * 1.35, t + 0.07);
      o.frequency.linearRampToValueAtTime(base * 0.8, t + 0.24);
      o.connect(this.filter('bandpass', 1500, 2.5, this.fade(t, 0.13, 0.22, 0.04)));
      o.start(t);
      o.stop(t + 0.32);
    }
  }

  // ------------------------------------------------------------ musiqa

  /** Dutor tori: Karplus–Strong usuli — shovqin halqada aylanib, torga o'xshab so'nadi */
  private string(hz: number): AudioBuffer {
    const key = Math.round(hz * 10), old = this.strings.get(key);
    if (old) return old;
    const { sampleRate } = this.ctx, sec = 1.9, made = this.ctx.createBuffer(1, Math.round(sec * sampleRate), sampleRate), out = made.getChannelData(0);
    // Halqa uzunligi — tovush balandligi: butun qismi massivda, qoldig'i ikki nuqta orasidan olinadi
    const period = sampleRate / hz, n = Math.ceil(period + 0.5) - 1, part = n + 0.5 - period, line = new Float32Array(n + 1), rnd = createRandom(key), hold = hz < 200 ? 0.9965 : 0.994;
    // Ipak tor yumshoq: boshlang'ich shovqin silliqlanadi, tirnoq joyi bitta obertonni yo'qotadi
    let low = 0;
    for (let i = 0; i <= n; i++) { low += ((rnd() * 2 - 1) - low) * 0.55; line[i] = low; }
    const pick = Math.max(1, Math.round(n * 0.18)), first = line.slice();
    for (let i = 0; i <= n; i++) line[i] = first[i] - first[(i + pick) % (n + 1)] * 0.7;
    for (let i = 0, p = 0; i < out.length; i++) {
      const a = line[p], b = line[(p + 1) % (n + 1)], c = line[(p + 2) % (n + 1)];
      out[i] = a;
      line[p] = hold * 0.5 * (a + (b - a) * part + b + (c - b) * part);
      p = (p + 1) % (n + 1);
    }
    let top = 0;
    for (const v of out) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < out.length; i++) out[i] = (out[i] / top) * Math.min(1, (out.length - i) / 4000);
    this.strings.set(key, made);
    return made;
  }

  pluck(at: number, hz: number, peak: number): void {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.string(hz);
    g.gain.value = peak;
    s.connect(this.filter('lowpass', 3600, 0.4, this.filter('peaking', 420, 0.9, g))); // yog'och kosa jarangi
    g.connect(this.out);
    s.start(at);
  }

  /** Qo'biz: kamon bilan cho'zilgan, bir oz titragan ovoz */
  bow(at: number, sec: number, hz: number, peak: number): void {
    const { ctx } = this, g = ctx.createGain(), o = ctx.createOscillator(), wob = ctx.createOscillator(), depth = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + Math.min(0.5, sec * 0.35));
    g.gain.setValueAtTime(peak, at + sec * 0.7);
    g.gain.linearRampToValueAtTime(0, at + sec);
    g.connect(this.out);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz * 0.97, at);
    o.frequency.linearRampToValueAtTime(hz, at + 0.14);
    wob.frequency.value = 5.2;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(hz * 0.009, at + sec * 0.5);
    wob.connect(depth).connect(o.frequency);
    o.connect(this.filter('lowpass', 1300, 0.7, this.filter('peaking', 560, 1.4, g)));
    for (const x of [o, wob]) { x.start(at); x.stop(at + sec + 0.05); }
  }

  drum(at: number, peak: number, open: boolean): void {
    this.tone(at, open ? 0.22 : 0.09, open ? 118 : 205, open ? 72 : 170, peak, 'sine', 0.002);
    this.noise(at, 0.03, this.filter('bandpass', open ? 700 : 1900, 1.2, this.fade(at, peak * 0.3, 0.025, 0.001)));
  }

  // ------------------------------------------------------------ manzara

  /** Uzluksiz shamol va to'lqin; qaytgan ikki tugma bilan nisbati boshqariladi */
  ambience(): { wind: AudioParam; sea: AudioParam } {
    const { ctx } = this, now = ctx.currentTime;
    const layer = (kind: 'hiss' | 'deep', type: BiquadFilterType, hz: number, q: number, beat: number, sway: number): AudioParam => {
      const level = ctx.createGain(), swell = ctx.createGain(), slow = ctx.createOscillator(), depth = ctx.createGain(), s = ctx.createBufferSource();
      level.gain.value = 0;
      level.connect(this.out);
      swell.gain.value = 1 - sway;
      swell.connect(level);
      slow.frequency.value = beat;
      depth.gain.value = sway;
      slow.connect(depth).connect(swell.gain);
      s.buffer = kind === 'hiss' ? this.hiss : this.deep;
      s.loop = true;
      s.connect(this.filter(type, hz, q, swell));
      s.start(now);
      slow.start(now);
      return level.gain;
    };
    return { wind: layer('deep', 'bandpass', 430, 0.9, 0.083, 0.42), sea: layer('hiss', 'lowpass', 620, 0.3, 0.14, 0.5) };
  }
}

/** Re bosqichidagi tovushlar (Re Mi♭ Fa Sol Lya Si♭ Do): maqomlarga yaqin qator */
const STEPS = [0, 1, 3, 5, 7, 8, 10];
export const note = (step: number, base = 146.83): number => base * 2 ** (Math.floor(step / 7) + STEPS[((step % 7) + 7) % 7] / 12);

/** Bir zarbda chalinadigan kuy qoidalari: 6/8, past tor doim jaranglab turadi */
export type Mood = 'menyu' | 'jang' | 'tarang';
const MOODS: Record<Mood, { beat: number; melody: number; drum: number; bow: number }> = {
  menyu: { beat: 0.27, melody: 0.5, drum: 0, bow: 0.055 }, jang: { beat: 0.24, melody: 0.36, drum: 0.1, bow: 0 }, tarang: { beat: 0.2, melody: 0.48, drum: 0.22, bow: 0.03 },
};
const PHRASES = [[7, 8, 9, 8, 7, 6], [9, 10, 11, 10, 9, 7], [7, 7, 6, 5, 4, 4], [11, 9, 10, 8, 9, 7], [4, 5, 6, 7, 6, 7], [7, 6, 5, 4, 3, 4]];

export class Tune {
  private step = 0;
  private phrase = PHRASES[0];
  private readonly random = createRandom(20270101);
  mood: Mood = 'menyu';

  /** Navbatdagi sakkizlik. Qaytadi: undan keyingisigacha necha soniya */
  play(synth: Synth, at: number): number {
    const { beat, melody, drum, bow } = MOODS[this.mood], i = this.step % 12, bar = Math.floor(this.step / 12);
    if (i === 0) this.phrase = PHRASES[Math.floor(this.random() * PHRASES.length)];
    const loud = (x: number) => x * (0.85 + this.random() * 0.3), late = this.random() * 0.012;
    if (i % 6 === 0) synth.pluck(at, note(0), loud(0.3));
    if (i % 6 === 3) synth.pluck(at + late, note(bar % 4 === 3 ? 3 : 4, 73.42), loud(0.26));
    if (bar % 4 !== 3 || this.mood !== 'menyu') {
      if (i % 2 === 0 ? this.random() < 0.55 + melody * 0.7 : this.random() < melody * 0.5) {
        const hz = note(this.phrase[i >> 1]);
        synth.pluck(at + late, hz, loud(0.24));
        if (this.random() < 0.16) synth.pluck(at + late + beat / 2, hz, loud(0.13)); // qaytarma zarb
      }
    }
    if (drum && (i === 0 || i === 6)) synth.drum(at, drum, true);
    if (drum && (i === 4 || i === 5 || i === 10)) synth.drum(at, drum * 0.55, false);
    if (bow && i === 0 && bar % 2 === 0) synth.bow(at, beat * 20, note(this.phrase[2] - 7 * (this.mood === 'tarang' ? 1 : 0)), bow);
    this.step++;
    return beat;
  }
}

/** Jang tugaganda chalinadigan qisqa kuy */
export function finale(synth: Synth, at: number, won: boolean): void {
  const line = won ? [4, 7, 9, 11, 9, 11, 14] : [9, 8, 7, 5, 4, 1, 0], beat = won ? 0.17 : 0.34;
  line.forEach((s, i) => { synth.pluck(at + i * beat, note(s), 0.4); if (won) synth.pluck(at + i * beat, note(s - 7), 0.22); });
  const end = at + line.length * beat;
  if (won) { for (const s of [7, 11, 14]) synth.pluck(end, note(s), 0.3); synth.bow(end, 2.2, note(7), 0.09); synth.drum(at, 0.3, true); synth.drum(end, 0.35, true); } else synth.bow(at + 0.3, 3, note(0), 0.09);
}
