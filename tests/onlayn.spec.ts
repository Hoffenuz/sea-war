// Ikki brauzer bir-biriga qarshi: havola, tasodifiy raqib, sahifani yangilash, aloqa uzilishi, chiqib ketish.
import { type Browser, type Page, devices, expect, test } from '@playwright/test';

type Game = { turn: number; winner: number | null; map: { size: number; level: Int8Array }; board(p: number): { shipAt: Int8Array; water: Uint8Array; buoy: Uint8Array; hit: Uint8Array; left: number; isClosed(c: number): boolean } };
interface Player { page: Page; problems: string[] }

/** Har o'yinchi alohida brauzer xotirasida; sahna 8 marta tez yuradi, lekin bir marta chiziladi: aks holda videokarta uchinchi sahifaga yetmaydi */
async function player(browser: Browser, url = '/?tekshiruv&webgl', options = {}): Promise<Player> {
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 }, reducedMotion: 'reduce', ...options }), page = await context.newPage(), problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_INTERNET/.test(m.text())) problems.push(m.text()); });
  await page.goto(url);
  await ready(page);
  return { page, problems };
}
const ready = async (page: Page) => {
  await page.waitForSelector('html[data-ready]', { timeout: 40_000 });
  await page.evaluate(() => { const s = window.mavj.scene, tick = s.tick.bind(s), r = s.renderer, draw = r.render; s.tick = (dt) => { r.render = () => {}; for (let i = 0; i < 7; i++) tick(dt); r.render = draw; tick(dt); }; });
};
const phase = (page: Page, name: string) => page.waitForFunction((n) => window.mavj.phase() === n, name, { timeout: 20_000 });
const choose = async (page: Page, kim: string, ism: string, rejim = 'Tezkor') => {
  await page.locator('#tanlash label', { hasText: kim }).click();
  await page.locator('#tanlash label', { hasText: rejim }).click();
  await page.locator('#ism').fill(ism);
  await page.locator('#oynash').click();
};
/** Havola orqali ikkalasi kemalarni joylashgacha */
async function friends(browser: Browser, options = {}): Promise<[Player, Player]> {
  const a = await player(browser);
  await choose(a.page, "Do'st", 'Ali');
  await expect(a.page.locator('#havola')).toHaveValue(/\?jang=[A-Z2-9]{6}$/);
  const code = (await a.page.locator('#havola').inputValue()).slice(-6), b = await player(browser, `/?tekshiruv&webgl&jang=${code}`, options);
  await expect(b.page.locator('#lobbi-nomi')).toHaveText('Ali sizni jangga chaqirdi');
  await b.page.locator('#ism').fill('Vali');
  await b.page.locator('#qoshilish').click();
  await Promise.all([phase(a.page, 'joylash'), phase(b.page, 'joylash')]);
  return [a, b];
}
const sail = async (...all: Player[]) => {
  for (const { page } of all) await page.locator('#tayyor').click();
  await Promise.all(all.map(({ page }) => phase(page, 'jang')));
};
/** Navbati kelgan odam otadi: nishon — berilgan ro'yxatdagi birinchi yopiq katak */
const idle = (page: Page) => page.waitForFunction(() => window.mavj.phase() !== 'jang' || !window.mavj.busy(), null, { timeout: 20_000 });
const view = (page: Page) => page.evaluate(() => {
  const g = window.mavj.match() as unknown as Game, b = (p: number) => ({ water: [...g.board(p).water], buoy: [...g.board(p).buoy], hit: [...g.board(p).hit], left: g.board(p).left });
  return { turn: g.turn, mine: b(0), foe: b(1), ships: [...g.board(0).shipAt].flatMap((s, c) => (s >= 0 ? [c] : [])), closed: [...Array(g.map.size).keys()].filter((c) => g.map.level[c] >= 0 && g.board(1).isClosed(c)) };
});
const fire = (page: Page, cell: number) => page.evaluate((c) => { void (window.mavj as unknown as { fire(at: object): Promise<void> }).fire({ side: 'foe', cell: c }); }, cell);
/** Ikkala ekran bir xil jangni ko'rsatadi */
const same = async (a: Player, b: Player) => {
  const [x, y] = await Promise.all([view(a.page), view(b.page)]);
  expect(x.turn).toBe(1 - y.turn);
  expect(x.foe).toEqual(y.mine);
  expect(y.foe).toEqual(x.mine);
};
/** `times` marta otiladi; `exact` bo'lsa Ali doim tegadi, Vali doim adashadi */
async function rounds(a: Player, b: Player, times: number, exact = false): Promise<void> {
  for (let k = 0; k < times; k++) {
    await Promise.all([idle(a.page), idle(b.page)]);
    if (await a.page.evaluate(() => window.mavj.phase()) !== 'jang') return;
    const [x, y] = await Promise.all([view(a.page), view(b.page)]), mine = x.turn === 0, me = mine ? x : y, target = new Set(mine ? y.ships : x.ships);
    const cell = exact ? me.closed.find((c) => target.has(c) === mine) ?? me.closed[0] : me.closed[(k * 7) % me.closed.length];
    await fire((mine ? a : b).page, cell);
    const opened = (page: Page, p: number) => page.waitForFunction(([at, who]) => !(window.mavj.match() as unknown as Game).board(who).isClosed(at), [cell, p], { timeout: 15_000 });
    await Promise.all([opened(a.page, mine ? 1 : 0), opened(b.page, mine ? 0 : 1)]);
  }
}
const done = async (...all: Player[]) => { for (const p of all) { expect(p.problems).toEqual([]); await p.page.context().close(); } };

test("havola: do'st qo'shiladi, jang oxirigacha boradi, yana o'ynaladi", async ({ browser }) => {
  test.setTimeout(150_000);
  const [a, b] = await friends(browser);
  await expect(a.page.locator('#navbat')).toContainText('Kemalarni joylang');
  await a.page.locator('#tayyor').click();
  await expect(a.page.locator('#navbat')).toContainText('Vali joylayapti');
  await b.page.locator('#tayyor').click();
  await Promise.all([phase(a.page, 'jang'), phase(b.page, 'jang')]);
  await expect(a.page.locator('#flot-raqib')).toContainText('Vali');
  await expect(b.page.locator('#flot-raqib')).toContainText('Ali');
  expect(await a.page.evaluate(() => (window.mavj.match() as unknown as { foe: { ships: unknown[] } }).foe.ships.length)).toBe(0); // raqib kemasi brauzerda yo'q
  await rounds(a, b, 4);
  await Promise.all([idle(a.page), idle(b.page)]);
  await same(a, b);
  await rounds(a, b, 80, true);
  await expect(a.page.locator('#natija-nomi')).toHaveText('Dengiz qaytdi!', { timeout: 20_000 });
  await expect(b.page.locator('#natija-nomi')).toHaveText('Bu safar dengiz qaytmadi', { timeout: 20_000 });
  await a.page.locator('#yana').click();
  await expect(b.page.locator('#natija-raqib')).toHaveText("Ali yana o'ynamoqchi.");
  await expect(a.page.locator('#yana')).toBeDisabled();
  await b.page.locator('#yana').click();
  await Promise.all([phase(a.page, 'joylash'), phase(b.page, 'joylash')]);
  await sail(a, b);
  await done(a, b);
});

test('tasodifiy raqib topiladi; sahifa yangilansa va aloqa uzilsa jang joyidan davom etadi', async ({ browser }) => {
  test.setTimeout(120_000);
  const [a, b] = await Promise.all([player(browser), player(browser)]);
  await choose(a.page, 'Onlayn', 'Ali', 'Mavj');
  await expect(a.page.locator('#lobbi-nomi')).toHaveText('Raqib izlayapmiz');
  await choose(b.page, 'Onlayn', 'Vali', 'Mavj');
  await Promise.all([phase(a.page, 'joylash'), phase(b.page, 'joylash')]);
  await sail(a, b);
  await rounds(a, b, 3);
  await Promise.all([idle(a.page), idle(b.page)]);
  const before = await view(a.page);

  await a.page.reload();
  await ready(a.page);
  await phase(a.page, 'jang');
  await idle(a.page);
  expect(await view(a.page)).toEqual(before);
  await same(a, b);

  // Keyingi xabar o'rniga ulanish uziladi; ping shu zahoti yuboriladi
  await b.page.evaluate(() => new Promise<void>((lost) => {
    const { send } = WebSocket.prototype;
    WebSocket.prototype.send = function () { WebSocket.prototype.send = send; this.addEventListener('close', () => lost()); this.close(); };
    document.dispatchEvent(new Event('visibilitychange'));
  }));
  await expect(b.page.locator('#aloqa')).toBeHidden({ timeout: 15_000 });
  await rounds(a, b, 3);
  await Promise.all([idle(a.page), idle(b.page)]);
  await same(a, b);

  await a.page.locator('#ochish').click();
  await a.page.locator('#menyuga').click();
  await expect(a.page.locator('#chiqish-gap')).toContainText('yutqazgan');
  await a.page.locator('#chiqish-ha').click();
  await phase(a.page, 'menyu');
  await expect(b.page.locator('#natija-gap')).toContainText('Ali jangdan chiqib ketdi', { timeout: 20_000 });
  await expect(b.page.locator('#yana')).toBeDisabled();
  await b.page.locator('#natija-menyu').click();
  await phase(b.page, 'menyu');
  await done(a, b);
});

test("raqib ketsa xabar beriladi, band va yo'q havola sababini aytadi", async ({ browser }) => {
  const [a, b] = await friends(browser), code = new URL(b.page.url()).searchParams.get('jang');
  const c = await player(browser, `/?tekshiruv&webgl&jang=${code}`);
  await expect(c.page.locator('#lobbi-gap')).toContainText('joy band');
  await c.page.locator('#lobbi-ortga').click();
  await expect(c.page.locator('#oynash')).toBeVisible();
  expect(c.page.url()).not.toContain('jang=');
  // Aloqasi uzilgan raqib haqida aytiladi
  await b.page.goto('about:blank');
  await expect(a.page.locator('#aloqa')).toContainText('Vali bilan aloqa uzildi');
  await a.page.locator('#ochish').click();
  await a.page.locator('#menyuga').click();
  await phase(a.page, 'menyu');
  const d = await player(browser, '/?tekshiruv&webgl&jang=ZZZZZZ');
  await expect(d.page.locator('#lobbi-gap')).toContainText('topilmadi');
  await done(a, b, c, d);
});

test('telefonda taklif va kutish oynasi surilmasdan sig\'adi', async ({ browser }) => {
  const phone = { ...devices['iPhone SE (3rd gen)'], defaultBrowserType: undefined }, [a, b] = await friends(browser, phone);
  await sail(a, b);
  await expect(b.page.locator('#vaqt')).toHaveText(/0:\d\d/);
  const c = await player(browser, '/?tekshiruv&webgl', phone);
  await c.page.locator('#tanlash label', { hasText: "Do'st" }).click();
  const fits = () => c.page.evaluate(() => { const m = document.getElementById('menyu')!; return m.scrollHeight - m.clientHeight; });
  expect(await fits()).toBeLessThanOrEqual(1);
  await c.page.locator('#oynash').click();
  await expect(c.page.locator('#havola')).toBeVisible();
  expect(await fits()).toBeLessThanOrEqual(1);
  await done(a, b, c);
});

test("vaqt tugasa navbat o'tadi va ikkala ekran bir xil qoladi", async ({ browser }) => {
  test.setTimeout(90_000);
  const [a, b] = await friends(browser);
  await sail(a, b);
  const { turn } = await view(a.page), [late, next] = turn === 0 ? [a, b] : [b, a];
  await expect(late.page.locator('#navbat')).toHaveClass(/shoshil/, { timeout: 35_000 });
  await expect(late.page.locator('#xabar')).toContainText('Vaqt tugadi', { timeout: 15_000 });
  await expect(next.page.locator('#xabar')).toContainText('vaqtida otmadi');
  await same(a, b);
  await rounds(a, b, 1);
  await same(a, b);
  await done(a, b);
});
