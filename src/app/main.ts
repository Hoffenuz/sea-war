// O'yin: bosh menyu → kemalarni joylash → jang (bot yoki onlayn raqib) → natija.
import '@fontsource/pt-serif/400.css';
import '@fontsource/pt-serif/700.css';
import '../ui/style.css';
import config from '../../config/sozlamalar.json' with { type: 'json' };
import { type BotName, makeBot, takeTurn } from '../bots/bots.ts';
import { type MapName, type Placement, cellName, mapByName, randomFleet } from '../core/map.ts';
import { type Action, type GameEvent, Match, type Player } from '../core/match.ts';
import { createRandom } from '../core/rng.ts';
import { OnlineGame, type Shot } from '../online/jang.ts';
import { Link, type LinkState, unfinished } from '../online/aloqa.ts';
import { CODE_LENGTH, type EndReason, type Problem, type RoomState, type Snapshot, type ToClient } from '../online/xabar.ts';
import type { Side } from '../scene/layout.ts';
import { type Spot, listen } from '../ui/controls.ts';
import { goFull, setupScreen } from '../ui/ekran.ts';
import { createLobby } from '../ui/lobbi.ts';
import { drawMini } from '../ui/mini.ts';
import { Placing } from '../ui/placing.ts';
import { closeDialogs, setupDialogs, setupSound } from '../ui/oynalar.ts';
import { Sound } from '../audio/ovoz.ts';
import { MAP_TITLES } from './battle.ts';
import { $, failed, openStage } from './stage.ts';

type Mode = 'mavj' | 'tezkor';
type Phase = 'menyu' | 'joylash' | 'jang' | 'tamom';
type Against = 'bot' | 'dost' | 'tasodif';
interface Choice { kim: Against; ism: string; rejim: Mode; raqib: BotName; xarita: MapName }
type Incoming = Extract<ToClient, { t: 'otildi' | 'navbat' | 'tamom' }>;

const ME = 0, BOT = 1, SAVED = 'mavj.tanlov';
const BOARD: Record<Player, Side> = { 0: 'mine', 1: 'foe' };
const BOT_NAMES: Record<BotName, string> = { matros: 'Matros', shturman: 'Shturman', kapitan: 'Kapitan' };
const MODE_TITLES: Record<Mode, string> = { mavj: 'Mavj 10×10', tezkor: 'Tezkor 8×8' };
const TROUBLE: Record<Problem, string> = {
  yoq: "Bu jang topilmadi: havola eskirgan yoki egasi bekor qilgan.", band: 'Bu jangda joy band, unga boshqa odam kirib bo\'lgan.',
  ozingiz: "Bu o'z havolangiz. Uni do'stingizga yuboring.", eski: "O'yin yangilangan. Sahifani yangilab, qaytadan kiring.",
  toldi: "Hozir server to'la. Birozdan keyin urinib ko'ring.", 'raqib-chiqdi': 'Raqib jang boshlanmasdan chiqib ketdi.',
  flot: 'Server kemalar joylashuvini qabul qilmadi. Qaytadan joylang.', almashdi: "Bu jang boshqa oynada ochildi. U yerda davom eting.",
};
/** Kompyuterdagi nusxadan yuborilgan havola ham do'stda ochilsin */
const SITE = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'https://game.izlanish.uz/' : location.origin + location.pathname;
const CLASSES = ['', 'Kater', 'Korvet', 'Kreyser', 'Flagman'];

async function start(): Promise<void> {
  const say = (text: string) => { $('xabar').textContent = text; }, sound = new Sound();
  const stage = await openStage(say), { canvas, params, renderer, scene, rig, show } = stage;
  const film = $<HTMLInputElement>('film'), turnLabel = $('navbat'), fireButton = $<HTMLButtonElement>('otish'), mini = $<HTMLButtonElement>('mini'), leave = $<HTMLDialogElement>('chiqish');
  const form = $<HTMLFormElement>('tanlash'), mapSelect = $<HTMLSelectElement>('xarita'), dialog = $<HTMLDialogElement>('natija'), danger = $('xavf');

  let seed = Number(params.get('urug') ?? 0) || (Math.random() * 1e9) | 0;
  let phase: Phase = 'menyu', choice: Choice = { kim: 'bot', ism: '', rejim: 'mavj', raqib: 'matros', xarita: 'borsakelmas' };
  let placing: Placing | null = null, game: Match | OnlineGame | null = null, random = createRandom(seed);
  /** Har yangi jangda o'sadi: eski jangning tugamagan animatsiyasi yangisiga aralashmaydi */
  let round = 0, busy = false, chosen: Spot | null = null, offered = false;

  // Onlayn: ulanish, xona, navbat muddati va hali ko'rsatilmagan xabarlar
  let link: Link | null = null, room: RoomState | null = null, deadline: number | null = null, ending: EndReason = 'jang';
  let inbox: Incoming[] = [], result: ((m: Extract<ToClient, { t: 'natija' }>) => void) | null = null, sent = false;
  const setup = () => room ?? choice;
  const foeName = () => (room ? room.raqib?.ism ?? lastFoe : BOT_NAMES[choice.raqib]);
  let lastFoe = 'Raqib';

  // ------------------------------------------------------------ ekran

  const setPhase = (next: Phase) => {
    phase = next;
    document.body.dataset.faza = next;
    round++;
    busy = false;
    $('menyu').hidden = next !== 'menyu';
    $('joylash').hidden = next !== 'joylash';
    $('korinish').hidden = next !== 'jang' && next !== 'tamom';
    $('yakun').hidden = next !== 'tamom';
    $('flot-men').hidden = $('flot-raqib').hidden = next !== 'jang' && next !== 'tamom';
    turnLabel.hidden = next === 'menyu' || (next === 'joylash' && !room);
    $('xabar-quti').hidden = next === 'menyu';
    $('menyuga').hidden = next === 'menyu';
    $('ochish').hidden = next === 'menyu'; // menyuda o'z tugmasi bor
    closeDialogs();
    sound.mood(next === 'jang' ? 'jang' : 'menyu');
    controls.clear();
    offer(false);
    layout();
  };
  const layout = () => {
    scene.resize(); // ekran burilgan bo'lishi mumkin: bitta taxtami yoki ikkitami, shundan keyin ma'lum
    document.body.classList.toggle('tik', rig.single);
    mini.hidden = !rig.single || (phase !== 'jang' && phase !== 'tamom');
    offer();
    stage.layout(phase === 'menyu' && rig.single ? $('menyu') : undefined);
  };
  const focus = (side: Side) => {
    rig.focus = side;
    drawOther();
  };
  /** Kichik xaritada — hozir katta ko'rinmayotgan taxta */
  const drawOther = () => {
    if (!game) return;
    const other: Side = rig.focus === 'foe' ? 'mine' : 'foe';
    drawMini(mini.querySelector('canvas')!, game.board(other === 'mine' ? ME : BOT), other, phase === 'tamom');
    mini.querySelector('span')!.textContent = other === 'mine' ? 'Dengizim' : 'Sarob';
    mini.setAttribute('aria-label', `${other === 'mine' ? 'Mening dengizim' : 'Sarob dengizi'}ni katta ko'rsatish`);
  };
  /** Tik ekranda «Otish» joyidan yo'qolmaydi, faqat xiralashadi: taxta har nishonda sakramasin */
  const offer = (on = offered) => {
    offered = on;
    const ready = on && !busy && phase === 'jang' && game?.turn === ME;
    fireButton.disabled = !ready;
    fireButton.hidden = !ready && !(rig.single && phase === 'jang');
  };

  /** Har kema — uzunligicha katakchalar; cho'kkani o'chirilgan, tegilgan bo'lagi (faqat o'zimniki) qizil */
  const drawFleets = () => {
    if (!game) return;
    for (const [id, who, title] of [['flot-men', ME, 'Siz'], ['flot-raqib', BOT, foeName()]] as const) {
      // Flot tarkibi ikkalasiga ma'lum; onlayn raqibning suzayotgan kemalari taxtada yo'q, shuning uchun uzunliklardan chiziladi
      const board = game.board(who), known = [...board.ships], fleet = config.modes[game.mode].fleet.map((length) => {
        const at = known.findIndex((s) => s.place.length === length), ship = at < 0 ? null : known.splice(at, 1)[0];
        return { cells: ship?.place.cells ?? Array.from({ length }, () => -1), sunk: !!ship?.sunk };
      });
      const afloat = fleet.filter((s) => !s.sunk).length, box = $(id);
      const rows = fleet.map((s) => {
        const ship = document.createElement('i');
        ship.className = s.sunk ? 'kema chokkan' : 'kema';
        for (const c of s.cells) ship.append(Object.assign(document.createElement('b'), { className: who === ME && board.hit[c] ? 'tegilgan' : '' }));
        return ship;
      });
      box.replaceChildren(Object.assign(document.createElement('span'), { textContent: `${title} ${afloat}` }), ...rows);
      box.setAttribute('aria-label', `${title}: ${fleet.length} kemadan ${afloat} tasi suzmoqda`);
    }
    $('navbat-gap').textContent = phase === 'tamom' ? 'Jang tugadi' : game.turn === ME ? `Sizning navbatingiz · ${game.shots + 1}-o'q` : room ? `${foeName()} navbati` : `${foeName()} otmoqda`;
    turnLabel.dataset.kim = game.turn === ME ? 'men' : 'raqib';
    drawOther();
    // Kemalar kam qolsa kuy tezlashadi; suv qaytgani sari to'lqin ovozi kuchayadi
    const sea = game.board(BOT), dry = game.map.level.filter((l) => l >= 0).length, sunk = (who: Player) => game!.board(who).ships.filter((s) => s.sunk).length;
    if (phase === 'jang') sound.mood(config.modes[game.mode].fleet.length - Math.max(sunk(ME), sunk(BOT)) <= 2 ? 'tarang' : 'jang');
    sound.sea(sea.water.reduce((a, b) => a + b, 0) / dry);
  };
  /** O'q tushgan zahoti: yozuv, flot va tovush */
  const landed = (e: GameEvent & { type: 'oq' }) => {
    say(describe(e));
    drawFleets();
    sound.land({ result: e.result, n: e.result === 'miss' ? game!.board(e.by === ME ? BOT : ME).number(e.cell) : 0, cells: e.flow.length, length: e.sunk?.length ?? 0, dry: e.by === ME });
  };

  // ------------------------------------------------------------ menyu va joylashtirish

  const fillMaps = () => {
    const names = config.modes[choice.rejim].maps as MapName[];
    if (!names.includes(choice.xarita)) choice.xarita = names[0];
    mapSelect.replaceChildren(...names.map((id) => new Option(MAP_TITLES[id], id, false, id === choice.xarita)));
  };
  const readChoice = () => {
    const data = new FormData(form);
    choice = { kim: data.get('kim') as Against, ism: $<HTMLInputElement>('ism').value.trim(), rejim: data.get('rejim') as Mode, raqib: data.get('raqib') as BotName, xarita: data.get('xarita') as MapName };
    fillMaps();
    fitForm();
  };
  /** Tanlovga tegishli bo'lmagan maydonlar ko'rinmaydi: onlaynda bot darajasi, tasodifiy jangda xarita yo'q */
  const fitForm = () => {
    const { kim } = choice;
    $('raqib-quti').hidden = kim !== 'bot';
    $('ism-quti').hidden = kim === 'bot';
    form.querySelector<HTMLElement>('.xarita')!.hidden = kim === 'tasodif';
    $('oynash').textContent = { bot: 'Kemalarni joylash', dost: 'Havola yaratish', tasodif: 'Raqib izlash' }[kim];
    if (phase === 'menyu') layout();
  };
  const menu = () => {
    offline();
    fitForm();
    placing = game = null;
    scene.showAll(false);
    // Menyu ortida tirik manzara: tasodifiy flot, biroz ochilgan raqib taxtasi
    const map = mapByName('borsakelmas'), rnd = createRandom(73), { fleet } = config.modes.mavj;
    const demo = new Match({ mode: 'mavj', map, sides: [{ fleet: randomFleet(map, fleet, rnd)! }, { fleet: randomFleet(map, fleet, rnd)! }] });
    demo.board(BOT).shoot(76);
    scene.setBattle(map, { mine: demo.board(ME), foe: demo.board(BOT) });
    focus('foe');
    show('maket');
    setPhase('menyu');
  };
  const arrange = (fleet?: Placement[]) => {
    game = null;
    sent = false;
    scene.showAll(false);
    danger.setAttribute('aria-pressed', 'false');
    random = createRandom(seed);
    focus('mine');
    show('xarita');
    placing = new Placing(scene, mapByName(setup().xarita), config.modes[setup().rejim].fleet, random, say, (name) => sound.play(name), fleet);
    setPhase('joylash');
    lockPlacing();
    say("Kemani suring, burish uchun ustiga bosing. Bo'lgach, «Tayyor»ni bosing.");
  };

  // ------------------------------------------------------------ jang

  const battle = () => {
    if (!placing) return;
    if (placing.holding) placing.drop();
    if (room) { sendFleet(); return; }
    const map = mapByName(choice.xarita), { fleet } = config.modes[choice.rejim], first = (random() < 0.5 ? ME : BOT) as Player;
    // Qobiliyatlar yadroda bor, tugmalari 5-bosqichda chiqadi: hozircha ikkala tomon ham ularsiz
    const match = new Match({ mode: choice.rejim, map: choice.xarita, seed, first, sides: [{ fleet: placing.fleet, abilities: [] }, { fleet: randomFleet(map, fleet, random)!, abilities: [] }] });
    placing.showDanger(false);
    scene.setBattle(map, { mine: match.board(ME), foe: match.board(BOT) });
    game = match;
    ending = 'jang';
    show('maket');
    setPhase('jang');
    drawFleets();
    say(first === ME ? 'Birinchi siz otasiz. Sarob dengizidan katak tanlang.' : `Birinchi ${foeName()} otadi.`);
    focus(first === ME ? 'foe' : 'mine');
    layout(); // flot ro'yxati to'lgach sarlavha balandroq
    if (first === BOT) void answer();
  };

  const shipName = (who: Player, cells: readonly number[]): string => {
    const { ships } = game!.board(who), same = ships.filter((s) => s.place.length === cells.length), index = same.findIndex((s) => s.place.cells.includes(cells[0]));
    return `${CLASSES[cells.length]} «${config.ships[String(cells.length) as keyof typeof config.ships].names[index]}»`;
  };
  const describe = (e: GameEvent & { type: 'oq' }): string => {
    const over = game!.winner !== null || game!.board(e.by === ME ? BOT : ME).left === 0, name = cellName(game!.map, e.cell), board = game!.board(e.by === ME ? BOT : ME), again = game!.turn === e.by && !over;
    if (e.result === 'miss') {
      const n = board.number(e.cell), opened = e.flow.length;
      if (e.by === ME) return n ? `${name}: yonida ${n} ta kema bo'lagi bor.` : `${name}: atrofi bo'sh, ${opened} ta katakka suv yetdi.`;
      return n ? `Raqib ${name} ga otdi, bo'sh. Buyda ${n}.` : `Raqib ${name} ga otdi, bo'sh. ${opened} ta katak qurib qoldi.`;
    }
    const next = again ? (e.by === ME ? ' Yana oting.' : '') : !over && e.by === ME ? " Uch o'q tugadi." : '';
    if (e.sunk) return `${e.by === ME ? 'Raqibning ' : 'Sizning '}${shipName(e.by === ME ? BOT : ME, e.sunk)} cho'kdi.${next}`;
    return e.by === ME ? `${name}: tegdi!${next}` : `Raqib ${name} da kemangizga tegdi.`;
  };

  /** Amalni bajaradi va ko'rsatadi. Jang almashib ketgan bo'lsa — false */
  const act = async (by: Player, action: Action): Promise<boolean> => {
    const now = round;
    for (const e of (game as Match).apply(by, action)) {
      if (e.type === 'oq') {
        sound.shot(by === ME);
        await scene.fire(BOARD[by === ME ? BOT : ME], e.cell, e, film.checked, () => landed(e));
      }
      if (now !== round) return false;
      if (e.type === 'tamom') { void finish(e.winner, action.type === 'oq' ? action.cell : 0); return false; }
    }
    return true;
  };

  const fire = async ({ side, cell }: Spot): Promise<void> => {
    if (phase !== 'jang' || busy || !game) return;
    if (game.turn !== ME) return;
    if (side === 'mine') { say("Bu sizning dengizingiz. Sarob dengizidagi katakka oting."); return; }
    if (game.check(ME, { type: 'oq', cell })) { say(game.map.level[cell] < 0 ? `${cellName(game.map, cell)}: bu qoya, unga otilmaydi.` : `${cellName(game.map, cell)} allaqachon ochilgan.`); return; }
    if (game instanceof OnlineGame) { await fireOnline(game, cell); return; }
    busy = true;
    offer(false);
    scene.aim(null);
    if (!(await act(ME, { type: 'oq', cell }))) return;
    drawFleets();
    if ((game.turn as Player) === BOT) { await answer(); return; }
    busy = false;
    offer();
    scene.aim(chosen);
  };

  /** Raqib navbati. Bot faqat o'z ko'rinishini oladi, kemalarim joyini emas */
  const answer = async (): Promise<void> => {
    const now = round, match = game as Match;
    busy = true;
    drawFleets();
    await scene.pause(config.animation.botPauseSec);
    if (now !== round) return;
    focus('mine');
    if (rig.single) await scene.pause(config.animation.turnSwitchSec);
    for (const action of takeTurn(() => match.view(BOT), match.map, makeBot(choice.raqib), makeBot('shturman'), random)) {
      if (now !== round || !(await act(BOT, action))) return;
      await scene.pause(0.45);
      if (now !== round) return;
    }
    busy = false;
    sound.play('turn');
    focus('foe');
    drawFleets();
    offer();
    scene.aim(chosen);
  };

  const finish = async (winner: Player, from: number): Promise<void> => {
    const won = winner === ME, over = game!, foe = foeName();
    leave.close();
    setPhase('tamom');
    const now = round;
    busy = true;
    drawFleets();
    sound.end(won);
    const why = ending === 'chiqdi' && won ? `${foe} jangdan chiqib ketdi.` : ending === 'vaqt' ? (won ? `${foe} uch navbat ketma-ket otmadi.` : 'Uch navbat ketma-ket otmadingiz.') : '';
    say(why || (won ? 'Dengiz qaytdi! Siz yutdingiz.' : 'Dengizingiz qurib qoldi. Raqib yutdi.'));
    focus(won ? 'foe' : 'mine');
    scene.showAll(true);
    await scene.drown(won ? 'foe' : 'mine', from);
    if (now !== round) return;
    await scene.pause(1.2);
    if (now !== round) return;
    const left = over.board(ME).ships.filter((s) => !s.sunk).length, his = over.board(BOT), hits = config.modes[over.mode].fleet.reduce((a, b) => a + b, 0) - his.left, shots = hits + his.buoy.reduce((a, b) => a + b, 0);
    dialog.dataset.holat = won ? 'yutuq' : 'maglub';
    $('natija-nomi').textContent = won ? 'Dengiz qaytdi!' : 'Bu safar dengiz qaytmadi';
    $('natija-gap').textContent = why ? `${why} ${won ? "G'alaba sizniki." : "Jang raqibga o'tdi."}` : won ? `${foe} yengildi, ${left} ta kemangiz suzib qoldi.` : `${foe} yutdi. Uning ${his.left} ta bo'lagi topilmay qoldi, joylari endi taxtada ko'rinib turibdi.`;
    const numbers: [string, string][] = [['Raund', String(over.round)], ["Otgan o'qingiz", String(shots)], ['Aniqlik', shots ? `${Math.round((100 * hits) / shots)}%` : '—']];
    $('natija-son').replaceChildren(...numbers.map(([k, v]) => { const tile = document.createElement('div'); tile.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); return tile; }));
    drawRival();
    if (!dialog.open) dialog.showModal();
  };

  // ------------------------------------------------------------ onlayn

  const connect = (id: string | null = null): Link => (link ??= new Link(id, () => choice.ism, receive, linked));
  const offline = () => {
    link?.close();
    resuming = false;
    link = room = result = deadline = null;
    inbox = [];
    lobby.hide();
    $('aloqa').hidden = true;
    if (!inviteCode && new URLSearchParams(location.search).has('jang')) { const url = new URL(location.href); url.searchParams.delete('jang'); history.replaceState(null, '', url); }
  };
  const setDeadline = (left: number | null) => { deadline = left === null ? null : performance.now() + left; drawClock(); };
  const drawClock = () => {
    const left = deadline === null || !room || phase === 'menyu' || phase === 'tamom' ? null : Math.max(0, deadline - performance.now()), box = $('vaqt');
    // Raqib o'qi ko'rsatilayotgan paytda ortiqcha soniyalar ko'rinmaydi
    const sec = left === null ? 0 : Math.min(Math.ceil(left / 1000), phase === 'jang' ? config.timers.turnSec : config.timers.placementSec);
    box.textContent = left === null ? '' : ` · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const hurry = left !== null && sec <= 5 && (phase === 'joylash' ? !sent : game?.turn === ME);
    turnLabel.classList.toggle('shoshil', hurry);
    if (hurry && sec !== ticked && sec > 0) sound.play('tick');
    ticked = hurry ? sec : 0;
    if (phase === 'joylash' && left !== null && left < 800 && !sent) sendFleet();
  };
  let ticked = 0;
  setInterval(drawClock, 250);

  /** Boshqa oynada bo'lgan o'yinchini varaq nomi bilan chaqiradi */
  const title = document.title, call = (text: string) => { if (document.hidden) document.title = text; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = title; });

  const sendFleet = () => {
    if (!placing || sent) return;
    if (placing.holding) placing.drop(true);
    sent = !!link?.send({ t: 'flot', kemalar: placing.fleet.map((p) => [...p.cells]) });
    say(sent ? `Kemalar joyida. ${foeName()} tayyor bo'lishini kutyapmiz.` : "Aloqa tiklanyapti, bir oz kutib qayta bosing.");
    lockPlacing();
  };
  const lockPlacing = () => {
    for (const id of ['aralash', 'xavf', 'tayyor']) $<HTMLButtonElement>(id).disabled = sent;
    if (phase === 'joylash' && room) $('navbat-gap').textContent = sent ? `${foeName()} joylayapti` : 'Kemalarni joylang';
    turnLabel.dataset.kim = 'men';
  };

  const linked = (state: LinkState) => {
    if (state === 'topilmadi') {
      const quiet = resuming;
      menu();
      if (!quiet) lobby.problem("Bu jang serverda topilmadi, u tugagan bo'lishi mumkin.");
      openInvite();
      return;
    }
    drawRival();
    $('aloqa').textContent = state === 'uzildi' ? "Aloqa uzildi, qayta ulanyapmiz…" : $('aloqa').textContent;
    if (state === 'uzildi') $('aloqa').hidden = false;
  };
  /** Raqib bilan aloqa va «yana o'ynash» holati */
  const drawRival = () => {
    const rival = room?.raqib, line = $('natija-raqib'), again = $<HTMLButtonElement>('yana');
    if (rival) lastFoe = rival.ism;
    const away = !!rival && !rival.ulangan && (phase === 'jang' || phase === 'joylash');
    $('aloqa').hidden = !away;
    $('aloqa').textContent = away ? `${rival.ism} bilan aloqa uzildi, qaytishini kutyapmiz` : '';
    line.hidden = !room;
    again.disabled = !!room && (!rival || room.yana);
    again.textContent = room?.yana && rival ? 'Javob kutilyapti…' : "Yana o'ynash";
    if (room) line.textContent = !rival ? `${lastFoe} chiqib ketdi.` : rival.yana ? `${rival.ism} yana o'ynamoqchi.` : rival.ulangan ? `${rival.ism} shu yerda.` : `${rival.ism} bilan aloqa yo'q.`;
  };

  const receive = (m: ToClient) => {
    switch (m.t) {
      case 'taklif': lobby.invite(m.ism, `${MODE_TITLES[m.rejim]} · ${MAP_TITLES[m.xarita]}`); layout(); break;
      case 'izlash': lobby.searching(MODE_TITLES[choice.rejim]); layout(); break;
      case 'xato': trouble(m.sabab); break;
      case 'xona': enterRoom(m.xona, m.holat); break;
      case 'natija':
        setDeadline(m.q);
        if (result) { result(m); result = null; } else link?.send({ t: 'holat' });
        break;
      case 'tamom': case 'otildi': case 'navbat':
        setDeadline(m.t === 'tamom' ? null : m.q);
        // O'qim yo'lda ekan jang tugagan: javobi endi kelmaydi
        if (m.t === 'tamom' && result) { link?.send({ t: 'holat' }); break; }
        inbox.push(m);
        void pump();
        break;
    }
  };
  const trouble = (why: Problem) => {
    inviteCode = null;
    if (why === 'flot') { sent = false; say(TROUBLE.flot); lockPlacing(); return; }
    menu();
    lobby.problem(TROUBLE[why]);
    layout();
  };

  const enterRoom = (next: RoomState, full?: Snapshot) => {
    const old = room;
    // Sahifa ochilganda eski xona topildi. Tugagan jang yoki boshqa do'stning havolasi ochilgan bo'lsa, bo'sh xona tashlanadi
    if (resuming && (full?.tamom || (inviteCode && inviteCode !== next.kod && next.bosqich === 'kutish'))) { menu(); openInvite(); return; }
    resuming = false;
    inviteCode = null;
    room = next;
    setDeadline(next.qoldi);
    if (next.raqib) lastFoe = next.raqib.ism;
    if (next.bosqich === 'kutish') {
      if (next.raqib) lobby.guest(next.raqib.ism); else lobby.waiting(`${SITE}?jang=${next.kod}`);
      layout();
    } else if (next.bosqich === 'joylash') {
      if (phase !== 'joylash' || old?.jang !== next.jang) {
        const keep = placing?.fleet;
        dialog.close();
        leave.close();
        lobby.hide();
        call("Raqib topildi! Kemalarni joylang");
        arrange(old?.kod === next.kod ? keep : undefined);
      }
      sent = next.tayyor;
      lockPlacing();
    } else if (full && !(full.tamom && phase === 'tamom')) begin(next, full);
    drawRival();
  };

  /** Jang boshlandi yoki aloqa tiklandi: ekran server holatidan noldan chiziladi */
  const begin = (from: RoomState, full: Snapshot) => {
    const fresh = phase !== 'jang', online = new OnlineGame(from, full);
    inbox = [];
    result = null;
    lobby.hide();
    placing?.showDanger(false);
    game = online;
    ending = 'jang';
    scene.showAll(false);
    scene.setBattle(online.map, { mine: online.board(ME), foe: online.board(BOT) });
    if (fresh) show('maket');
    setPhase('jang');
    drawFleets();
    if (full.tamom) { conclude(online, full.tamom); return; }
    const mine = online.turn === ME, name = foeName();
    say(fresh && online.round === 1 && !online.shots ? (mine ? 'Birinchi siz otasiz. Sarob dengizidan katak tanlang.' : `Birinchi ${name} otadi.`) : mine ? 'Jang davom etadi, navbat sizniki.' : `Jang davom etadi, ${name} navbati.`);
    if (mine) { call('Navbat sizniki!'); sound.play('turn'); }
    settle();
    layout();
  };
  const conclude = (online: OnlineGame, { yutdim, sabab, ochildi }: NonNullable<Snapshot['tamom']>) => {
    online.finish(yutdim, ochildi);
    scene.addShips();
    ending = sabab;
    void finish(online.winner!, lastCell);
  };
  let lastCell = 0;

  /** Navbatdagi o'yinchining taxtasi oldinga chiqadi */
  const settle = () => {
    const mine = game?.turn === ME;
    busy = false;
    focus(mine ? 'foe' : 'mine');
    drawFleets();
    offer();
    scene.aim(mine ? chosen : null);
  };

  const fireOnline = async (online: OnlineGame, cell: number): Promise<void> => {
    if (!link?.send({ t: 'oq', katak: cell })) { say('Aloqa tiklanyapti, bir oz kuting.'); return; }
    const now = round;
    let agreed = true, show = () => {};
    busy = true;
    lastCell = cell;
    offer(false);
    scene.aim(null);
    const outcome = new Promise<Extract<ToClient, { t: 'natija' }>>((done) => { result = done; }).then((m) => {
      const shot: Shot = online.mineShot(m.k, m.n, m.o, m.s);
      show = () => landed(shot);
      agreed = online.agrees(m.c);
      scene.addShips();
      return shot;
    });
    sound.shot(true);
    await scene.fire('foe', cell, outcome, film.checked, () => { if (now === round) show(); });
    if (now !== round) return;
    if (!agreed) { link?.send({ t: 'holat' }); return; }
    if (online.turn !== ME) await scene.pause(0.7);
    if (now !== round) return;
    if (!inbox.length) { settle(); return; }
    busy = false;
    void pump();
  };

  /** Raqib harakatlari: har biri oldingisining animatsiyasi tugagach ko'rsatiladi */
  const pump = async (): Promise<void> => {
    if (busy || phase !== 'jang' || !(game instanceof OnlineGame)) return;
    const now = round, online = game;
    busy = true;
    offer();
    // Varaq uzoq yopiq turgan: hammasini birma-bir ko'rsatmay, hozirgi holat olinadi
    if (inbox.length > 4 && link?.send({ t: 'holat' })) { inbox = []; return; }
    while (inbox.length) {
      const m = inbox.shift()!;
      if (m.t === 'tamom') { conclude(online, m.tamom); return; }
      if (m.t === 'navbat') {
        online.setClock(m.c);
        say(online.turn === ME ? `${foeName()} vaqtida otmadi. Navbat sizniki.` : 'Vaqt tugadi, navbat raqibga o\'tdi.');
        continue;
      }
      scene.aim(null);
      if (rig.focus !== 'mine') { focus('mine'); if (rig.single) await scene.pause(config.animation.turnSwitchSec); }
      if (now !== round) return;
      const shot = online.foeShot(m.k), agreed = online.agrees(m.c);
      lastCell = m.k;
      sound.shot(false);
      await scene.fire('mine', m.k, shot, film.checked, () => { if (now === round) landed(shot); });
      if (now !== round) return;
      if (!agreed) { link?.send({ t: 'holat' }); return; }
      await scene.pause(0.3);
      if (now !== round) return;
    }
    if (online.turn === ME) { call('Navbat sizniki!'); sound.play('turn'); }
    settle();
  };

  const invited = (): string | null => { const code = (new URLSearchParams(location.search).get('jang') ?? '').toUpperCase(); return code.length === CODE_LENGTH ? code : null; };
  /** Havola bilan kirilgan: avval kim chaqirgani ko'rsatiladi */
  const openInvite = () => { const code = inviteCode; if (!code) return; lobby.connecting(); layout(); connect().look(code); };
  const lobby = createLobby({
    join: () => { if (!inviteCode) return; goFull(); readChoice(); store(); lobby.connecting("Jangga qo'shilyapmiz…"); connect().join(inviteCode); inviteCode = null; },
    bot: () => { offline(); choice.kim = 'bot'; goFull(); arrange(); },
    cancel: () => { inviteCode = null; menu(); },
  });
  let inviteCode = invited(), resuming = false;

  // ------------------------------------------------------------ boshqaruv

  const spotAt = (x: number, y: number) => rig.pick(x, y);
  const controls = listen(canvas, rig, {
    tap: () => scene.endFilm(),
    aim: (at) => {
      chosen = at;
      if (phase === 'joylash') { placing?.carry(at); scene.aim(at?.side === 'mine' && !placing?.holding ? at : null, false); }
      else if (phase === 'jang' && !busy) scene.aim(at);
    },
    fire: (at) => {
      if (phase !== 'joylash') void fire(at);
      else if (sent) return;
      else if (placing?.holding) placing.drop(); // klaviatura: Enter oladi, yana Enter qo'yadi
      else if (placing?.grab(at)) say("Kema qo'lingizda. Strelkalar suradi, R buradi, Enter qo'yadi.");
    },
    touched: (at) => {
      if (phase !== 'jang' || !game) return;
      const ok = at.side === 'foe' && game.map.level[at.cell] >= 0 && game.board(BOT).isClosed(at.cell);
      offer(ok);
      if (ok && !busy && game.turn === ME) say(`${cellName(game.map, at.cell)} nishonda. Otish uchun yana bir marta tegining.`);
      layout();
    },
    key: (key) => {
      if (phase === 'menyu') return false;
      if (phase === 'joylash') {
        if (sent) return false;
        if (key === 'r' && !placing?.holding && chosen) { placing?.grab(chosen); placing?.drop(); }
        else if (key === 'r') placing?.turn();
        else if (key === 'escape') placing?.drop(true);
        else return false;
        return true;
      }
      if (key === 'm') show(rig.view === 'xarita' ? 'maket' : 'xarita');
      else if (key !== ' ' || !scene.endFilm()) return false;
      return true;
    },
    grab: (x, y) => phase === 'joylash' && !sent && !!placing?.grab(spotAt(x, y)),
    carry: (x, y) => placing?.carry(spotAt(x, y)),
    drop: (cancelled) => placing?.drop(cancelled),
  });

  fireButton.addEventListener('click', () => { if (chosen) void fire(chosen); });
  mini.addEventListener('click', () => focus(rig.focus === 'foe' ? 'mine' : 'foe'));
  $('aralash').addEventListener('click', () => placing?.shuffle());
  danger.addEventListener('click', () => {
    const on = danger.getAttribute('aria-pressed') !== 'true';
    danger.setAttribute('aria-pressed', String(on));
    placing?.showDanger(on);
    say(on ? "Qizil joyni ko'p qo'shni katak ko'radi, u yerdagi kema tezroq topiladi." : 'Xavf xaritasi yopildi.');
  });
  $('tayyor').addEventListener('click', battle);
  const again = () => {
    if (room) { link?.send({ t: 'yana' }); return; }
    const { fleet } = placing!; dialog.close(); seed = (Math.random() * 1e9) | 0; arrange(fleet);
  };
  $('yana').addEventListener('click', again);
  $('yakun').addEventListener('click', () => { if (!dialog.open && $('natija-nomi').textContent) dialog.showModal(); });
  $('natija-menyu').addEventListener('click', () => { dialog.close(); menu(); });
  $('menyuga').addEventListener('click', () => { closeDialogs(); if (phase !== 'jang') { menu(); return; } $('chiqish-gap').textContent = room ? "Hozir chiqsangiz, jangda yutqazgan hisoblanasiz." : "Bosh menyuga chiqilsa, bu jang yo'qoladi."; leave.showModal(); }); // confirm() to'liq ekrandan chiqarib yuboradi
  $('chiqish-ha').addEventListener('click', () => { leave.close(); menu(); });
  setupScreen($<HTMLButtonElement>('ekran'), $('ekran-izoh'), $<HTMLSelectElement>('holat'));
  setupDialogs();
  setupSound(sound);
  const store = () => { try { localStorage.setItem(SAVED, JSON.stringify(choice)); } catch { /* yopiq rejimda xotira bo'lmasligi mumkin */ } };
  form.addEventListener('change', readChoice);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    goFull();
    readChoice();
    store();
    if (choice.kim === 'bot') { arrange(); return; }
    lobby.connecting();
    layout();
    if (choice.kim === 'dost') connect().create(choice.rejim, choice.xarita); else connect().search(choice.rejim);
  });

  try {
    const old = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Choice | null;
    if (old && ['mavj', 'tezkor'].includes(old.rejim) && old.raqib in BOT_NAMES) choice = { ...choice, ...old };
  } catch { /* buzilgan yozuv: boshlang'ich tanlov qoladi */ }
  (form.elements.namedItem('rejim') as RadioNodeList).value = choice.rejim;
  (form.elements.namedItem('raqib') as RadioNodeList).value = choice.raqib;
  (form.elements.namedItem('kim') as RadioNodeList).value = choice.kim;
  $<HTMLInputElement>('ism').value = choice.ism;
  fillMaps();
  menu();
  fitForm();
  addEventListener('resize', layout);
  await stage.start();
  layout();
  const kept = await unfinished();
  if (kept && phase === 'menyu' && !link) { resuming = true; lobby.connecting('Jangingizga qaytyapmiz…'); layout(); connect(kept); } else if (!link) openInvite();
  if (import.meta.env.DEV || params.has('tekshiruv')) Object.assign(window, { mavj: { scene, renderer, show, fire, still: stage.still, sound, phase: () => phase, busy: () => busy, match: () => game, placing: () => placing } });
}

start().catch(failed);
