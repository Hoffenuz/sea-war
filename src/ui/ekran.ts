// To'liq ekran va telefon holati. Android: to'liq ekranda o'yin o'zi yonlama buriladi.
// iPhone ekranni burishga ruxsat bermaydi: u yerda telefonni yonboshlatish so'raladi.
const KEPT = 'mavj.ekran', HELD = 'mavj.holat', root = document.documentElement;
type Hold = 'yon' | 'tik';
const touch = matchMedia('(pointer: coarse)').matches;
export const isPhone = touch && Math.min(screen.width, screen.height) < 600;
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const able = !installed && document.fullscreenEnabled === true;
const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* yopiq rejim */ } };

let hold: Hold = read(HELD) === 'tik' ? 'tik' : 'yon', entering = false;
/** Ekranni o'zimiz bura olmaymiz: o'yinchining o'zi yonboshlatsin */
let byHand = !able && !installed;
const ask = (): void => { document.body.classList.toggle('bursin', isPhone && hold === 'yon' && byHand); };

async function turn(): Promise<void> {
  if (!isPhone) return;
  try {
    await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock(hold === 'yon' ? 'landscape' : 'portrait');
    byHand = false;
  } catch { byHand = true; }
  ask();
}
async function enter(): Promise<void> {
  if (entering) return;
  entering = true;
  try { await root.requestFullscreen({ navigationUI: 'hide' }); await turn(); } catch { /* brauzer rad etdi: o'yin oynada davom etadi */ }
  entering = false;
}

/** Bosish paytida chaqiriladi: brauzer to'liq ekranni faqat bosishdan keyin beradi */
export function goFull(): void { if (isPhone && able && !document.fullscreenElement && read(KEPT) !== 'oyna') void enter(); }

export function setupScreen(button: HTMLButtonElement, hint: HTMLElement, choice: HTMLSelectElement): void {
  button.hidden = !able;
  hint.hidden = able || installed || !touch;
  choice.closest('label')!.hidden = !isPhone;
  choice.value = hold;
  choice.addEventListener('change', () => {
    hold = choice.value as Hold;
    keep(HELD, hold);
    if (document.fullscreenElement || installed) void turn(); else { goFull(); ask(); }
  });
  const show = () => button.setAttribute('aria-pressed', String(!!document.fullscreenElement));
  document.addEventListener('fullscreenchange', show);
  show();
  button.addEventListener('click', () => {
    const full = !document.fullscreenElement;
    keep(KEPT, full ? 'toliq' : 'oyna');
    if (full) void enter(); else void document.exitFullscreen();
  });
  // Birinchi bosishning o'zida, menyudayoq buriladi. Ro'yxat va yozuv maydoni ochilayotganda xalaqit berilmaydi
  const first = (e: MouseEvent) => {
    if ((e.target as Element).closest('select, input:not([type=radio], [type=checkbox]), #ekran, a')) return;
    document.removeEventListener('click', first);
    goFull();
  };
  document.addEventListener('click', first);
  if (installed) void turn(); else ask();
}
