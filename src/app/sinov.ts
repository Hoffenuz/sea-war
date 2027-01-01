// 1-bosqich: texnik sinov sahifasi. Maqsadi — sahna uchala ko'rinishda qanchalik tez ishlashini o'lchash.
import '@fontsource/pt-serif/400.css';
import '@fontsource/pt-serif/700.css';
import '../ui/style.css';
import { type MapName, cellName } from '../core/map.ts';
import type { Side } from '../scene/layout.ts';
import { type Spot, listen } from '../ui/controls.ts';
import { runBenchmark } from './benchmark.ts';
import { MAP_TITLES, TestBattle } from './battle.ts';
import { $, QUALITIES, failed, openStage } from './stage.ts';

const params = new URLSearchParams(location.search);

async function start(): Promise<void> {
  const say = (text: string) => { $('xabar').textContent = text; };
  const mapSelect = $<HTMLSelectElement>('xarita'), all = $<HTMLInputElement>('hammasi'), film = $<HTMLInputElement>('film');
  const boardPick = $('taxta'), sides = [...boardPick.querySelectorAll<HTMLButtonElement>('button')], fireButton = $('otish'), panel = $('sozlama'), opener = $('ochish');

  mapSelect.append(...Object.entries(MAP_TITLES).map(([id, title]) => new Option(title, id, false, id === (params.get('xarita') ?? 'borsakelmas'))));
  const stage = await openStage(say), { canvas, footer, renderer, webgpu, scene, rig, bench, show, layout: fit } = stage;
  const link = $<HTMLAnchorElement>('tizim');
  link.textContent = params.has('webgl') ? 'WebGPU da ochish' : 'WebGL 2 da ochish';
  link.href = params.has('webgl') ? '?' : '?webgl';

  let seed = Number(params.get('urug') ?? 0) || (Math.random() * 1e9) | 0, battle!: TestBattle, chosen: Spot | null = null, shooting: Promise<void> | null = null, testing = false;
  const begin = () => {
    battle = new TestBattle(mapSelect.value as MapName, seed);
    scene.setBattle(battle.map, battle.boards);
    controls.clear();
    offer(false);
  };
  const layout = () => {
    scene.resize();
    boardPick.hidden = !rig.single;
    fit();
  };

  /** Telefonda nishon olingach chiqadigan «Otish» tugmasi; o'q uchayotganda kutib turadi */
  let offered = false;
  const offer = (on = offered) => { offered = on; fireButton.hidden = !on || shooting !== null; };

  const play = async ({ side, cell }: Spot) => {
    const reason = battle.refuse(side, cell);
    if (reason) { say(reason); return; }
    const { result, flow, text } = battle.shoot(side, cell);
    offer(false);
    scene.aim(null);
    await scene.fire(side, cell, { result, flow }, film.checked && !testing, () => { if (!testing) say(text); });
    scene.aim(chosen);
  };
  /** Bitta o'q tugamaguncha keyingisi boshlanmaydi */
  const fire = (at: Spot): Promise<void> => (shooting ??= play(at).finally(() => { shooting = null; offer(); }));

  const controls = listen(canvas, rig, {
    tap: () => scene.endFilm(),
    aim: (at) => { chosen = at; if (!shooting && !testing) scene.aim(at); },
    fire: (at) => { if (!testing) void fire(at); },
    touched: (at) => {
      const reason = battle.refuse(at.side, at.cell);
      offer(!reason);
      say(reason ?? `${cellName(battle.map, at.cell)} nishonda. Otish uchun yana bir marta tegining.`);
      layout();
    },
    key: (key) => {
      if (testing) return false;
      if (key === 'm') show(rig.view === 'xarita' ? 'maket' : 'xarita');
      else if (key === ' ' && rig.view === 'kino') { if (!scene.endFilm()) show('maket'); }
      else return false;
      return true;
    },
  });
  fireButton.addEventListener('click', () => { if (chosen && !testing) void fire(chosen); });
  for (const b of sides) b.addEventListener('click', () => {
    rig.focus = b.dataset.side as Side;
    for (const other of sides) other.setAttribute('aria-pressed', String(other === b));
  });
  const restart = async () => {
    await shooting; // uchayotgan o'q eski taxtaga tegishli
    seed = (Math.random() * 1e9) | 0;
    begin();
    say('Yangi jang. Sarob dengizidagi katakni tanlang.');
  };
  mapSelect.addEventListener('change', () => void restart());
  $('yangi').addEventListener('click', () => void restart());
  all.addEventListener('change', () => scene.showAll(all.checked));

  /** Sinov paytida taxta va tugmalar ishlamaydi: tasodifiy tegish o'lchovni buzmasin */
  const hold = (on: boolean) => { testing = stage.steady = canvas.inert = footer.inert = on; };
  $('sinov').addEventListener('click', () => void (async () => {
    hold(true);
    panel.hidden = true;
    opener.setAttribute('aria-expanded', 'false');
    await shooting;
    const parts = await runBenchmark({
      scene, log: bench, report: say,
      restart: () => { mapSelect.value = 'borsakelmas'; seed = 7; begin(); },
      fire: (side, cell) => fire({ side, cell }),
    });
    hold(false);
    show('maket');
    scene.showAll(all.checked);
    const { width, height } = canvas, text = [
      `Tizim: ${webgpu ? 'WebGPU' : 'WebGL 2'}, sifat: ${QUALITIES[stage.quality].toLowerCase()}, tasvir: ${width}×${height}`,
      `Videokarta: ${await gpuName(webgpu, renderer.getContext() as unknown as WebGL2RenderingContext)}`, '',
      ...parts.map(({ name, speed: s }) => `${name}: ${s.fps.toFixed(0)} FPS (eng sekin 1%: ${s.low.toFixed(0)})`),
    ].join('\n');
    $('natija-matni').textContent = text;
    $<HTMLDialogElement>('natija').showModal();
    say('Tezlik sinovi tugadi.');
  })());
  $('nusxa').addEventListener('click', () => void copy($('natija-matni')).then((ok) => { $('nusxa').textContent = ok ? 'Nusxa olindi' : 'Matnni belgilab, nusxa oling'; }));

  begin();
  addEventListener('resize', layout);
  layout();
  await stage.start();
  say(rig.single ? 'Katakka tegib nishon oling, yana bir tegib oting: suv qaytadi.' : "O'ng taxtadagi katakni bosing: suv qaytadi. Chap taxtada raqib o'qini sinaysiz.");
  if (import.meta.env.DEV || params.has('tekshiruv')) Object.assign(window, {
    // Tekshiruv skriptlari uchun: sahnani boshqarish va bir xil kadrda to'xtatish
    mavj: { scene, renderer, fire, show, battle: () => battle, still: stage.still },
  });
}

async function gpuName(webgpu: boolean, gl: WebGL2RenderingContext): Promise<string> {
  if (webgpu) {
    const info = (await (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ info: { vendor: string; architecture: string; description: string } } | null> } }).gpu?.requestAdapter())?.info;
    return info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') : "noma'lum";
  }
  return String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
}

/** http manzilda (telefon, Wi-Fi) buferga yozish ruxsat etilmaydi: eski usul ishlatiladi */
async function copy(from: HTMLElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(from.textContent ?? ''); return true; } catch {
    getSelection()?.selectAllChildren(from);
    return document.execCommand('copy');
  }
}

start().catch(failed);
