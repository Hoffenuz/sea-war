// Sahifani foydalanuvchi kabi sinaydi: sichqoncha, klaviatura, barmoq, uchala ko'rinish va ikkala grafika tizimi.
import { type Page, devices, expect, test } from '@playwright/test';
import type { Vector3 } from 'three';

type Side = 'mine' | 'foe';
interface Hook {
  scene: { rig: { camera: { position: Vector3; matrixWorld: { elements: number[] } }; view: string; zoom: number; yaw: number } };
  battle: () => { map: { width: number; height: number; level: Int8Array }; boards: Record<Side, { water: Uint8Array; hit: Uint8Array; shipAt: Int8Array; ships: { place: { cells: number[] } }[]; number(c: number): number }> };
}

async function open(page: Page, query: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('powerPreference'))) problems.push(m.text()); });
  await page.goto('/sinov.html?tekshiruv&urug=73&xarita=borsakelmas' + query);
  await page.waitForSelector('html[data-ready]', { timeout: 40_000 });
  return problems;
}

/** Katak markazining ekrandagi nuqtasi */
const spot = (page: Page, side: Side, cell: number) => page.evaluate(([s, c]) => {
  const m = (window as unknown as { mavj: Hook }).mavj, { map } = m.battle(), { camera } = m.scene.rig, flat = m.scene.rig.view === 'xarita';
  const level = Math.max(0, map.level[c]) * 0.42, x = (s === 'mine' ? -1 : 1) * (map.width + 2.7) / 2 + (c % map.width) - map.width / 2 + 0.5;
  const p = camera.position.clone().set(x, flat ? 0 : s === 'mine' ? 1 : level, Math.floor(c / map.width) - map.height / 2 + 0.5).project(camera as never);
  return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
}, [side, cell] as const);

for (const [name, query] of [['WebGPU', ''], ['WebGL 2', '&webgl']] as const) test(name + ": uchala ko'rinishda bosilgan katakka o'q tegadi", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, query);
  await expect(page.locator('#olchov')).toContainText(name);
  // Maket: 76 (G8) atrofi bo'sh, suv 22 katakka yetadi
  let at = await spot(page, 'foe', 76);
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#xabar')).toHaveText("G8: atrofi bo'sh. 22 ta katakka suv yetdi.");
  await page.waitForTimeout(2200);
  // Xarita: har darajadan bittadan katak
  await page.keyboard.press('m');
  await expect(page.locator('[data-view=xarita]')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1000);
  for (const [side, cell, label] of [['foe', 90, 'A10'], ['foe', 21, 'B3'], ['foe', 33, 'D4'], ['mine', 9, 'J1'], ['mine', 77, 'H8']] as const) {
    at = await spot(page, side, cell);
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#xabar')).toContainText(label + ':');
    await page.waitForTimeout(1900);
  }
  await page.getByRole('button', { name: 'Kino' }).click();
  await page.waitForTimeout(1000);
  await page.keyboard.press('Tab'); // Tab faqat keyingi tugmaga o'tadi, ko'rinishni almashtirmaydi
  expect(await page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.scene.rig.view)).toBe('kino');
  expect(problems).toEqual([]);
});

test('klaviatura: strelka bilan nishon, Enter bilan otish, taxtadan taxtaga o\'tish', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, '');
  await page.locator('#sahna').focus();
  await page.keyboard.press('ArrowRight'); // boshlang'ich nishon F6: qoya
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#xabar')).toContainText('J10:');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft'); // chap chetdan o'z taxtamga
  await page.keyboard.press('Enter');
  await expect(page.locator('#xabar')).toContainText('J10:');
  expect(await page.evaluate(() => { const b = (window as unknown as { mavj: Hook }).mavj.battle().boards.mine; return b.water[99] + b.hit[99]; })).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('kamera: g\'ildirak nishon ostidagi joyni qo\'zg\'atmaydi, o\'ng tugma chegarada buradi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, '');
  const at = await spot(page, 'foe', 44);
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -120);
  await page.waitForTimeout(200);
  const near = await spot(page, 'foe', 44);
  expect(Math.hypot(near.x - at.x, near.y - at.y)).toBeLessThan(25);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(at.x - 900, at.y, { steps: 6 });
  await page.mouse.up({ button: 'right' });
  const { zoom, yaw } = await page.evaluate(() => { const { rig } = (window as unknown as { mavj: Hook }).mavj.scene; return { zoom: rig.zoom, yaw: rig.yaw }; });
  expect(zoom).toBeGreaterThan(1.5);
  expect(yaw).toBe(25);
  expect(await page.locator('#xabar').textContent()).not.toContain(':  '); // surish o'q bo'lib ketmaydi
  expect(await page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.battle().boards.foe.water.reduce((a, b) => a + b, 0))).toBe(0);
  expect(problems).toEqual([]);
});

test("qoyaga otilmaydi, Kino bosib o'tkaziladi, xarita o'q uchayotganda ham to'g'ri almashadi", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, '&webgl'), message = page.locator('#xabar');
  const view = () => page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.scene.rig.view);
  const found = () => page.evaluate(() => { const b = (window as unknown as { mavj: Hook }).mavj.battle().boards.foe; return [...b.water, ...b.hit].filter(Boolean).length; });
  const click = async (cell: number) => { const at = await spot(page, 'foe', cell); await page.mouse.click(at.x, at.y); };
  await page.keyboard.press('m');
  await page.waitForTimeout(1000);
  await click(44);
  await expect(message).toHaveText('E5: bu qoya, unga otilmaydi.');

  const korvet = await page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.battle().boards.foe.ships.find((s) => s.place.cells.length === 2)!.place.cells);
  await click(korvet[0]);
  await expect(message).toContainText('tegdi! Kema hali suzmoqda.');
  await page.waitForTimeout(1500);
  await click(korvet[1]);
  await expect(message).toContainText("Korvet cho'kdi.");
  await expect.poll(view).toBe('kino');
  await page.waitForTimeout(300);
  const before = await found();
  await page.mouse.click(640, 360);
  expect(await view()).toBe('xarita'); // o'q qaysi ko'rinishda otilgan bo'lsa, o'shanga qaytadi
  await page.waitForTimeout(1200);
  expect(await found()).toBe(before); // o'tkazish uchun bosish o'q bo'lib ketmaydi

  const relief = () => page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.battle().map.level.join());
  const old = await relief();
  await page.getByRole('button', { name: 'Sozlama' }).click();
  await click(90);
  await page.locator('#xarita').selectOption('ustyurt');
  await expect.poll(relief).not.toBe(old);
  await expect(message).toContainText('Yangi jang.');
  expect(await found()).toBe(0);
  for (const quality of ['past', 'yuqori']) { await page.locator('#sifat').selectOption(quality); await page.waitForTimeout(700); }
  expect(problems).toEqual([]);
});

test.describe('telefon', () => {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
  test.use(phone);
  test('birinchi tegish nishon oladi, ikkinchisi otadi, taxta almashadi', async ({ page }) => {
    const problems = await open(page, '&webgl');
    const at = await spot(page, 'foe', 76), opened = () => page.evaluate(() => (window as unknown as { mavj: Hook }).mavj.battle().boards.foe.water.reduce((a, b) => a + b, 0));
    await page.touchscreen.tap(at.x, at.y);
    await expect(page.locator('#xabar')).toContainText('G8 nishonda');
    expect(await opened()).toBe(0);
    await expect(page.getByRole('button', { name: 'Otish' })).toBeVisible();
    await page.waitForTimeout(300);
    const again = await spot(page, 'foe', 76); // «Otish» tugmasi chiqqach kadr bir oz siljiydi
    await page.touchscreen.tap(again.x, again.y);
    await expect.poll(opened).toBe(22);
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'Mening dengizim' }).tap();
    await page.waitForTimeout(700);
    const mine = await spot(page, 'mine', 44);
    expect(mine.x).toBeGreaterThan(100);
    expect(mine.x).toBeLessThan(312);
    // Yangi jangda eski nishon qolmaydi: o'sha katakka birinchi tegish yana faqat nishon oladi
    await page.touchscreen.tap(mine.x, mine.y);
    await page.getByRole('button', { name: 'Sozlama' }).tap();
    await page.getByRole('button', { name: 'Yangi jang' }).tap();
    await page.getByRole('button', { name: 'Sozlama' }).tap();
    await expect(page.getByRole('button', { name: 'Otish' })).toBeHidden();
    await page.touchscreen.tap(mine.x, mine.y);
    await expect(page.locator('#xabar')).toContainText('nishonda');
    expect(await page.evaluate(() => { const b = (window as unknown as { mavj: Hook }).mavj.battle().boards.mine; return [...b.water, ...b.hit].filter(Boolean).length; })).toBe(0);
    // Hech bir tugma ekrandan chiqib ketmagan
    for (const b of await page.locator('footer button:visible').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(412); expect(r.height).toBeGreaterThanOrEqual(44); }
    expect(problems).toEqual([]);
  });
});

test('«kam harakat»: kamera uchmaydi, suv bir zumda ochiladi', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await open(page, '&webgl');
  const at = await spot(page, 'foe', 76), t0 = Date.now();
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#xabar')).toContainText('G8:');
  await page.waitForTimeout(450);
  const next = await spot(page, 'foe', 90);
  await page.mouse.click(next.x, next.y);
  await expect(page.locator('#xabar')).toContainText('A10:', { timeout: 500 });
  expect(Date.now() - t0).toBeLessThan(2500);
  expect(problems).toEqual([]);
});
