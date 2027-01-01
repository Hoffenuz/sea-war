# 6. Texnik reja

## Asosiy qarorlar

| Nima | Tanlov | Nega |
|---|---|---|
| Til | TypeScript | Bitta qoidalar yadrosi brauzerda, serverda va balans o'lchovida ishlaydi |
| 3D | Three.js: `WebGPURenderer` va TSL (shader tili) | Shader bir marta yoziladi. Qurilmada WebGPU bo'lmasa, Three.js o'zi WebGL 2 ga o'tadi ([manba](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html)) |
| Interfeys | Hozir oddiy HTML va TypeScript, kampaniyadan boshlab React va Zustand | Menyu, tugma va matnlar HTML: tarjima, klaviatura va ekran o'quvchi dasturlar bilan ishlashi oson. Bitta menyu va natija oynasi uchun React hali kerak emas, sahifa 69 KB yengil |
| Yig'ish va testlar | Vite, Vitest, Playwright | — |
| Onlayn | O'z serverimiz: Node, WebSocket | Xabar bazadan o'tmaydi, shuning uchun tez; qoida yadrosi brauzer bilan bitta |
| Ovoz | Web Audio | Kutubxona kerak emas |

`WebGPURenderer` hali yosh, asosiy texnik xavf shu. Kompyuterda u o'zini oqladi: WebGPU ham, WebGL 2 ham bir xil kadr beradi va monitor chegarasida ishlaydi ([o'lchovlar](07-ish-rejasi.md#1-texnik-sinov)). Arzon telefonda hali sinalmagan. U yerda 40 FPS chiqmasa, `WebGLRenderer` ga o'tiladi: sahna tuzilishi o'zgarmaydi, faqat suv va relyef shaderi qayta yoziladi.

## Qatlamlar

```
              config/sozlamalar.json
                        │
        src/core — qoidalar (grafika va tarmoqni bilmaydi)
        holat + amal  →  yangi holat + voqealar
                        │
     ┌───────────┬──────┴─────┬──────────────┐
 src/bots    src/online   src/scene       src/ui
 raqib       server       3D, kamera,     tugmalar,
 o'rnida     bilan aloqa  animatsiya      matnlar
```

Holatni faqat yadro o'zgartiradi. Sahna va tugmalar uni ko'rsatadi, xolos. Shu sababli bot, onlayn raqib va test bir xil yo'ldan yuradi.

## Qoidalar yadrosi

```ts
type Player = 0 | 1;
type Action =
  | { type: 'oq'; cell }
  | { type: 'yaylim'; cells }                 // ko'pi bilan uchta katak
  | { type: 'torpeda'; line }                 // chetdan boshlanadigan yo'l raqami
  | { type: 'sonar'; center }
  | { type: 'sarob'; cell; free? }            // free — boss qoidasi bo'yicha tekin
  | { type: 'suzish'; ship; to; free? }       // to: 'chap' | 'ong' | 'tepa' | 'past'
  | { type: 'kochish' };                      // faqat yakuniy boss

const match = new Match({ mode, map, sides, first, seed });
match.check(player, action)    // null — mumkin; aks holda sababi (ekranga chiqadi)
match.apply(player, action)    // bajaradi va voqealarni tartib bilan qaytaradi
match.view(player)             // shu o'yinchi bilishi mumkin bo'lgan narsaning hammasi
match.save(), Match.load(json) // oddiy JSON: server va saqlangan jang uchun
eventsFor(events, player)      // raqibning yashirin harakatlarisiz
```

To'liq ta'rif: [src/core/match.ts](../src/core/match.ts). Avval sof funksiyalar rejalashtirilgan edi, lekin balans o'lchovi minglab jang o'ynaydi va har amalda butun holatni nusxalash bekorga sekinlashtiradi. Server uchun `load → apply → save` xuddi shu ishni qiladi.

| Voqea | Ichida nima bor | Ekranda |
|---|---|---|
| `oq` | katak, natija, suv qaysi tartibda ochilgani, cho'kkan kema kataklari | uchish, suv yoyilishi, Kino |
| `torpeda`, `sonar` | yo'l; maydon va soni | qobiliyat animatsiyasi |
| `ozgarish` | yashirin harakatdan keyin o'zgargan buylar va oqim, sababi aytilmaydi | qo'ng'iroq |
| `sarob`, `suzish`, `kochish`, `sarob-tugadi` | faqat egasiga boradi | o'z taxtasida |
| `navbat`, `tamom` | kimning navbati, g'olib | panel, yakun |

- Oqimning oxirgi natijasi hisoblash tartibiga bog'liq emas. Shuning uchun halqalar tartibini kenglik bo'yicha qidiruv (BFS) beradi va animatsiya shundan quriladi.
- Tasodif faqat urug'dan olinadi. Urug' va amallar ro'yxatidan istalgan jangni qayta tiklasa bo'ladi: xatoni topish va takrorni ko'rsatish uchun.
- **Botlar aldamaydi.** Bot faqat `match.view()` natijasini oladi, unda raqib kemalari yo'q ([src/bots](../src/bots)). Balans o'lchovi ham aynan shu yo'ldan yuradi.
- Balans topilgan eski yadro [tests/namuna](../tests/namuna) da muzlatib qo'yilgan. Test har safar 1000 ta jangni ikkala yadroda o'ynab, natijani solishtiradi.

## 3D sahna

Bu bo'lim 1-bosqichda yozilgan kodni tasvirlaydi ([src/scene](../src/scene)).

**Relyef.** Har taxta — bitta to'r (80×80 bo'linma, katak chegarasida zichroq), balandligi xarita qatorlaridan olinadi, pog'ona qirralari yumshatiladi. Pog'onaning aniq shakli alohida teksturaga ham yoziladi: yaqindan qaraganda burchaklar silliq chiqadi, to'rni zichlashtirish esa kerak bo'lmaydi. Shaderda uchta son bor: `relief` (0–1) balandlikni, `paper` (0–1) qog'oz ko'rinishini, `kino` (0–1) stol o'rniga cho'l va osmonni boshqaradi. Uch ko'rinish farqi shu uch son va kamerada.

**Suv.** Har taxtaga 10×10 tekstura beriladi: katak ochiqmi, suv unga qachon yetadi va u yoritilganmi. Shader kataklar orasini o'zi tekis to'ldiradi, shuning uchun suv katakma-katak sakramay, uzluksiz oqadi. Raqib taxtasida suv relyef ustidagi yupqa qatlam: tik joyda o'z-o'zidan sharsharaga aylanadi. O'z dengizingizda esa sirt qurigan katakda tubgacha tushadi va suv devori hosil bo'ladi. Suv chetini `discard` bilan kesish yo'q, u qum ostiga kirib ketadi: telefon videokartasiga shunday yengilroq.

**Kemalar va buylar.** Kema modeli bitta, holati (tirik, qum, zang) material parametri. Buy, raqam va tegish belgilari ko'p nusxada bir buyruqda chiziladi (`InstancedMesh`).

**Yakuniy rang.** Ton moslash har materialning o'zida qilinadi. Three.js uni odatda alohida to'liq ekranli bosqichda bajaradi, telefonda bu eng qimmat ish. Qog'oz rangi ham shu yerda aralashadi, shuning uchun xarita bo'yoqlari ton moslashdan buzilmaydi. Yangi material yozilsa, `outputNode` ga `finish(…)` qo'yish shart.

**Kamera.** Bitta perspektiv kamera. O'tishda FOV va qiyalik birga o'zgaradi, kameraning joyi esa har kadrda «taxtalar ekranga sig'sin» degan shartdan hisoblanadi. Shuning uchun taxta ekranda bir xil kattalikda qoladi va har qanday ekranga moslashadi. Xarita ko'rinishida FOV 6° bo'lgani uchun kamera 100 birlikdan uzoqqa ketadi, shuning uchun `near` va `far` ham har kadrda masofaga moslanadi, aks holda sirtlar miltillaydi.

**Animatsiya.** Sahna har doim holatdan quriladi, animatsiya faqat ikki holat orasidagi o'tish. Voqealar navbat bilan ko'rsatiladi. O'tkazib yuborilsa yoki sahifa qayta ochilsa, darhol oxirgi holat chiziladi.

## Onlayn jang

Ikki yo'l bor: **do'st** (havola yuboriladi) va **onlayn** (shu paytda izlayotgan tasodifiy raqib). Ro'yxatdan o'tish yo'q, faqat ixtiyoriy ism.

**Kim nima qiladi.** Asosiy ish brauzerda: suv, buy raqami, navbat, raund va animatsiyani o'yinning o'z yadrosi hisoblaydi. Server faqat hakam: kemalar joylashuvini va har o'qni o'sha yadro bilan tekshiradi, vaqtni sanaydi, raqib kemalarini sir saqlaydi.

| Payt | Nima boradi |
|---|---|
| Otildi | otgandan serverga katak raqami; otganga natija (raqam, ochilgan suv, cho'kkan kema), raqibga faqat katak raqami |
| Jang boshi yoki qayta ulanish | to'liq holat, 0,7 KB dan oshmaydi |
| Jim payt | brauzerdan 15 soniyada bir marta qisqa signal. U bo'lmasa, Cloudflare ulanishni 125 soniyada uzadi (o'lchangan; server pingi buni to'xtatmaydi) |

O'lchangan: o'rtacha xabar 68 bayt, 8×8 jang boshidan oxirigacha ikkala o'yinchiga jami 10 KB. O'zbekistondan javob o'rtacha 0,2, ko'pi bilan 0,31 soniyada keladi. O'q shu zahoti uchadi va 0,65 soniyada yetadi, javob yo'lda kelib ulguradi: kutish ko'rinmaydi. Server bir vaqtda 50 ta jangni xatosiz olib bordi (64 MB xotira).

**Tartibi**

1. Ikkalasi ulanganda joylashtirish boshlanadi (90 s). Yubormaganning kemalarini server joylaydi.
2. Har o'qqa 25 soniya beriladi, teggach vaqt qaytadan sanaladi. Raqib o'qini ko'rish uchun 3 soniya ustiga qo'shiladi.
3. Har xabarda navbat, o'q va raund raqami bor. Brauzer hisobi mos kelmasa, to'liq holatni qayta so'raydi.
4. Aloqa uzilsa yoki sahifa yangilansa, jang o'sha joydan davom etadi. Yopib qo'yilgan oyna o'rniga yangisi ochilsa ham shunday. Bir vaqtda ochiq ikki oyna — ikki o'yinchi.
5. Ketma-ket uch navbatni o'tkazgan yoki jangdan chiqqan yutqazadi.
6. Tasodifiy raqib 20 soniyada topilmasa, bot taklif qilinadi. Bot hech qachon odam qilib ko'rsatilmaydi.
7. Jang tugagach ikkalasi «Yana o'ynash»ni bossa, shu xonada yangisi boshlanadi.

**Raqib siri.** Raqib kemalari brauzerga jang tugamaguncha umuman yuborilmaydi, demak kodni ochib ko'rish yordam bermaydi. Qobiliyatlar onlaynda hozircha o'chiq. Ular qo'shilganda yashirin harakat (Suzish, Sarob) xabar hajmi yoki vaqtidan ham bilinmasligi kerak.

**Fayllar:** [src/online/xabar.ts](../src/online/xabar.ts) — xabarlar ro'yxati (ikkala tomon uchun bitta), [server/zal.ts](../server/zal.ts) — xonalar va hakam, [server/main.ts](../server/main.ts) — ulanishlar va chegaralar, [src/online/jang.ts](../src/online/jang.ts) — jangning brauzerdagi nusxasi, [src/online/aloqa.ts](../src/online/aloqa.ts) — qayta ulanish. Xabar shakli o'zgarsa, `PROTOCOL` oshiriladi: eski sahifa «yangilang» degan javob oladi.

### Onlayn server

`brauzer → wss://game.izlanish.uz/jang → Cloudflare funksiyasi (functions/jang.js) → vps2 dagi Caddy → mavj xizmati (127.0.0.1:8787)`

- **Nega o'z serverimiz:** doimiy ulangan server xabarni bazaga yozib o'tirmaydi, shuning uchun Supabase'dan tezroq va jang mantig'i bitta joyda turadi.
- **Yangilash:** `npm run serverga`. Janglar yo'qolmaydi: holat `/var/lib/mavj/holat.json` ga yoziladi, o'yinchilar o'zi qayta ulanadi.
- **Tartib:** qoida yoki xabar o'zgarsa, avval `npm run serverga`, keyin `npm run saytga`.
- **Holati:** `npm run serverga` oxirida chiqadi yoki serverda `curl 127.0.0.1:8787/holat` (ulanganlar, janglar, xotira). Jurnal: `ssh vps2 journalctl -u mavj`.
- **Server manzili** ochiq repozitoriyda yozilmaydi: u Cloudflare'dagi `SERVER` sirida, SSH nomi `vps2` esa shu kompyuterdagi `~/.ssh/config` da.
- **Serverda nima qo'shildi:** `/opt/mavj` (o'z Node'i bilan), [mavj.service](../server/mavj.service) va Caddyfile oxiridagi [bitta blok](../server/Caddyfile.qism); eskisining nusxasi `Caddyfile.mavjdan-oldin`. Boshqa xizmatlarga tegilmagan.
- **Chegaralar:** xizmatga 200 MB xotira, jami 1500 ulanish, bir manzildan (IPv6 da bitta /64 tarmoqdan) 60 ta ulanish, 20 ta kutayotgan va jami 80 ta xona, sekundiga 6 xabar, xabar 2 KB gacha.
- **Sir:** server faqat sayt funksiyasidan kelgan ulanishni qabul qiladi. Ikkalasida bir xil `KALIT` turadi: Cloudflare'da sir sifatida, serverda `/etc/mavj.env` da. O'yinchi manziliga ham faqat shu sir bilan ishoniladi.
- **Yuk sinovi:** `PER_IP=500 npm run server`, boshqa oynada `node tools/yuk/yuk.mjs` ([fayl](../tools/yuk/yuk.mjs)).

## Saqlash

Kampaniya natijasi va tugallanmagan jang brauzerda (`localStorage`), versiya raqami bilan saqlanadi. Safari foydalanuvchi 7 kun kirmagan sayt ma'lumotini o'chiradi, telefonga o'rnatilgan ilova bundan mustasno ([WebKit](https://webkit.org/tracking-prevention/)). Shuning uchun:

- birinchi g'alabadan keyin «Telefonga o'rnatish» taklif qilinadi;
- sozlamalarda «Saqlash kodi» bor: qisqa matnni nusxalab, boshqa qurilmada davom ettirsa bo'ladi.

## Byudjet

| Nima | Chegara | Hozir (4-bosqich, o'lchangan) |
|---|---|---|
| JavaScript, siqilgan | 450 KB | Three.js va o'z kodimiz birga 301 KB. React 69 KB qo'shadi, demak yana 80 KB joy bor. Onlayn uchun kutubxona kerak emas |
| Birinchi janggacha yuklash | 3 MB | 0,9 MB: kod, shrift, modellar. Tovushlar kodda yasaladi, fayli yo'q |
| Hammasi | 8 MB | hali yo'q: 25 jang, qolgan modellar bilan hisoblanadi |
| Uchburchak | 180 000 | 177 ming: 20 kema, 50 buy, soya bilan birga, yuqori sifat. Jang boshida 99 ming |
| Chizish buyrug'i | 120 | 39, soya bilan birga |
| Kadr tezligi | kompyuterda 60, arzon telefonda 40 FPS | kompyuterda 180 (monitor chegarasi), telefonda hali o'lchanmagan |

50 buy tasodifiy son emas: eng kuchsiz bot bilan ham janglarning 95% ida ikkala taxtada jami 51 tadan ko'p buy to'planmaydi.

## Testlar

| Test | Nimani isbotlaydi |
|---|---|
| Qoida shartlari | Suv kema ustini ochmaydi, 0 raqamli buydan suv oqadi, raqam 7 dan oshmaydi, soxta bo'lak ochiq katakda qolmaydi |
| Solishtirish (`npm test`) | 1100 ta tasodifiy jang har harakatdan keyin, botlar o'ynagan 1000 ta jang (qobiliyatlar, 25 kampaniya jangi, boss qoidalari) oxirida eski yadro bilan bir xil |
| Sir saqlash | Faqat yashirin narsasi farq qiladigan ikki holat raqibga bir xil ko'rinadi; onlayn xabarlarda yashirin kema uchramaydi |
| Onlayn (`npm test`, `npm run test:sahna`) | 60 ta jangda brauzer hisobi har o'qdan keyin server bilan bir xil. Ikki brauzer: havola, tasodifiy raqib, sahifani yangilash, aloqa uzilishi, chiqib ketish, qayta o'ynash |
| Sozlama | `measure.mjs tekshir` har o'zgarishda yuradi |
| Brauzer (Playwright, `npm run test:sahna`) | Hozir: bosilgan katakka o'q tegadi, klaviatura, kamera, telefon, Kino'ni o'tkazish, xarita va sifatni almashtirish, «kam harakat», WebGPU va WebGL 2 da xatosiz. Sozlama va yo'riqnoma oynalari, ovoz chiqishi va balandligi saqlanishi. Joylashtirishdan natijagacha to'liq jang, jang o'rtasida chiqib ketish. Telefonda: to'liq ekran, taxta eni, kichik xarita, yonboshlatish |
| Rasm solishtirish | Uch ko'rinish namunadan farq qilmaydi (bir xil muhitda, WebGL 2 da) |

## Saytga chiqarish

O'yin Cloudflare Pages'da turadi: loyiha `mavj-dengiz`, manzil https://game.izlanish.uz (zaxira: https://mavj-dengiz.pages.dev). Unda `dist` papkasi va onlayn serverga ulaydigan bitta funksiya bor.

- **Yangilash:** `npm run saytga`. Bu kompyuterda Cloudflare'ga kirilgan bo'lishi kerak (`npx wrangler login`).
- **Tekshirish:** `SAYT=https://game.izlanish.uz npm run test:sahna` (Git Bash). Hamma brauzer testi internetdagi saytda yuradi.
- **Kesh:** nomida belgisi bor fayllar bir yil saqlanadi, qolganlari har safar tekshiriladi (`public/_headers`).

**Diqqat: `izlanish.uz` da TLS 1.3 ataylab o'chirilgan (2027-yil 1-yanvar), qayta yoqilmasin.** Ba'zi tarmoqlar ECH (shifrlangan ulanish) ishlatgan saytni uzadi: brauzerda «xavfsiz DNS» yoqilgan bo'lsa, sayt `ERR_CONNECTION_RESET` beradi. Cloudflare'ning bepul tarifida ECH'ni alohida o'chirib bo'lmaydi ([Cloudflare](https://developers.cloudflare.com/ssl/edge-certificates/ech/)), lekin u TLS 1.3 siz ishlamaydi. TLS 1.3 o'chirilgach, o'yin ham, `izlanish.uz` ham shu rejimda ochildi. `mavj-dengiz.pages.dev` da muammo qolgan, uni tarqatmang. Tugma joyi: Cloudflare → izlanish.uz → SSL/TLS → Edge Certificates → TLS 1.3.

## Papkalar

```
config/          sozlamalar.json                    ← bor
docs/            hujjatlar                          ← bor
tools/balans/    balans o'lchovi                    ← bor
blender/         modellar manbasi                   ← bor: modellar/ (o'yin), konsept/ (kadrlar)
src/core/        qoidalar                           ← bor
src/bots/        botlar                             ← bor
src/scene/       3D sahna, kamera, animatsiya       ← bor
src/ui/          ekranlar va tugmalar               ← bor
src/app/         sahifani yig'ish, tezlik sinovi    ← o'yin va sinov sahifasi
src/story/       dialoglar, uch tildagi matnlar
src/audio/       ovoz                               ← bor
src/online/      server bilan aloqa                 ← bor
server/          onlayn server                      ← bor
functions/       saytdan serverga yo'l              ← bor
public/assets/   tayyor modellar va tovushlar       ← modellar; tovush kodda
tests/           testlar                            ← bor
```

## Versiyalar

2027-yil 1-yanvarda npm'dagi oxirgi versiyalar: three 0.188.0, react 19.3.1, zustand 5.1.1, vite 8.4.6, typescript 7.1.2, vitest 5.1.2, @playwright/test 1.66.1, ws 8.23.4, i18next 27.2.17, vite-plugin-pwa 2.0.0, @gltf-transform/cli 4.5.1. Kompyuterda Node 24.15 va Blender 5.1.1 bor. Hozir ishlatilayotganlari `package.json` va lock faylda qotirilgan.
