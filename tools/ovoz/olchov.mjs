// Har tovushni brauzerda jim yozib oladi (OfflineAudioContext) va o'lchaydi: cho'qqi, o'rtacha balandlik, davomiyligi.
// node tools/ovoz/olchov.mjs [papka] — papka berilsa, .wav fayllar ham yoziladi
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const out = process.argv[2], made = await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, lib: { entry: 'src/audio/asbob.ts', formats: ['iife'], name: 'Asbob' } } });
const code = [made].flat()[0].output[0].code, browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
await page.addScriptTag({ content: code + ';window.Asbob = Asbob;' });
const jobs = {
  otish: [1, 's.shot(0, false)'], 'raqib-otishi': [1, 's.shot(0, true)'], suvga: [1.2, 's.splash(0)'], qumga: [1, 's.sand(0)'], 'qongiroq-3': [3, 's.bell(0, 3)'], 'qongiroq-7': [4, 's.bell(0, 7)'], tegdi: [1, 's.hit(0)'],
  'kater-chokdi': [3.5, 's.sink(0, 1)'], 'flagman-chokdi': [5, 's.sink(0, 4)'], 'suv-5': [1.5, 's.flow(0, 5)'], 'suv-50': [4, 's.flow(0, 50)'], bosish: [0.3, 's.tap(0)'], olish: [0.3, 's.lift(0)'], qoyish: [0.4, 's.drop(0)'], xato: [0.6, 's.wrong(0)'], qogoz: [0.6, 's.paper(0)'],
  soat: [0.2, 's.tick(0)'], navbat: [1, 's.turn(0)'], chagalay: [2, 's.gull(0)'],
  manzara: [12, 'const a = s.ambience(); a.wind.value = 0.3; a.sea.value = 0.15;'], galaba: [5, 'Asbob.finale(s, 0, true)'], maglubiyat: [6, 'Asbob.finale(s, 0, false)'],
  tor: [1.5, 's.pluck(0, Asbob.note(4), 1)'], ...Object.fromEntries(['menyu', 'jang', 'tarang'].map((m) => [`kuy-${m}`, [24, `const t = new Asbob.Tune(); t.mood = '${m}'; for (let at = 0.05; at < 22;) at += t.play(s, at);`]])),
};
const rows = [];
for (const [name, [sec, run]] of Object.entries(jobs)) {
  const b64 = await page.evaluate(async ([sec, run]) => {
    const ctx = new OfflineAudioContext(1, sec * 44100, 44100), s = new Asbob.Synth(ctx, ctx.destination);
    new Function('s', 'Asbob', run)(s, Asbob);
    const bytes = new Uint8Array((await ctx.startRendering()).getChannelData(0).buffer);
    let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  }, [sec, run]);
  const raw = Buffer.from(b64, 'base64'), data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  let peak = 0, sum = 0, last = 0, bad = 0;
  data.forEach((v, i) => { const a = Math.abs(v); if (!(a < 10)) bad++; peak = Math.max(peak, a); sum += v * v; if (a > 0.003) last = i; });
  rows.push({ tovush: name, choqqi: +peak.toFixed(2), ortacha: +Math.sqrt(sum / Math.max(1, last)).toFixed(3), soniya: +(last / 44100).toFixed(2), buzuq: bad });
  if (!out) continue;
  mkdirSync(out, { recursive: true });
  const wav = Buffer.alloc(44 + data.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(36 + data.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(88200, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  writeFileSync(`${out}/${name}.wav`, wav);
}
console.table(rows);
await browser.close();
