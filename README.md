# MAVJ: Dengiz qaytadi

Qurigan Orol tubidan topilgan eski xaritaga kema qo'yasiz va xarita jonlanadi. Bu dengiz jangi, lekin uch o'lchamli relyefda: har bir o'q suv keltiradi, suv pastga oqadi, buydagi raqam esa yonida nechta yashirin kema bo'lagi borligini aytadi. O'yin brauzerda ishlaydi.

![Maket ko'rinishi: chapda o'yinchi dengizi, o'ngda raqibning qurigan taxtasi](docs/rasmlar/oyin-jang.jpg)

*O'yinning o'zidan olingan kadr. Hamma model va tovush o'zimizniki.*

**Holati (2027-yil 1-yanvar):** o'yinni botga qarshi boshidan oxirigacha o'ynasa bo'ladi: Mavj va Tezkor janglari, uch xil raqib, yetti xarita. Havola orqali do'st bilan yoki tasodifiy raqib bilan onlayn o'ynasa ham bo'ladi. Yakuniy modellar, ovoz va musiqa qo'shilgan. Qobiliyatlar va boss qoidalari yadroda tayyor, lekin tugmalari hali yo'q. Arzon Android telefonda tezlik va yangi o'yinchilar bilan sinov qoldi ([ish rejasi](docs/07-ish-rejasi.md)).

## Ishga tushirish

**Internetda:** https://game.izlanish.uz. Yangilash tartibi: [saytga chiqarish](docs/06-texnik-reja.md#saytga-chiqarish).

**[oyinni-ochish.cmd](oyinni-ochish.cmd) ni ikki marta bosing**: o'yin yig'iladi va brauzerda ochiladi. O'ynab bo'lguncha qora oynani yopmang. Node 24 va zamonaviy brauzer kerak.

Dasturchi uchun buyruqlar (birinchi marta `npm install`):

| Buyruq | Nima qiladi |
|---|---|
| `npm run dev` | Sahifani ishga tushiradi: http://localhost:5173. Kod o'zgarsa, sahifa o'zi yangilanadi |
| `npm run telefon` | Tayyor nusxani yig'adi va Wi-Fi dagi telefonga ham ochadi ([sinash tartibi](docs/07-ish-rejasi.md#telefonda-sinash)) |
| `npm run saytga` | O'yinni yig'ib, [saytga chiqaradi](docs/06-texnik-reja.md#saytga-chiqarish) |
| `npm run serverga` | Onlayn serverni yangilaydi ([tartibi](docs/06-texnik-reja.md#onlayn-server)) |
| `npm run server` | Onlayn serverni shu kompyuterda ochadi |
| `npm test` | Qoidalarni tekshiradi |
| `npm run test:sahna` | O'yinni Chrome'da o'zi ochib, o'ynab ko'radi |
| `npm run modellar` | 3D modellarni Blender'da qaytadan yig'adi ([tartibi](docs/05-modellar-va-ovoz.md#eksport)) |
| `npm run balans` | Balans jadvallarini qayta hisoblaydi |

Tugmalar va sichqoncha: [boshqaruv jadvali](docs/03-korinishlar.md#boshqaruv).

## Hujjatlar

| Hujjat | Qaysi savolga javob beradi |
|---|---|
| [1. Ssenariy](docs/01-ssenariy.md) | O'yin nima haqida, har bir jangda nima bo'ladi? |
| [2. Qoidalar](docs/02-qoidalar.md) | Qanday o'ynaladi? |
| [3. Uchta ko'rinish va ekranlar](docs/03-korinishlar.md) | 3D qanday ishlaydi, ekranda nima turadi? |
| [4. Sozlamalar va balans](docs/04-sozlamalar.md) | Raqamlar nega aynan shunday? |
| [5. Modellar, uslub va ovoz](docs/05-modellar-va-ovoz.md) | Blender'da nima yasaladi? |
| [6. Texnik reja](docs/06-texnik-reja.md) | Nima bilan va qanday quriladi? |
| [7. Ish rejasi](docs/07-ish-rejasi.md) | Qaysi tartibda, qachon tayyor hisoblanadi? |

## Papkada yana nima bor

- **[src/](src/)** — o'yin kodi: qoidalar (`core`), botlar (`bots`), 3D sahna (`scene`), boshqaruv (`ui`), ovoz (`audio`), sahifa (`app`), onlayn aloqa (`online`). Onlayn server [server/](server/) da. Testlari [tests/](tests/) da.
- **[config/sozlamalar.json](config/sozlamalar.json)** — o'yinning hamma soni: rejimlar, xaritalar, qobiliyatlar, 25 jang.
- **[tools/balans/](tools/balans/)** — balans o'lchovi: o'yinning o'z yadrosi va botlari bilan minglab jang o'tkazadi. Node 24 yetadi, hech narsa o'rnatilmaydi: `node tools/balans/measure.mjs`.
- **[blender/modellar/](blender/modellar/)** — o'yindagi hamma modelning manbasi (Blender 5.1). [blender/konsept/](blender/konsept/) — dastlabki konsept-kadrlar.
- **[docs/litsenziyalar.md](docs/litsenziyalar.md)** — o'yinga kirgan begona kod va shriftlar.
