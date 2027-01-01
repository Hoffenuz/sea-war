// Ikkala sahifaga umumiy narsa: chizgich, sahna, ko'rinish tugmalari, sifat va kadrlar aylanishi.
import config from '../../config/sozlamalar.json' with { type: 'json' };
import type { View } from '../scene/camera.ts';
import { BattleScene, type Quality, createRenderer, isWebGPU } from '../scene/scene.ts';
import { time } from '../scene/shared.ts';
import { FrameLog, speed } from './benchmark.ts';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const QUALITIES: Record<Quality, string> = { past: 'Past', orta: "O'rta", yuqori: 'Yuqori' };

export async function openStage(say: (text: string) => void) {
  const canvas = $<HTMLCanvasElement>('sahna'), header = document.querySelector('header')!, footer = document.querySelector('footer')!, select = $<HTMLSelectElement>('sifat'), stats = $('olchov');
  const params = new URLSearchParams(location.search), views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')], log = new FrameLog(), bench = new FrameLog();
  let quality = (params.get('sifat') ?? config.quality.start) as Quality, manual = params.has('sifat');
  select.append(...Object.entries(QUALITIES).map(([id, title]) => new Option(title, id, false, id === quality)));

  const renderer = await createRenderer(canvas, params.has('webgl')), webgpu = isWebGPU(renderer), scene = await BattleScene.create(renderer, quality), { rig } = scene;
  scene.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  select.addEventListener('change', () => { manual = true; quality = select.value as Quality; scene.setQuality(quality); });

  const stage = {
    canvas, footer, params, renderer, webgpu, scene, rig, bench,
    /** Tezlik sinovi paytida sifat o'zi o'zgarmaydi */
    steady: false,
    get quality() { return quality; },
    show(view: View): void {
      scene.setView(view);
      for (const b of views) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    },
    /** Taxtalar sarlavha va pastdagi narsa (odatda tugmalar) orasiga sig'adi */
    layout(floor: HTMLElement = footer): void {
      scene.resize();
      const h = innerHeight, low = Math.max(h * 0.45, floor.getBoundingClientRect().top);
      document.documentElement.style.setProperty('--pastki', `${h - low}px`);
      rig.insets = { top: (header.getBoundingClientRect().bottom + 4) / h, bottom: (h - low + 4) / h };
    },
    async start(): Promise<void> {
      rig.jump(rig.view);
      await scene.warmUp();
      let last = performance.now(), shown = last, slow = 0;
      renderer.setAnimationLoop((now: number) => {
        const ms = now - last;
        last = now;
        if (ms > 0 && ms < 1000) { log.add(ms); bench.add(ms); }
        scene.tick(Math.min(ms, 60) / 1000);
        if (now - shown < 500) return;
        shown = now;
        const times = log.take(), s = speed(times), info = renderer.info.render;
        if (!times.length) return;
        stats.textContent = `${s.fps.toFixed(0)} FPS · ${webgpu ? 'WebGPU' : 'WebGL 2'} · ${info.drawCalls} chaqiruv · ${Math.round(info.triangles / 1000)} ming uchburchak`;
        // Sekin qurilmada sifat o'zi pasayadi; foydalanuvchi tanlagan bo'lsa — tegilmaydi
        slow = s.fps < config.quality.autoDropBelowFps && !document.hidden ? slow + 1 : 0;
        if (slow >= 6 && !manual && !stage.steady && quality !== 'past') {
          quality = quality === 'yuqori' ? 'orta' : 'past';
          select.value = quality;
          scene.setQuality(quality);
          slow = -4;
          say(`Qurilma sekinlashdi, sifat pasaytirildi: ${QUALITIES[quality].toLowerCase()}.`);
        }
      });
      document.documentElement.dataset.ready = 'ha';
    },
    /** Tekshiruv uchun: bir xil kadrda to'xtatish */
    still(at: number): void { renderer.setAnimationLoop(null); time.value = at; scene.tick(0); scene.tick(0); },
  };
  for (const b of views) b.addEventListener('click', () => stage.show(b.dataset.view as View));
  const panel = $('sozlama'), opener = $('ochish');
  if (!(panel instanceof HTMLDialogElement)) opener.addEventListener('click', () => { panel.hidden = !panel.hidden; opener.setAttribute('aria-expanded', String(!panel.hidden)); });
  return stage;
}
export type Stage = Awaited<ReturnType<typeof openStage>>;

export const failed = (error: unknown): void => {
  console.error(error);
  $('xabar').textContent = `Sahna ochilmadi: ${error instanceof Error ? error.message : String(error)}. Brauzerni yangilab ko'ring.`;
};
