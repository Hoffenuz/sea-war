// Kema joylashtirish: sudrash, burish, tasodifiy joylash, xavf xaritasi. Qoidani yadro tekshiradi (placeProblem).
import { type PlaceProblem, type Placement, type SeaMap, findPlacement, placeProblem, randomFleet } from '../core/map.ts';
import { Board } from '../core/board.ts';
import type { Random } from '../core/rng.ts';
import type { BattleScene } from '../scene/scene.ts';
import type { Spot } from './controls.ts';

const WHY: Record<PlaceProblem, string> = {
  chet: 'Kema xaritadan chiqib ketyapti.', qoya: 'Bu yerda qoya bor.', pogona: "Kema pog'ona ustida turibdi: hamma bo'lagi bir xil chuqurlikda bo'lsin.",
  tegib: "Kemalar bir-biriga tegib qoldi, orada bo'sh katak qolsin.",
};

export class Placing {
  fleet: Placement[];
  private readonly scene: BattleScene;
  private readonly map: SeaMap;
  private readonly random: Random;
  private readonly say: (text: string) => void;
  private readonly sound: (name: 'lift' | 'drop' | 'wrong') => void;
  private danger = false;
  /** Qo'lga olingan kema: `grip` — uning qaysi bo'lagidan ushlangani */
  private hand: { index: number; grip: number; vertical: boolean; cells: number[]; moved: boolean } | null = null;

  constructor(scene: BattleScene, map: SeaMap, lengths: readonly number[], random: Random, say: (text: string) => void, sound: (name: 'lift' | 'drop' | 'wrong') => void, fleet?: Placement[]) {
    this.scene = scene;
    this.map = map;
    this.random = random;
    this.say = say;
    this.sound = sound;
    this.fleet = fleet ?? randomFleet(map, lengths, random)!;
    this.refresh();
  }

  shuffle(): void {
    this.hand = null;
    this.fleet = randomFleet(this.map, this.fleet.map((p) => p.length), this.random)!;
    this.refresh();
    this.say('Kemalar qaytadan joylandi.');
  }

  /** Qancha ko'p qo'shni katak ko'rsa, o'sha joy shuncha qizil */
  showDanger(on: boolean): void {
    this.danger = on;
    const { level, seenBy, size } = this.map, cells = new Map<number, number>();
    if (on) for (let c = 0; c < size; c++) if (level[c] >= 0 && seenBy[c].length > 2) cells.set(c, ((seenBy[c].length - 2) / 6) * 0.8);
    this.scene.shade('mine', cells, '#c8321f');
  }

  get holding(): boolean { return this.hand !== null; }

  grab(at: Spot | null): boolean {
    const index = at?.side === 'mine' ? this.fleet.findIndex((p) => p.cells.includes(at.cell)) : -1;
    if (index < 0) return false;
    const place = this.fleet[index];
    this.hand = { index, grip: place.cells.indexOf(at!.cell), vertical: place.step > 1, cells: [...place.cells], moved: false };
    this.scene.hold(index, place.cells, false);
    this.sound('lift');
    return true;
  }

  carry(at: Spot | null): void {
    const { hand } = this;
    if (!hand || at?.side !== 'mine') return;
    const cells = this.cellsAt(at.cell, hand);
    if (cells.join() === hand.cells.join()) return;
    hand.cells = cells;
    hand.moved = true;
    this.preview();
  }

  /** Qo'yib yuborish. Siljimagan bo'lsa — burish */
  drop(cancelled = false): void {
    if (!cancelled && !this.hand?.moved) this.turn();
    const { hand } = this;
    if (!hand) return;
    const problem = cancelled ? null : this.problem();
    if (!cancelled && !problem) this.fleet[hand.index] = findPlacement(this.map, hand.cells)!;
    this.hand = null;
    this.refresh();
    this.sound(problem ? 'wrong' : 'drop');
    if (problem) this.say(`${WHY[problem]} Kema joyiga qaytdi.`);
  }

  /** Ushlab turgan bo'lagi atrofida buradi; sig'masa boshqa bo'lagini sinaydi */
  turn(): void {
    const { hand, map } = this;
    if (!hand || hand.cells.length === 1) return;
    const pivot = hand.cells[hand.grip], turned = { ...hand, vertical: !hand.vertical };
    const tries = [hand.grip, ...hand.cells.keys()].map((grip) => ({ grip, cells: this.cellsAt(pivot, { ...turned, grip }) }));
    const good = tries.find(({ cells }) => cells.includes(pivot) && !placeProblem(map, cells, this.others())) ?? tries[0];
    this.hand = { ...turned, ...good, moved: true };
    this.preview();
  }

  private others(): Placement[] { return this.fleet.filter((_, i) => i !== this.hand!.index); }
  private problem(): PlaceProblem | null { return placeProblem(this.map, this.hand!.cells, this.others()); }

  private cellsAt(cell: number, { grip, vertical, cells }: { grip: number; vertical: boolean; cells: number[] }): number[] {
    const { width, height } = this.map, n = cells.length - 1, keep = (x: number, max: number) => Math.max(0, Math.min(max, x));
    const row = keep(Math.floor(cell / width) - (vertical ? grip : 0), height - 1 - (vertical ? n : 0)), col = keep((cell % width) - (vertical ? 0 : grip), width - 1 - (vertical ? 0 : n));
    return cells.map((_, k) => (row + (vertical ? k : 0)) * width + col + (vertical ? 0 : k));
  }

  private preview(): void {
    const problem = this.problem();
    this.scene.hold(this.hand!.index, this.hand!.cells, !!problem);
    this.say(problem ? WHY[problem] : 'Joyi mos.');
  }

  private refresh(): void {
    this.scene.setBattle(this.map, { mine: new Board(this.map, this.fleet), foe: new Board(this.map, []) });
    if (this.danger) this.showDanger(true);
  }
}
