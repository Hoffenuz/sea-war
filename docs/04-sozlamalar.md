# 4. Sozlamalar va balans

Hamma son bitta faylda turadi: [config/sozlamalar.json](../config/sozlamalar.json). Bu hujjat ular nega shunday ekanini tushuntiradi. Ikkalasi farq qilsa, fayl to'g'ri hisoblanadi.

**Sonni o'zgartirish tartibi**

1. `config/sozlamalar.json` ni tahrirlang.
2. `node tools/balans/measure.mjs tekshir` — bir soniyada xatoni topadi: flot xaritaga sig'maydimi, jang noto'g'ri sozlanganmi, qoida buzilyaptimi.
3. `node tools/balans/measure.mjs` — hamma jadvalni qayta o'lchaydi, 80 soniyacha. Bitta qismini ham so'rasa bo'ladi, masalan `measure.mjs kampaniya`.
4. Shu hujjatdagi jadvalni yangilang.

Quyidagi raqamlarni botlar o'ynagan minglab jang bergan. Tasodif urug'i o'zgarmas, shuning uchun qayta yurgizilsa, aynan shu natija chiqadi.

## Rejimlar

| | Mavj | Tezkor | Klassik |
|---|---|---|---|
| Taxta | 10×10 | 8×8 | 10×10, tekis |
| Kemalar uzunligi | 4, 3-3, 2-2-2, 1-1-1-1 | 3-3, 2-2, 1-1 | Mavj bilan bir xil |
| Bir navbatda o'q | ko'pi bilan 3 | ko'pi bilan 3 | tegsa, cheksiz |
| Qobiliyatlar | 5 ta | Yaylimdan boshqa 4 ta | yo'q |
| Matros tugatadi, navbat | 26,5 | 17,1 | 43,1 |
| Shturman tugatadi, navbat | 19,8 | 12,5 | 39,0 |
| Kapitan tugatadi, navbat | 18,3 | 11,1 | 37,8 |
| Kapitan Matrosni yutadi | 95% | 93% | 69% |

Oxirgi to'rt qator qobiliyatsiz o'lchangan: bot raqib flotini nechta navbatda topib tugatadi. Klassikda eng kuchli bot eng kuchsizidan atigi 12% tez tugatadi, Mavjda 31%. Yangi qoida o'ylab o'ynashni mukofotlaydi.

## Nega aynan shu suv qoidasi

To'rt xil qoida solishtirildi (navbat soni: Matros / Shturman / Kapitan):

| Qoida | Navbat | Xulosa |
|---|---|---|
| Klassik: faqat «tegdi» yoki «bo'sh» | 43,9 / 39,7 / 38,3 | Uzoq, o'ylash deyarli foyda bermaydi |
| Har ochilgan katakda raqam, suv to'xtamaydi | 15,1 / 8,1 / 5,4 | Kapitan 5 navbatda tugatadi, ekran raqamga to'ladi |
| Raqam faqat otilgan katakda, suv bir katakda to'xtaydi | 24,6 / 17,7 / 16,0 | Yaxshi, lekin relyef sezilmaydi, sharshara yo'q |
| **Tanlangani:** pog'onadan tushgan suv oqishda davom etadi | 23,4 / 16,9 / 14,4 | Relyef muhim, ekran toza |

Bularning hammasida tegsa cheksiz otiladi. Shunda bitta omadli navbat jangni hal qilib qo'yadi, shuning uchun chegara qo'yildi: 3 o'q bilan 26,0 / 20,0 / 18,0, 2 o'q bilan 29,6 / 24,0 / 21,6. Uchtasi tanlandi, ikkitasi faqat Sho'rxon jangida ishlatiladi. (Variantlar qoralama kodda o'lchangan, u loyihaga kirmagan.)

## Bosim va qobiliyatlar

Bosim har navbatda +1, o'z kemangiz cho'kkanda yana +1, eng ko'pi 8. Shu chegara Yaylimni kutib, yoniga bitta yordamchi amal qo'shishga yetadi (6 + 2), lekin Yaylim va Torpedani birga yig'ishga yetmaydi (6 + 4). Bir jangda har tomon o'rtacha uch martadan hujum va yordam qobiliyatini ishlatadi.

| Qobiliyat | Narxi | Nega shu narx |
|---|---|---|
| Yaylim | 6 | Eng kuchli hujum, jangda bir-ikki marta yetadi |
| Torpeda | 4 | 3 bo'lganda hammasidan ustun chiqqan edi: Yaylimni 58%, yordamchilarni 65% yutgan |
| Sonar | 2 | 5×5 maydon 3×3 dan foydaliroq chiqmadi, kichigi ekranda aniqroq |
| Sarob | 2 | Raqibning bir necha o'qini behuda ketkazishi mumkin |
| Suzish | 1 | Tez-tez ishlatilsin, lekin tekin bo'lmasin |

Ikki bir xil bot, farqi faqat qobiliyatlarida. Qatordagisi ustundagisini necha foiz yutadi (±5%):

| | Qobiliyatsiz | Faqat Yaylim | Faqat Torpeda | Faqat yordamchilar | **Hammasi** |
|---|---|---|---|---|---|
| Qobiliyatsiz | — | 33% | 29% | 31% | 26% |
| Faqat Yaylim | 67% | — | 47% | 50% | 42% |
| Faqat Torpeda | 71% | 53% | — | 54% | 47% |
| Faqat yordamchilar | 69% | 50% | 46% | — | 38% |
| **Hammasi** | 74% | 58% | 53% | 63% | — |

Birorta qobiliyat yolg'iz o'zi boshqasini 55% dan ko'p yutmaydi, hammasini birga ishlatgan esa har doim ustun. Demak, «bitta to'g'ri yo'l» yo'q va flotni butun saqlash foydali.

## Birinchi yurish

| Ikkinchi yurganning boshlang'ich bosimi | Birinchi yurgan yutadi (±2,5%) |
|---|---|
| 0 | 54% |
| 1 | 53% |
| **2** | **50%** |
| 3 | 48% |

2 bosim ustunlikni yopadi, shu qiymat tanlandi. Teng janglar 16 raund atrofida davom etadi (ko'pincha 13–19), g'olibda o'rtacha 4 ta butun bo'lak qoladi. Mag'lub ham 100 katakdan 82 tasini ochishga ulguradi, ya'ni dengizining ko'pi qaytganini ko'radi.

## Vaqt chegaralari

Joylashtirish 90 s, navbat 25 s, ketma-ket 3 marta o'tkazib yuborgan yutqazadi. Bular boshlang'ich qiymatlar, o'lchanmagan. Faqat onlayn jangda ishlaydi, botga qarshi vaqt cheklanmaydi.

## Botlar

| Bot | Qanday otadi | Nimani bilmaydi |
|---|---|---|
| **Matros** | Tasodifiy; tegsa, yonidagi to'rt katakni sinaydi | Buy raqamlarini o'qimaydi |
| **Shturman** | Har katakda kema bo'lish ehtimolini hisoblaydi | O'qlarining yarmida raqamlarni e'tiborsiz qoldiradi va biroz adashadi |
| **Kapitan** | Shturman hisobi, lekin adashmaydi; suv to'xtagan joyni ham o'qiydi | — |

Botlar faqat o'yinchi ko'radigan narsani biladi, yashirin kemalarga qaramaydi. Kuchi `ignoreBuoysChance` va `noise` bilan sozlanadi, bitta jang uchun `botTune` bilan yumshatsa bo'ladi. 1-4 jang shunday: yangi o'yinchi birinchi kuchli raqibga birdan urilmasin.

## Xaritalar

`░` chuqur, `▒` o'rta, `▓` sayoz, `#` qoya. Har katak ikki belgi bilan chizilgan.

```
Mo'ynoq                Delta                  Borsakelmas
░░░░░░░░░░░░░░░░░░░░   ▓▓▓▓░░░░▓▓▓▓▓▓░░░░▓▓   ░░░░░░░░░░░░░░░░░░░░
░░░░░░░░░░░░░░░░░░░░   ▓▓▓▓░░░░▓▓▓▓▓▓░░░░▓▓   ░░░░▒▒▒▒▒▒▒▒▒▒▒▒░░░░
░░░░░░▒▒▒▒▒▒▒▒░░░░░░   ▒▒▒▒░░░░▒▒▒▒▒▒░░░░▒▒   ░░▒▒▒▒▓▓▓▓▓▓▓▓▒▒▒▒░░
▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒   ▒▒▒▒░░░░░░▒▒▒▒░░░░▒▒   ░░▒▒▓▓▓▓▓▓▓▓▓▓▓▓▒▒░░
▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒   ▒▒▒▒▒▒░░░░░░░░░░▒▒▒▒   ░░▒▒▓▓▓▓####▓▓▓▓▒▒░░
▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒   ▓▓▓▓▒▒▒▒░░░░░░▒▒▒▒▓▓   ░░▒▒▓▓▓▓####▓▓▓▓▒▒░░
▒▒▒▒▓▓▓▓▓▓▓▓▓▓▒▒▒▒▒▒   ▓▓▓▓▒▒▒▒░░░░░░▒▒▓▓▓▓   ░░▒▒▓▓▓▓▓▓▓▓▓▓▓▓▒▒░░
▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   ▓▓▓▓▒▒▒▒▒▒░░░░▒▒▓▓▓▓   ░░▒▒▒▒▓▓▓▓▓▓▓▓▒▒▒▒░░
▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   ▒▒▒▒▒▒▒▒▒▒░░░░▒▒▒▒▒▒   ░░░░▒▒▒▒▒▒▒▒▒▒▒▒░░░░
####▓▓▓▓▓▓▓▓▓▓▓▓####   ##▒▒▒▒▒▒▒▒░░░░▒▒▒▒##   ░░░░░░░░░░░░░░░░░░░░
```

```
Ko'korol               Ustyurt
░░░░░░░░▒▒▒▒▒▒▓▓▓▓▓▓   ▓▓▓▓▓▓##░░░░░░░░▒▒▒▒
░░░░░░░░░░▒▒▒▒▒▒▓▓▓▓   ▓▓▓▓▓▓░░░░░░░░░░▒▒▒▒
░░░░░░░░░░░░▒▒▒▒▒▒▓▓   ▓▓▓▓▓▓░░░░░░░░▒▒▒▒▒▒
▒▒▒▒░░░░░░░░▒▒▒▒▒▒▒▒   ▓▓▓▓##░░░░░░░░▒▒▒▒▒▒
######▒▒▒▒▒▒▒▒######   ▓▓▓▓▓▓░░░░░░▒▒▒▒▒▒▒▒
▓▓▓▓▒▒▒▒▒▒▒▒▒▒▒▒░░░░   ▓▓▓▓▓▓░░░░░░▒▒▒▒▒▒▒▒
▓▓▓▓▓▓▒▒▒▒▒▒▒▒░░░░░░   ▓▓▓▓##░░░░░░▒▒▓▓▓▓▓▓
▓▓▓▓▓▓▓▓▒▒▒▒░░░░░░░░   ▓▓▓▓░░░░░░▒▒▒▒▓▓▓▓▓▓
▒▒▓▓▓▓▓▓▒▒▒▒░░░░░░░░   ▓▓▓▓░░░░░░▒▒▒▒▓▓▓▓▓▓
▒▒▒▒▒▒▒▒▒▒▒▒░░░░░░░░   ▓▓▓▓░░░░░░▒▒▒▒▓▓▓▓##
```

```
Qamishzor          Qoltiq
░░░░░░░░▒▒▒▒▒▒▒▒   ▓▓▓▓▓▓▒▒▒▒░░░░░░
░░░░░░░░▒▒▒▒▒▒▒▒   ▓▓▓▓▓▓▒▒▒▒░░░░░░
░░░░▒▒▒▒▒▒▒▒▓▓▓▓   ▓▓▓▓▒▒▒▒▒▒░░░░░░
░░▒▒▒▒##▒▒▓▓▓▓▓▓   ▒▒▒▒▒▒▒▒▒▒##░░░░
░░▒▒▒▒▒▒▓▓▓▓▓▓▓▓   ▒▒▒▒▒▒▒▒░░░░░░▒▒
▒▒▒▒▒▒▒▒▓▓▓▓▓▓▓▓   ░░░░░░░░░░▒▒▒▒▒▒
▒▒▒▒▒▒░░░░▓▓▓▓▓▓   ░░░░░░░░▒▒▒▒▓▓▓▓
▒▒▒▒░░░░░░░░▓▓▓▓   ░░░░░░▒▒▒▒▓▓▓▓▓▓
```

| Xarita | Bob | G'oyasi | Chuqur / o'rta / sayoz / qoya | Eng katta kema uchun joylar | Navbat: Shturman / Kapitan |
|---|---|---|---|---|---|
| **Mo'ynoq** | 1 | Port yonbag'ri: yuqorida chuqur, pastda qirg'oq. Pog'onani o'rganish uchun eng sodda xarita | 26 / 39 / 31 / 4 | Flagman: 69 | 20,9 / 18,8 |
| **Delta** | 2 | Ikki o'zan o'rtada qo'shiladi, orasida sayoz orolchalar. Flagmanga joy kam | 34 / 41 / 23 / 2 | Flagman: 25 | 19,9 / 18,2 |
| **Borsakelmas** | 3, 5-3 | O'rtada orol, atrofida halqa pog'onalar. Suv har tomonga tushadi | 40 / 28 / 28 / 4 | Flagman: 56 | 18,8 / 15,9 |
| **Ko'korol** | 4 | To'g'on dengizni ikkiga bo'ladi, o'rtasida 4 katakli darvoza | 36 / 40 / 18 / 6 | Flagman: 38 | 20,5 / 18,3 |
| **Ustyurt** | 5 | Chapda jarlik: sayozlik birdan chuqurga tushadi. O'ngda yumshoq yonbag'ir | 35 / 25 / 36 / 4 | Flagman: 51 | 21,0 / 18,4 |
| **Qamishzor** | tezkor | Ikki kichik chuqurlik va o'ngda keng sayozlik | 18 / 27 / 18 / 1 | Kreyser: 46 | 12,4 / 11,2 |
| **Qoltiq** | tezkor | Ikki sayozlik orasidan o'tgan egri o'zan | 26 / 24 / 13 / 1 | Kreyser: 37 | 12,7 / 11,0 |

Yangi xarita qo'shish — faylga yangi qatorlar yozish. Qabul sharti: `tekshir` o'tadi, Flagman uchun kamida 25 ta joy bor, Shturman 18–21 navbatda tugatadi (8×8 da 12–13).

## Kampaniya

O'yinchining qobiliyatlari asta ochiladi: 1-4 dan Suzish, 2-1 dan Torpeda, 3-1 dan Sonar, 3-3 dan Sarob, 4-1 dan Yaylim. Tezkor janglarda Flagman yo'q, shuning uchun Yaylim ham yo'q.

«Yutish» — o'rtacha o'yinchining bitta urinishda yutish ehtimoli (±4%), «Yordam bilan» — Saqo ikki kater joyini ko'rsatgandan keyin (±6%).

| Jang | Xarita | Bot | Raqib qobiliyatlari | Maxsus qoida | Yutish | Yordam bilan | Raund | Daqiqa |
|---|---|---|---|---|---|---|---|---|
| 1-1 Birinchi tomchi | Qamishzor (8×8) | Matros | — | har tomonda 3 kema | 88% | 98% | 9,7 | 2,8 |
| 1-2 Buy nima deydi? | Qamishzor (8×8) | Matros | — | — | 90% | 98% | 12,2 | 3,8 |
| 1-3 Pog'onadan pastga | Mo'ynoq | Matros | — | — | 86% | 96% | 20,4 | 6,4 |
| 1-4 Uyg'ongan langar | Mo'ynoq | Shturman (yumshoq) | — | — | 73% | 91% | 20,1 | 6,4 |
| **1-5 Boss Zang** | Mo'ynoq | Shturman | — | raqibda 2 Flagman, jami 8 kema | 62% | 88% | 18,8 | 6,0 |
| 2-1 Loyqa suv | Delta | Matros | Torpeda | — | 74% | 80% | 17,2 | 5,8 |
| 2-2 Qamishlar orasida | Qoltiq (8×8) | Shturman | — | — | 71% | 90% | 10,7 | 3,5 |
| 2-3 Ikki o'zan | Delta | Shturman | Suzish | — | 67% | 88% | 17,8 | 5,9 |
| 2-4 Oqimga qarshi | Delta | Shturman | Suzish, Torpeda | — | 52% | 66% | 16,5 | 5,7 |
| **2-5 Boss Quyun** | Delta | Shturman | Torpeda | har 4-raundda raqamlar yashirin | 51% | 70% | 16,4 | 5,6 |
| 3-1 Qaytmas yo'l | Borsakelmas | Shturman | Suzish | — | 78% | 91% | 16,0 | 5,5 |
| 3-2 Orol aks-sadosi | Qamishzor (8×8) | Kapitan | — | — | 57% | 89% | 10,0 | 3,4 |
| 3-3 Soxta yelkan | Borsakelmas | Shturman | Torpeda, Sarob | — | 55% | 76% | 15,1 | 5,3 |
| 3-4 Mayoq o'chgan tun | Borsakelmas | Kapitan | Sarob | — | 49% | 77% | 15,4 | 5,4 |
| **3-5 Boss Izsiz** | Borsakelmas | Shturman | Torpeda | har 3-raundda bepul Sarob | 51% | 70% | 15,1 | 5,3 |
| 4-1 To'g'on ortida | Ko'korol | Shturman | Sonar | — | 71% | 87% | 16,6 | 5,7 |
| 4-2 Tor darvoza | Ko'korol | Kapitan | Suzish, Sarob | — | 56% | 79% | 17,1 | 5,9 |
| 4-3 Tuzli shamol | Qoltiq (8×8) | Kapitan | Sarob | — | 49% | 84% | 10,2 | 3,5 |
| 4-4 Baliq qaytgan kun | Ko'korol | Shturman | Yaylim, Torpeda, Sonar | — | 47% | 68% | 15,4 | 5,4 |
| **4-5 Boss Sho'rxon** | Ko'korol | Kapitan | Sonar, Torpeda | ikkala tomonga 2 o'q chegarasi | 52% | 66% | 18,2 | 6,1 |
| 5-1 Jarlik labi | Ustyurt | Kapitan | Suzish | — | 66% | 83% | 17,0 | 5,8 |
| 5-2 Eng chuqur joy | Ustyurt | Shturman | beshalasi | — | 53% | 72% | 16,1 | 5,6 |
| 5-3 Ko'zgu | Borsakelmas | Kapitan | Sarob | — | 51% | 72% | 15,1 | 5,3 |
| 5-4 Oxirgi qum | Ustyurt | Kapitan | Sonar, Sarob, Suzish | — | 50% | 74% | 16,6 | 5,8 |
| **5-5 Boss Sarob** | Ustyurt | Kapitan | Sarob, Torpeda | har 2-raundda bepul Suzish; 10 bo'lak yo'qotgach ko'chadi | 43% | 67% | 15,7 | 5,5 |

Egri chiziq shunday mo'ljallangan: har bob oson boshlanadi, bossga qarab qiyinlashadi, yakuniy boss eng qiyini. 25 jangning hammasi birinchi urinishda yutilsa 131 daqiqa, odatdagi qayta urinishlar bilan 212 daqiqa atrofida.

## Yulduz, yordam va mukofot

| Nima | Qoida |
|---|---|
| ★ | G'alaba |
| ★★ | Kamida 4 ta bo'lak butun qolgan. G'alabalarning yarmida (jangga qarab 34–88%) chiqadi |
| ★★★ | Yana tezlik ham kerak: Mavjda 16, Tezkorda 10 raund ichida (1-1 da 8, 1-3 da 18, 4-5 da 19). G'alabalarning uchdan birida (11–47%) chiqadi |
| Saqo yordami | Ketma-ket 2 mag'lubiyatdan keyin raqibning ikkita kateri joyi ko'rsatiladi. Rad etsa bo'ladi, yulduzni kamaytirmaydi |
| O'tkazib yuborish | Ketma-ket 5 mag'lubiyatdan keyin jangni yulduzsiz o'tkazib yuborsa bo'ladi |
| Suv | G'alabaga 100, mag'lubiyatda ochilgan har katakka 1 |
| Zanglagan kemalar | 10 ta, narxi 200 dan 1200 gacha, jami 6600 suv. Har biri flotga yangi ko'rinish beradi, kuch bermaydi |

- Avval yordam sifatida +3 bosim sinaldi, u yutishni o'rtacha atigi 4% ga oshirdi. Ikki kater joyi 16% ga oshiradi, hikoyaga ham mos.
- Butunlay tasodifiy otadigan o'yinchi kampaniyada o'rtacha 33%, yordam bilan 54% yutadi. Demak, yosh bola ham oxirigacha yeta oladi.
- Kampaniya oxirigacha taxminan 3700 suv yig'iladi, bu 10 kemadan 7 tasiga yetadi. Qolgani boshqa rejimlar uchun. Suv faqat o'ynab topiladi, sotilmaydi.

## Ko'rinish va sifat

Kamera, relyef va animatsiya qiymatlari `view` va `animation` bo'limlarida, ma'nosi [03-korinishlar.md](03-korinishlar.md) da. Grafika darajalari:

| Daraja | Piksel nisbati | Soya | Zarralar | Suv | Fon xiraligi |
|---|---|---|---|---|---|
| past | 1 | yo'q | 30% | oddiy | yo'q |
| o'rta | 1,5 | 1024 | 70% | to'lqin va ko'pik | yo'q |
| yuqori | 2 | 2048 | 100% | yana aks etish | faqat Kino'da |

O'yin o'rta darajada ochiladi. Kadrlar soni 40 FPS dan tushsa, o'zi bir daraja pasayadi.

## Bu raqamlarga qanchalik ishonish mumkin

- **Botlar odam emas.** «Shturman o'rtacha o'yinchiga teng» — taxmin. Uni 3-bosqichda haqiqiy o'yinchilar tekshiradi ([07-ish-rejasi.md](07-ish-rejasi.md)).
- **Daqiqalar ham taxmin:** o'yinchi har raundda 12 soniya o'ylaydi deb olingan, animatsiya vaqti esa sozlamadan hisoblangan.
- **Qiziqarlilikni simulyatsiya o'lchamaydi.** U faqat jang cho'zilib ketmasligini, bir tomonlama emasligini va o'ylash foyda berishini ko'rsatadi.
- Haqiqiy natija jadvaldan 10% dan ko'p farq qilsa, avval jangning boti va qobiliyatlari o'zgartiriladi, asosiy qoida emas.
