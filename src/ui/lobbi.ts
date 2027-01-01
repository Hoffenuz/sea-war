// Menyudagi onlayn oynasi: havola bilan kutish, taklif, tasodifiy raqib izlash va xatolar.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Shuncha kutgandan keyin bot taklif qilinadi */
const LONG_WAIT_SEC = 20;

export interface LobbyActions { join: () => void; bot: () => void; cancel: () => void }

export function createLobby(actions: LobbyActions) {
  const box = $('lobbi'), title = $('lobbi-nomi'), text = $('lobbi-gap'), linkBox = $('havola-quti'), link = $<HTMLInputElement>('havola'), share = $('ulashish'), copy = $('nusxa');
  const join = $('qoshilish'), bot = $('botga'), cancel = $('lobbi-ortga'), form = $('tanlash'), name = $('ism-quti');
  let timer = 0;

  const view = (heading: string, line: string, parts: { link?: string; join?: boolean; bot?: boolean; cancel?: string } = {}) => {
    clearInterval(timer);
    document.body.dataset.lobbi = 'ha';
    box.hidden = false;
    title.textContent = heading;
    text.textContent = line;
    linkBox.hidden = !parts.link;
    if (parts.link) link.value = parts.link;
    join.hidden = !parts.join;
    if (parts.join) { text.after(name); name.hidden = false; }
    bot.hidden = !parts.bot;
    cancel.textContent = parts.cancel ?? 'Bekor qilish';
  };

  share.hidden = !('share' in navigator);
  share.addEventListener('click', () => { navigator.share({ title: 'Mavj', text: 'Men bilan dengiz jangi o\'ynaysizmi?', url: link.value }).catch(() => { /* oynani yopdi */ }); });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link.value); } catch { link.select(); document.execCommand('copy'); }
    copy.textContent = 'Nusxa olindi';
    setTimeout(() => { copy.textContent = 'Nusxa olish'; }, 1800);
  });
  join.addEventListener('click', actions.join);
  bot.addEventListener('click', actions.bot);
  cancel.addEventListener('click', actions.cancel);

  return {
    hide() {
      clearInterval(timer);
      delete document.body.dataset.lobbi;
      box.hidden = true;
      form.querySelector('.xarita')!.before(name);
    },
    connecting: (line = 'Serverga ulanyapmiz…') => view('Onlayn jang', line),
    waiting: (url: string) => view("Do'stingizni kutyapmiz", "Havolani do'stingizga yuboring. U ochishi bilan jang boshlanadi. Telegram'ga o'tib qaytsangiz ham, joyingiz saqlanadi.", { link: url }),
    guest: (host: string) => view("Xonaga kirdingiz", `${host} hozir o'yinda emas. U qaytishi bilan jang boshlanadi.`, { cancel: 'Chiqish' }),
    invite: (host: string, about: string) => view(`${host} sizni jangga chaqirdi`, about, { join: true, cancel: 'Bosh menyu' }),
    searching(about: string) {
      const since = Date.now(), draw = () => {
        const sec = Math.floor((Date.now() - since) / 1000), clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        text.textContent = `${about} · ${clock}${sec >= LONG_WAIT_SEC ? ". Hozircha boshqa o'yinchi yo'q. Kutib turing yoki bot bilan o'ynang." : ''}`;
        bot.hidden = sec < LONG_WAIT_SEC;
      };
      view('Raqib izlayapmiz', '');
      draw();
      timer = window.setInterval(draw, 500);
    },
    problem: (line: string) => view('Onlayn jang', line, { cancel: 'Bosh menyu' }),
  };
}
