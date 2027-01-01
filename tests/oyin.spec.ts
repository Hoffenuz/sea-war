// O'yinni foydalanuvchi kabi o'ynaydi: menyu, joylashtirish, jang, natija.
import { type Page, devices, expect, test } from '@playwright/test';
import type { Vector3 } from 'three';

interface Hook {
  scene: { renderer: { render: (...a: unknown[]) => void }; tick(dt: number): void; rig: { camera: { position: Vector3 }; view: string } };
  phase(): string;
  busy(): boolean;
  placing(): { fleet: { cells: number[]; step: number }[] } | null;
  match(): { turn: number; round: number; winner: number | null; map: { width: number; height: number; size: number; level: Int8Array }; board(p: number): { shipAt: Int8Array; water: Uint8Array; hit: Uint8Array; left: number; isClosed(c: number): boolean } } | null;
}
declare global { interface Window { mavj: Hook } }

async function open(page: Page, query = ''): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?tekshiruv&urug=11' + query);
  await page.waitForSelector('html[data-ready]', { timeout: 40_000 });
  return problems;
}
/** Animatsiyani k marta tezlashtiradi */
const hurry = (page: Page, k: number) => page.evaluate((times) => { const s = window.mavj.scene, tick = s.tick.bind(s); s.tick = (dt) => { for (let i = 0; i < times; i++) tick(dt); }; }, k);
const spot = (page: Page, side: 'mine' | 'foe', cell: number, width = 10) => page.evaluate(([s, c, w]) => {
  const { camera } = window.mavj.scene.rig, p = camera.position.clone().set(((s === 'mine' ? -1 : 1) * (w + 2.7)) / 2 + (c % w) - w / 2 + 0.5, s === 'mine' && window.mavj.scene.rig.view !== 'xarita' ? 1 : 0, Math.floor(c / w) - w / 2 + 0.5).project(camera as never);
  return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
}, [side, cell, width] as const);
const fleet = (page: Page) => page.evaluate(() => window.mavj.placing()!.fleet.map((p) => [...p.cells]));
const drag = async (page: Page, from: number, to: number) => {
  const a = await spot(page, 'mine', from), b = await spot(page, 'mine', to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
};
const myTurn = (page: Page) => page.waitForFunction(() => window.mavj.phase() !== 'jang' || !window.mavj.busy(), null, { timeout: 30_000 });

test('kema suriladi, buriladi, noto\'g\'ri joydan sababi bilan qaytadi; klaviatura ham ishlaydi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, '&webgl'), message = page.locator('#xabar');
  await page.getByRole('button', { name: 'Kemalarni joylash' }).click();
  await page.waitForTimeout(1000);
  const start = await fleet(page), kater = start.findIndex((s) => s.length === 1), level = await page.evaluate(() => window.mavj.phase());
  expect(level).toBe('joylash');
  // Bo'sh, hech bir kemaga tegmaydigan katak
  const near = (a: number, b: number) => Math.abs((a % 10) - (b % 10)) < 2 && Math.abs(Math.floor(a / 10) - Math.floor(b / 10)) < 2;
  const others = start.filter((_, i) => i !== kater).flat(), rocks = [44, 45, 54, 55];
  const free = [...Array(100).keys()].find((c) => !rocks.includes(c) && !others.some((o) => near(o, c)) && c !== start[kater][0])!;
  await drag(page, start[kater][0], free);
  expect((await fleet(page))[kater]).toEqual([free]);
  await drag(page, free, 44);
  await expect(message).toHaveText('Bu yerda qoya bor. Kema joyiga qaytdi.');
  await drag(page, free, others[0]);
  await expect(message).toContainText('tegib qoldi');
  expect((await fleet(page))[kater]).toEqual([free]);

  await page.locator('#sahna').focus();
  const cursor = await spot(page, 'mine', free);
  await page.mouse.move(cursor.x, cursor.y);
  await page.keyboard.press('Enter');
  await expect(message).toContainText("Kema qo'lingizda");
  await page.keyboard.press('Escape');
  expect((await fleet(page))[kater]).toEqual([free]);

  // Uzun kemalarni ustiga bosib burib ko'ramiz: qoida hech qachon buzilmaydi. Hammasi tor joyda bo'lsa, qayta joylaymiz
  let turned = 0;
  for (let n = 0; n < 60 && !turned; n++) {
    const i = n % start.length;
    if (n && i === 0) await page.getByRole('button', { name: 'Qayta joylash' }).click();
    const before = (await fleet(page))[i];
    if (before.length === 1) continue;
    const at = await spot(page, 'mine', before[0]);
    await page.mouse.click(at.x, at.y);
    if ((await fleet(page))[i].join() !== before.join()) turned++;
    const now = await fleet(page);
    now.forEach((a, x) => now.forEach((b, y) => { if (x < y) expect(a.some((c) => b.some((d) => near(c, d)))).toBe(false); }));
  }
  expect(turned).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Qayta joylash' }).click();
  expect(await fleet(page)).not.toEqual(start);
  expect(problems).toEqual([]);
});

test('Tezkor jang: sichqoncha bilan boshidan natijagacha, keyin yana o\'ynash', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page, '&webgl');
  await page.getByText('Tezkor', { exact: true }).click();
  await expect(page.locator('#xarita option')).toHaveCount(2);
  await page.getByRole('button', { name: 'Kemalarni joylash' }).click();
  await page.waitForTimeout(900);
  const mine = await fleet(page);
  await page.getByRole('button', { name: 'Tayyor' }).click();
  await page.getByRole('button', { name: 'Xarita', exact: true }).click();
  await hurry(page, 8);
  await page.waitForTimeout(500);
  for (let shots = 0; shots < 80; shots++) {
    await myTurn(page);
    if ((await page.evaluate(() => window.mavj.phase())) !== 'jang') break;
    // Birinchi o'n o'q ko'r-ko'rona, qolgani aniq: jang albatta tugaydi
    const cell = await page.evaluate((blind) => { const m = window.mavj.match()!, b = m.board(1), closed = [...Array(m.map.size).keys()].filter((c) => b.isClosed(c)); return blind ? closed[(closed.length * 7) >> 4] : closed.find((c) => b.shipAt[c] >= 0)!; }, shots < 6);
    const at = await spot(page, 'foe', cell, 8);
    await page.mouse.click(at.x, at.y);
    await page.mouse.click(at.x, at.y); // ikkinchi bosish ortiqcha o'q bo'lib ketmasin
  }
  await expect(page.locator('#natija')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => { const m = window.mavj.match()!; return m.winner === 0 ? m.board(1).left : m.board(0).left; })).toBe(0);
  await page.getByRole('button', { name: "Yana o'ynash" }).click();
  expect(await page.evaluate(() => window.mavj.phase())).toBe('joylash');
  expect(await fleet(page)).toEqual(mine); // oldingi joylashuv saqlanadi
  expect(problems).toEqual([]);
});

test('jang o\'rtasida menyuga chiqib, yangisini boshlasa bo\'ladi; o\'z taxtasiga otib bo\'lmaydi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page);
  for (let k = 0; k < 2; k++) {
    await page.getByRole('button', { name: 'Kemalarni joylash' }).click();
    await page.getByRole('button', { name: 'Tayyor' }).click();
    await page.waitForTimeout(900);
    await myTurn(page);
    await page.waitForTimeout(800);
    if (k === 0) {
      const own = await spot(page, 'mine', 95), before = await page.evaluate(() => window.mavj.match()!.board(0).water.join());
      await page.mouse.click(own.x, own.y);
      await expect(page.locator('#xabar')).toContainText('Bu sizning dengizingiz');
      expect(await page.evaluate(() => window.mavj.match()!.board(0).water.join())).toBe(before);
      await page.evaluate(() => { const m = window.mavj as unknown as { fire(at: object): void }; m.fire({ side: 'foe', cell: 0 }); });
    }
    await page.getByRole('button', { name: 'Sozlama' }).click();
    await page.getByRole('button', { name: 'Bosh menyu' }).click(); // o'q hali uchmoqda
    await page.getByRole('button', { name: 'Jangdan chiqish' }).click();
    await expect(page.locator('#menyu')).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test('sozlama va yo\'riqnoma oynalari: ochiladi, yopiladi, ovoz balandligi saqlanadi, tovush chiqadi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page), menu = page.locator('#menyu'), settings = page.locator('#sozlama'), help = page.locator('#yordam');
  // Dasturga ketgan signal o'lchanadi: ovoz haqiqatan chalinayotgani shundan bilinadi
  const loud = () => page.evaluate(async () => {
    const s = (window.mavj as unknown as { sound: { ctx: AudioContext; gains: Record<string, GainNode> } }).sound, meter = s.ctx.createAnalyser(), data = new Float32Array(meter.fftSize);
    for (const g of Object.values(s.gains)) g.connect(meter);
    let peak = 0;
    for (const end = performance.now() + 1500; performance.now() < end;) { meter.getFloatTimeDomainData(data); for (const x of data) peak = Math.max(peak, Math.abs(x)); await new Promise((r) => setTimeout(r, 20)); }
    return peak;
  });
  await menu.getByRole('button', { name: "Qanday o'ynaladi?" }).click();
  await expect(help.locator('li')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await menu.getByRole('button', { name: 'Sozlama' }).click();
  await expect(settings.getByRole('button', { name: 'Bosh menyu' })).toBeHidden();
  expect(await loud()).toBeGreaterThan(0.01);
  await settings.getByLabel('Musiqa').fill('0');
  await settings.getByLabel('Tovush').fill('0');
  await expect(settings.locator('output').first()).toHaveText("o'chiq");
  await page.waitForTimeout(600);
  expect(await loud()).toBeLessThan(0.001);
  await settings.getByLabel('Tovush').fill('55');
  await page.mouse.click(8, 8); // tashqarisini bosish yopadi
  await expect(settings).toBeHidden();
  await page.reload();
  await page.waitForSelector('html[data-ready]');
  await menu.getByRole('button', { name: 'Sozlama' }).click();
  await expect(settings.getByLabel('Tovush')).toHaveValue('55');
  await expect(settings.getByLabel('Musiqa')).toHaveValue('0');
  // Sozlamadan yo'riqnomaga o'tilsa, ikkitasi ustma-ust qolmaydi
  await settings.getByRole('button', { name: "Qanday o'ynaladi?" }).click();
  await expect(settings).toBeHidden();
  await help.getByRole('button', { name: 'Yopish' }).click();
  await menu.getByRole('button', { name: 'Kemalarni joylash' }).click();
  expect(await page.evaluate(() => window.mavj.phase())).toBe('joylash');
  expect(problems).toEqual([]);
});

test.describe('telefon', () => {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
  test.use(phone);
  test('barmoq bilan surish, nishon va otish; hamma tugma ekranda', async ({ page }) => {
    const problems = await open(page, '&webgl'), fits = async () => { for (const b of await page.locator('button:visible, a:visible').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(412); expect(r.height).toBeGreaterThanOrEqual(40); } };
    await fits();
    await page.getByRole('button', { name: 'Kemalarni joylash' }).tap();
    await page.waitForTimeout(1000);
    await fits();
    await page.getByRole('button', { name: 'Tayyor' }).tap();
    await hurry(page, 3);
    await page.waitForTimeout(900);
    await myTurn(page);
    await page.waitForTimeout(700);
    await fits();
    const at = await spot(page, 'foe', 95), found = () => page.evaluate(() => { const b = window.mavj.match()!.board(1); return b.water[95] + b.hit[95]; });
    await page.touchscreen.tap(at.x, at.y);
    await expect(page.locator('#xabar')).toContainText('F10 nishonda');
    expect(await found()).toBe(0);
    await page.getByRole('button', { name: 'Otish' }).tap();
    await expect.poll(found).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  test('birinchi tegishda o\'zi yonlama buriladi; burib bo\'lmasa yonboshlatish so\'raladi; tik holat tanlansa saqlanadi', async ({ page }) => {
    // Kompyuterdagi Chrome ekranni burmaydi: nima so'ralgani yozib olinadi
    await page.addInitScript(() => { const asked: string[] = []; Object.assign(window, { asked }); (ScreenOrientation.prototype as unknown as { lock(to: string): Promise<void> }).lock = async (to) => { asked.push(to); if (sessionStorage.getItem('rad')) throw new Error('mumkin emas'); }; });
    const problems = await open(page, '&webgl'), asked = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked), hint = page.locator('#burish');
    await page.locator('#tanlash label', { hasText: 'Tezkor' }).tap();
    await expect.poll(asked).toEqual(['landscape']);
    await expect(hint).toBeHidden();
    await page.locator('#menyu').getByRole('button', { name: 'Sozlama' }).tap();
    await page.locator('#holat').selectOption('tik');
    await expect.poll(asked).toEqual(['landscape', 'portrait']);
    await page.evaluate(() => sessionStorage.setItem('rad', 'ha'));
    await page.locator('#holat').selectOption('yon');
    await page.locator('#sozlama .yopish').tap();
    await expect(hint).toBeVisible();
    await page.setViewportSize({ width: 839, height: 412 });
    await expect(hint).toBeHidden();
    expect(await page.locator('#menyu').evaluate((m) => m.scrollHeight - m.clientHeight)).toBeLessThanOrEqual(1);
    await page.reload();
    await page.waitForSelector('html[data-ready]');
    expect(await page.locator('#holat').inputValue()).toBe('yon');
    expect(problems).toEqual([]);
  });

  test('tik ekran: taxta enini to\'ldiradi, kichik xarita almashtiradi, yonboshlatsa ikkala taxta chiqadi', async ({ page }) => {
    const problems = await open(page, '&webgl'), focus = () => page.evaluate(() => (window.mavj.scene.rig as unknown as { focus: string }).focus), mini = page.locator('#mini');
    // Menyu surilmasdan sig'adi
    expect(await page.locator('#menyu').evaluate((m) => m.scrollHeight - m.clientHeight)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Kemalarni joylash' }).tap();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true); // jang to'liq ekranda
    await page.getByRole('button', { name: 'Tayyor' }).tap();
    await hurry(page, 3);
    await page.waitForTimeout(900);
    await myTurn(page);
    await page.waitForTimeout(700);
    const edges = async (side: 'mine' | 'foe') => { const [a, b, c] = [await spot(page, side, 0), await spot(page, side, 90), await spot(page, side, 99)]; return { top: a.y, low: b.y, wide: c.x - b.x }; };
    const wide = await page.evaluate(() => innerWidth), foe = await edges('foe');
    expect(foe.wide).toBeGreaterThan(wide * 0.8);
    expect(foe.top).toBeGreaterThan((await page.locator('header').boundingBox())!.height);
    expect(foe.low).toBeLessThan((await page.locator('#otish').boundingBox())!.y);
    await expect(page.locator('#otish')).toBeDisabled();

    await mini.tap();
    expect(await focus()).toBe('mine');
    await page.waitForTimeout(500);
    expect((await edges('mine')).wide).toBeGreaterThan(wide * 0.8);
    await mini.tap();
    expect(await focus()).toBe('foe');

    // Jangdan chiqish so'rovi to'liq ekranni buzmaydi
    await page.getByRole('button', { name: 'Sozlama' }).tap();
    await page.getByRole('button', { name: 'Bosh menyu' }).tap();
    await page.getByRole('button', { name: 'Davom etish' }).tap();
    expect(await page.evaluate(() => [window.mavj.phase(), !!document.fullscreenElement])).toEqual(['jang', true]);
    await page.getByRole('button', { name: 'Sozlama' }).tap();
    await page.getByRole('button', { name: "To'liq ekran" }).tap();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await page.locator('#sozlama').getByRole('button', { name: 'Yopish' }).tap();

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(500);
    await expect(mini).toBeHidden();
    for (const side of ['mine', 'foe'] as const) for (const cell of [0, 9, 90, 99]) {
      const at = await spot(page, side, cell);
      expect(at.x > 0 && at.x < 844 && at.y > 0 && at.y < 390).toBe(true);
    }
    expect(problems).toEqual([]);
  });
});
