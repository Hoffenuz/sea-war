// Ustki oynalar: [data-ochadi] tugmasi oynani ochadi, tashqarisini bosish yopadi.
import type { Sound } from '../audio/ovoz.ts';

const dialogs = (): HTMLDialogElement[] => ['sozlama', 'yordam'].map((id) => document.getElementById(id) as HTMLDialogElement);
export const closeDialogs = (): void => { for (const d of dialogs()) d.close(); };

export function setupDialogs(): void {
  for (const b of document.querySelectorAll<HTMLElement>('[data-ochadi]')) b.addEventListener('click', () => {
    closeDialogs();
    const box = document.getElementById(b.dataset.ochadi!) as HTMLDialogElement;
    box.showModal();
    box.scrollTop = 0;
  });
  for (const d of dialogs()) {
    // Bosish ham, qo'yib yuborish ham tashqarida bo'lsin: surgichni chetga tortib yuborish oynani yopmaydi
    let outside = false;
    const beyond = (e: MouseEvent) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    d.addEventListener('pointerdown', (e) => { outside = beyond(e); });
    d.addEventListener('click', (e) => { if (outside && beyond(e)) d.close(); });
  }
}

/** Ovoz surgichlari va interfeys tovushlari */
export function setupSound(sound: Sound): void {
  for (const kind of ['tovush', 'musiqa'] as const) {
    const input = document.getElementById(kind) as HTMLInputElement, output = input.nextElementSibling!;
    const show = () => { output.textContent = input.value === '0' ? "o'chiq" : `${input.value}%`; };
    input.value = String(sound.volumes[kind]);
    show();
    input.addEventListener('input', () => { sound.set(kind, Number(input.value)); show(); });
    if (kind === 'tovush') input.addEventListener('change', () => sound.play('turn'));
  }
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.('button, a');
    if (b && b.id !== 'otish') sound.play(b.matches('[data-ochadi], [data-view], #mini, .yopish') ? 'paper' : 'tap');
  });
  document.addEventListener('change', (e) => { if ((e.target as Element).matches('select, [type=radio], [type=checkbox]')) sound.play('tap'); });
}
