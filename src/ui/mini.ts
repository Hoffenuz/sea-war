// Kichik xarita: tik telefonda ikkinchi taxta tepada shu ko'rinishda turadi, bosilsa taxtalar almashadi.
import type { Board } from '../core/board.ts';
import type { Side } from '../scene/layout.ts';

const SEA = ['#3f8fb5', '#7dbfcd', '#b5e0dc'], SAND = ['#cfa468', '#dfc08a', '#f0ddb0'], INK = '#1d2b3f', RED = '#b52c1c';

/** `open` — jang tugagach raqib kemalari ham ko'rinadi */
export function drawMini(canvas: HTMLCanvasElement, board: Board, side: Side, open: boolean): void {
  const { map } = board, size = 22, g = canvas.getContext('2d')!;
  canvas.width = map.width * size;
  canvas.height = map.height * size;
  for (let cell = 0; cell < map.size; cell++) {
    const x = (cell % map.width) * size, y = Math.floor(cell / map.width) * size, level = map.level[cell], shot = board.water[cell] || board.hit[cell];
    // O'z dengizimda o'q suvni quritadi, raqibnikida qaytaradi
    g.fillStyle = level < 0 ? '#8b7f70' : ((side === 'mine') === !shot ? SEA : SAND)[level];
    g.fillRect(x, y, size, size);
    g.strokeStyle = 'rgb(29 43 63 / .22)';
    g.strokeRect(x + 0.5, y + 0.5, size, size);
  }
  for (const { place, sunk } of board.ships) {
    if (side === 'foe' && !sunk && !open) continue;
    const a = place.cells[0], b = place.cells[place.length - 1], x = (a % map.width) * size, y = Math.floor(a / map.width) * size;
    g.fillStyle = sunk ? 'rgb(29 43 63 / .5)' : INK;
    g.beginPath();
    g.roundRect(x + 3, y + 3, ((b % map.width) - (a % map.width) + 1) * size - 6, (Math.floor(b / map.width) - Math.floor(a / map.width) + 1) * size - 6, 6);
    g.fill();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = "700 19px 'PT Serif', Georgia, serif";
  for (let cell = 0; cell < map.size; cell++) {
    const x = ((cell % map.width) + 0.5) * size, y = (Math.floor(cell / map.width) + 0.5) * size;
    if (board.hit[cell]) {
      g.fillStyle = RED;
      g.beginPath();
      g.arc(x, y, size * 0.33, 0, Math.PI * 2);
      g.fill();
    } else if (board.buoy[cell]) {
      const n = board.number(cell);
      g.fillStyle = INK;
      if (n) g.fillText(String(n), x, y + 1);
      else g.fillRect(x - 2, y - 2, 4, 4);
    }
  }
}
