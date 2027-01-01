// To'liq ekran va tik holat. Android: Fullscreen API; iPhone: bosh ekranga o'rnatilgan ilova.
const KEPT = 'mavj.ekran', root = document.documentElement;
const touch = matchMedia('(pointer: coarse)').matches;
export const isPhone = touch && Math.min(screen.width, screen.height) < 600;
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const able = !installed && document.fullscreenEnabled === true;

/** Telefonni yonboshlatganda ham o'yin tik qoladi. Brauzer ruxsat bermasa, yotiq joylashuv ishlaydi */
async function upright(): Promise<void> {
  if (!isPhone) return;
  try { await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock('portrait'); } catch { /* iPhone va ba'zi brauzerlarda qulf yo'q */ }
}
async function enter(): Promise<void> {
  try { await root.requestFullscreen({ navigationUI: 'hide' }); await upright(); } catch { /* brauzer rad etdi: o'yin oynada davom etadi */ }
}
const wanted = (): boolean => { try { return localStorage.getItem(KEPT) !== 'oyna'; } catch { return true; } };
const keep = (full: boolean): void => { try { localStorage.setItem(KEPT, full ? 'toliq' : 'oyna'); } catch { /* yopiq rejim */ } };

/** Jang boshlanishidagi bosishda chaqiriladi: brauzer to'liq ekranni faqat bosishdan keyin beradi */
export function goFull(): void { if (isPhone && able && !document.fullscreenElement && wanted()) void enter(); }

export function setupScreen(button: HTMLButtonElement, hint: HTMLElement): void {
  button.hidden = !able;
  hint.hidden = able || installed || !touch;
  const show = () => button.setAttribute('aria-pressed', String(!!document.fullscreenElement));
  document.addEventListener('fullscreenchange', show);
  show();
  button.addEventListener('click', () => {
    const full = !document.fullscreenElement;
    keep(full);
    if (full) void enter(); else void document.exitFullscreen();
  });
  if (installed) void upright();
}
