// Sichqoncha, barmoq va klaviatura. Jadvali: docs/03-korinishlar.md, «Boshqaruv».
import type { Rig } from '../scene/camera.ts';
import type { Side } from '../scene/layout.ts';

export interface Spot { side: Side; cell: number }

export interface ControlEvents {
  /** Har bosish avval shu yerga keladi; true — shu yerda tugadi */
  tap: () => boolean;
  aim: (at: Spot | null) => void;
  fire: (at: Spot) => void;
  /** Telefonda birinchi tegish faqat nishon oladi */
  touched: (at: Spot) => void;
  key: (key: string) => boolean;
  /** Bosilgan joyda sudraladigan narsa bo'lsa — true: shu bosish endi `carry` va `drop` ga boradi */
  grab?: (x: number, y: number) => boolean;
  carry?: (x: number, y: number) => void;
  drop?: (cancelled: boolean) => void;
}

/** Qaytadi: nishonni bekor qiladigan funksiya */
export function listen(canvas: HTMLCanvasElement, rig: Rig, events: ControlEvents): { clear: () => void } {
  const pointers = new Map<number, { x: number; y: number }>();
  let down: { x: number; y: number; button: number; moved: boolean; many: boolean } | null = null, held: number | null = null, chosen: Spot | null = null;
  const same = (a: Spot | null, b: Spot | null) => a?.side === b?.side && a?.cell === b?.cell;
  const choose = (at: Spot | null) => { if (!same(at, chosen)) { chosen = at; events.aim(at); } };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.button === 0 && pointers.size === 1 && events.grab?.(e.clientX, e.clientY)) { held = e.pointerId; return; }
    down = { x: e.clientX, y: e.clientY, button: e.button, moved: false, many: pointers.size > 1 };
  });

  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) { if (e.pointerType === 'mouse') choose(rig.pick(e.clientX, e.clientY)); return; }
    if (held !== null) { if (held === e.pointerId) events.carry?.(e.clientX, e.clientY); return; }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.moved = true;
    if (pointers.size === 2) {
      // Ikki barmoq: orasi — yaqinlashtirish, birga siljishi — burish
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1], before = Math.hypot(last.x - other.x, last.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0) rig.zoomAt(after / before, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      rig.turn((e.clientX - last.x) / 2);
    } else if (down?.moved) {
      if (e.pointerType !== 'mouse') choose(rig.pick(e.clientX, e.clientY));
      else if (down.button === 2) rig.turn(e.clientX - last.x);
      else rig.drag(last.x, last.y, e.clientX, e.clientY);
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });

  const release = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (held === e.pointerId) { held = null; down = null; events.drop?.(e.type === 'pointercancel'); return; }
    if (!down) return;
    const tap = down;
    if (pointers.size) return;
    down = null;
    if (e.type === 'pointercancel' || tap.many || tap.button !== 0 || (!tap.moved && events.tap())) return;
    const at = rig.pick(e.clientX, e.clientY);
    if (e.pointerType === 'mouse') { if (at && !tap.moved) events.fire(at); return; }
    if (at && !tap.moved && same(at, chosen)) events.fire(at);
    else { choose(at); if (at) events.touched(at); }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) choose(null); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoomAt(Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY); }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).closest('select, input, dialog')) return;
    if (e.target !== canvas && e.target !== document.body) { if (e.key.toLowerCase() === 'm' && events.key('m')) e.preventDefault(); return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      e.preventDefault();
      choose(rig.neighbour(chosen, step[0], step[1]));
    } else if (e.key === 'Enter' && chosen) events.fire(chosen);
    else if (events.key(e.key.toLowerCase())) e.preventDefault();
  });
  return { clear: () => choose(null) };
}
