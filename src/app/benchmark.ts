// Tezlik o'lchovi: kadrlar vaqti va uchala ko'rinishdan o'tadigan taxminan 45 soniyalik sinov.
import type { Side } from '../scene/layout.ts';
import type { BattleScene } from '../scene/scene.ts';

/** Oxirgi kadrlar vaqti, ms */
export class FrameLog {
  private times: number[] = [];

  add(ms: number): void { this.times.push(ms); }
  take(): number[] { const out = this.times; this.times = []; return out; }
}

export interface Speed { fps: number; low: number }

/** O'rtacha FPS va eng sekin 1% kadrdagi FPS */
export function speed(times: readonly number[]): Speed {
  if (!times.length) return { fps: 0, low: 0 };
  const total = times.reduce((a, b) => a + b, 0), slow = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(times.length / 100)));
  return { fps: (1000 * times.length) / total, low: (1000 * slow.length) / slow.reduce((a, b) => a + b, 0) };
}

const wait = (sec: number) => new Promise<void>((done) => setTimeout(done, sec * 1000));

export interface BenchmarkHost {
  scene: BattleScene;
  log: FrameLog;
  /** Bir xil jangni qayta quradi */
  restart: () => void;
  fire: (side: Side, cell: number) => Promise<void>;
  report: (text: string) => void;
}

export async function runBenchmark({ scene, log, restart, fire, report }: BenchmarkHost): Promise<{ name: string; speed: Speed }[]> {
  const out: { name: string; speed: Speed }[] = [], { rig } = scene;
  const part = async (name: string, work: () => Promise<void>) => {
    report(`Tezlik sinovi: ${name}. Ekranga tegmay turing.`);
    log.take();
    await work();
    out.push({ name, speed: speed(log.take()) });
  };
  restart();
  scene.showAll(true);
  scene.setView('maket');
  rig.home();
  await wait(2.5); // shaderlar tayyorlanishi natijaga kirmasin
  await part('Maket, 20 kema', () => wait(6));
  await part('Maket, kamera aylanadi', async () => {
    for (let i = 0; i < 300; i++) { rig.yaw = 24 * Math.sin((i / 300) * Math.PI * 4); await wait(0.02); }
    rig.home();
  });
  await part("Xarita va Maket almashadi", async () => {
    for (const view of ['xarita', 'maket', 'xarita', 'maket'] as const) { scene.setView(view); await wait(1.3); }
  });
  scene.setView('xarita');
  await wait(1);
  await part('Xarita', () => wait(5));
  scene.setView('maket');
  await wait(1);
  await part("O'qlar va oqayotgan suv", async () => {
    for (const [side, cell] of [['foe', 90], ['foe', 9], ['mine', 0], ['foe', 55], ['mine', 77], ['foe', 32]] as const) await fire(side, cell);
  });
  scene.setView('kino');
  await wait(1);
  await part('Kino', () => wait(6));
  scene.setView('maket');
  return out;
}
