# 2. O'yin qoidalari

Bu hujjat qoidaning yagona aniq ta'rifi. Raqamlar [config/sozlamalar.json](../config/sozlamalar.json) da turadi, ularning nega shundayligi [04-sozlamalar.md](04-sozlamalar.md) da.

## O'yinchiga 30 soniyada

1. Ikkala tomonda **bir xil relyefli** 10×10 xarita bor. Siz o'zingiznikiga 10 ta kema joylaysiz, raqib o'zinikiga.
2. Navbatingizda raqib xaritasidagi yopiq katakka otasiz.
3. Kemaga tegsa, yana otasiz. Bir navbatda ko'pi bilan 3 o'q.
4. Bo'sh joyga tushsa, katakni suv bosadi va **buy** qoladi. Undagi raqam yonida nechta yashirin kema bo'lagi borligini bildiradi.
5. Raqam 0 bo'lsa, suv atrofga yoyiladi. **Suv pastga oqadi, yuqoriga chiqmaydi.**
6. Raqibning 20 ta bo'lagini birinchi bo'lib topgan yutadi.

## Xarita

Har bir katakning chuqurligi bor. Relyef ikkala o'yinchiga boshidan ko'rinadi, yashirin narsa faqat kemalar.

| Chuqurlik | Raqib xaritasida (quruq) | O'z xaritangizda (suv ostida) | Kema qo'yish |
|---|---|---|---|
| Chuqur (`0`) | eng past joy, yorilgan loy | to'q ko'k | mumkin |
| O'rta (`1`) | o'rta pog'ona | moviy | mumkin |
| Sayoz (`2`) | baland qum tepasi | och feruza | mumkin, lekin kema o'tirib qoladi va suza olmaydi |
| Qoya (`#`) | qoya, mayoq, to'g'on | xuddi shunday | mumkin emas; otilmaydi, suv va torpeda o'tmaydi |

## Flot

| Kema | Uzunligi | Soni | Nomlari | Beradigan qobiliyati |
|---|---|---|---|---|
| Flagman | 4 | 1 | Mavj | Yaylim |
| Kreyser | 3 | 2 | Amudaryo, Sirdaryo | Torpeda |
| Korvet | 2 | 3 | Laqqa, Cho'rtan, Zog'ora | Sonar |
| Kater | 1 | 4 | Chag'alay, Qoravoy, Qizilg'oz, Oqqush | Sarob |

Jami 10 kema, 20 bo'lak. Qobiliyat shu turdagi kemalardan kamida bittasi cho'kmagan bo'lsa ishlaydi. Demak, raqibning qaysi kemasini avval cho'ktirish ham strategiya.

## Joylashtirish

- Kema to'g'ri chiziqda, yotiq yoki tik turadi.
- **Hamma bo'laklari bir xil chuqurlikda bo'lishi shart.** Shu qoida relyefni jumboqqa aylantiradi: Flagmanga to'rt katakli tekis joy topish kerak.
- Kemalar bir-biriga tegmaydi, burchagi bilan ham.
- Onlayn jangda vaqt 90 soniya. Ulgurilmagan kemalarni o'yin o'zi joylaydi.

**Qayerga qo'ygan ma'qul?** Muhimi chuqurlik emas, kemani nechta qo'shni katak «ko'rishi». Buy o'zidan balanddagi kemani sanamaydi, shuning uchun pog'ona chetidagi va xarita burchagidagi kema kamroq ko'rinadi. O'lchov shuni tasdiqladi: Flagmanni ko'radigan qo'shnilar 4 tagacha bo'lsa, u o'rtacha 11-navbatda topiladi, 6 dan ko'p bo'lsa 4–5-navbatda. Joylashtirish ekranidagi **xavf xaritasi** aynan shu sonni rang bilan ko'rsatadi.

## Navbat tartibi

1. Bosimga +1 qo'shiladi (eng ko'pi 8).
2. Xohlasangiz, bitta **yordamchi** qobiliyat: Sonar, Sarob yoki Suzish. U navbatni olmaydi.
3. **O'q** yoki bitta **hujum** qobiliyati: Yaylim yoki Torpeda.
4. Tegsa, yana oddiy o'q otasiz. Hujum qobiliyati ham bitta o'q hisoblanadi. Uchinchi o'qdan keyin navbat baribir o'tadi.

Birinchi yuradigan tomon tasodifiy tanlanadi. Ikkinchi yuradigan o'yinga 2 bosim bilan kiradi, shu birinchi yurish ustunligini yopadi. Kampaniyada doim o'yinchi birinchi yuradi.

## O'qning uch natijasi

- **Bo'sh:** katakni suv bosadi, buy qoladi, navbat o'tadi.
- **Tegdi:** katakda qum uyumi va bayroqcha qoladi. Kemaning turi ham, yo'nalishi ham ko'rsatilmaydi.
- **Cho'kdi:** kema to'liq ko'rinadi va nomi aytiladi. Atrofidagi hamma katak ochiladi, chunki u yerda boshqa kema bo'lishi mumkin emas. Kemasini yo'qotgan tomon +1 bosim oladi.

## Suv qoidasi: aniq ta'rif

- **Suv yetadigan qo'shni** — katakning 8 qo'shnisidan chuqurligi teng yoki pastroq bo'lgani (qoya emas).
- **Buy raqami** — suv yetadigan qo'shnilardagi hali tegilmagan kema bo'laklari soni. 0 dan 6 gacha bo'ladi, soxta bo'lak qo'shilsa 7.
- **Suv manbai** — buy turgan katak yoki suv yuqori pog'onadan tushgan katak.
- **Oqim** — manba atrofidagi suv yetadigan kataklarda kema bo'lagi qolmagan bo'lsa, suv ularning hammasini ochadi. Pastroq pog'onaga tushgan suv o'sha yerda yangi manbaga aylanadi. Tekis joyda bir katakdan keyin to'xtaydi.

Suv ochgan kataklarda raqam chiqmaydi, faqat o'zingiz otgan joyda buy qoladi. Ekran raqamga to'lib ketmaydi va har o'qning joyi muhim bo'lib qoladi.

### Misol

Chapdan o'ngga uch pog'ona: A–B sayoz, C–D o'rta, E–F chuqur. D3 da kater yashiringan. (Natijalar qoidalar yadrosidan olingan: `~` suv, `.` yopiq, raqam — buy.)

```
 Relyef             B2 ga otildi        keyin E2 ga otildi
   A B C D E F        A B C D E F         A B C D E F
 1 2 2 1 1 0 0      1 ~ ~ ~ ~ . .       1 ~ ~ ~ ~ ~ ~
 2 2 2 1 1 0 0      2 ~ 0 ~ ~ . .       2 ~ 0 ~ ~ 0 ~
 3 2 2 1 1 0 0      3 ~ ~ ~ . . .       3 ~ ~ ~ . ~ ~
```

- **B2** atrofida kema yo'q, raqam 0. Suv yoyilib, C ustuniga tushadi va u yerdan D1, D2 ga ham yetadi. D3 ga bormaydi. **Suv pog'onadan tushib, yarmida to'xtadimi — yonida kema bor.**
- **E2** raqami ham 0, garchi D3 dagi kater yonginasida bo'lsa ham: D ustuni balandroq, E2 dagi buy uni ko'rmaydi.
- Agar birinchi o'q **C2** ga otilganda, buy **1** ni ko'rsatib, suv yoyilmas edi.

### Raqamlar jonli

Har voqeadan keyin hamma buylar qayta sanaydi. Raqami o'zgargan buy qo'ng'iroq chaladi.

- Yonidagi bo'lak topilsa, raqam kamayadi. 0 ga tushsa, to'sib turgan kema ketgani uchun suv oqib ketadi.
- Raqib kemasi siljisa yoki soxta bo'lak paydo bo'lsa, raqam o'zgaradi. O'yin buni aytmaydi, lekin buy sezadi.
- Raqib buylari va sonar maydonlari sizning xaritangizda ham ko'rinadi. Raqib nimani bilishini bilib, vaqtida qochasiz.

## Bosim va qobiliyatlar

Bosim (suv to'pining bosimi) har navbatda +1, o'z kemangiz cho'kkanda yana +1 beradi. Ortda qolgan tomon shu bilan qaytish imkonini oladi. Raqib bosimi ko'rsatilmaydi: 1 yoki 2 ga kamaysa, yashirin harakat bilinib qolardi.

| Qobiliyat | Kema | Narxi | Turi | Nima qiladi |
|---|---|---|---|---|
| **Yaylim** | Flagman | 6 | hujum | Istalgan uch katakka bir yo'la uchta o'q. Bo'sh tushganlari ham buy qoldiradi |
| **Torpeda** | Kreyser | 4 | hujum | Xarita chetidan bitta qator yoki ustun bo'ylab yuradi. Birinchi yashirin bo'lakka tegib to'xtaydi. Qoyadan o'tmaydi, yuqori pog'onaga chiqmaydi. Yo'lidagi kataklarni buysiz ochadi |
| **Sonar** | Korvet | 2 | yordam | 3×3 maydondagi bo'laklar sonini aytadi, chuqurlikka qaramaydi. Kataklar ochilmaydi, raqam jang oxirigacha jonli qoladi |
| **Sarob** | Kater | 2 | yordam | O'z xaritangizdagi bo'sh yopiq katakka soxta bo'lak qo'yadi. Raqib buylari va sonari uni haqiqiy deb sanaydi. Raqibning 3 navbatidan keyin yoki o'q tekkanda tarqaladi. Bir vaqtda bittadan ortiq bo'lmaydi |
| **Suzish** | istalgan butun kema | 1 | yordam | Kema o'z chizig'i bo'ylab 1 katak oldinga yoki orqaga suriladi, kater to'rt tomonning istalganiga |

Suzish shartlari: kema tegilmagan bo'lsin, sayozda turmasin, yangi joyi yopiq, bir xil chuqurlikda va boshqa kemalardan ajralgan bo'lsin. **Ochilgan suvga qaytib kirib bo'lmaydi**, shuning uchun raqib ochgan joy abadiy ochiq qoladi va uning bilgani eskirmaydi.

## G'alaba

Raqibning 20-bo'lagiga tekkan tomon shu zahoti yutadi, durang bo'lmaydi. G'olib ko'z o'ngida raqib xaritasining qolgan kataklari ham suvga to'ladi. Mag'lubning dengizi esa butunlay quriydi, lekin u ochgan har katak uchun baribir suv oladi.

Onlayn jangda har o'qqa 25 soniya beriladi. Uch navbatni ketma-ket o'tkazib yuborgan o'yinchi yutqazadi, aloqasi uzilgani ham shunga kiradi.

## Rejimlar

| Rejim | Taxta | Flot | Farqi | Uzunligi |
|---|---|---|---|---|
| **Mavj** | 10×10 | 10 kema, 20 bo'lak | To'liq qoida | ko'pincha 13–19 raund, botga qarshi 5–6 daqiqa |
| **Tezkor** | 8×8 | 6 kema (3-3-2-2-1-1), 12 bo'lak | Flagman va Yaylim yo'q | 10–12 raund, 3–4 daqiqa |
| **Klassik** | 10×10, tekis | 10 kema, 20 bo'lak | Buy, bosim va qobiliyat yo'q; tegsa cheksiz otiladi | Uzoqroq, omadga ko'proq bog'liq |

## Chegara holatlar

Dasturchi uchun. Yadro ularni aynan shunday hal qiladi ([src/core/board.ts](../src/core/board.ts), [src/core/match.ts](../src/core/match.ts)).

| Holat | Qaror |
|---|---|
| Soxta bo'lak turgan katakka otildi | Oddiy bo'sh o'q: buy qoladi, soxta bo'lak yo'qoladi, qolgan buylar qayta sanaydi. Raqibga «Bu sarob edi» deb aytiladi |
| Torpeda soxta bo'lakdan o'tdi | Katak ochiladi, soxta bo'lak yo'qoladi, buylar qayta sanaydi, torpeda davom etadi |
| Cho'kkan kema atrofida soxta bo'lak bor edi | Katak ochiladi, soxta bo'lak yo'qoladi, buylar qayta sanaydi |
| Torpeda ochiq suv yoki urilgan bo'lakdan o'tdi | To'xtamaydi |
| Torpeda ochgan katak yoki cho'kkan kema atrofi | Suv manbai emas, undan oqim boshlanmaydi |
| Kema suzib ketgach, buy 0 ga tushdi | Suv darhol oqadi, hatto bu raqib navbatida bo'lsa ham |
| Kema soxta bo'lak ustiga suzdi | Soxta bo'lak yo'qoladi |
| Yaylimning ikki o'qi bitta oqimga to'g'ri keldi | O'qlar tanlangan tartibda bajariladi. Suv allaqachon ochgan katakka tushgan o'q bekor ketadi |
| Yaylim yoki Torpeda kemaga tegdi | Navbat davom etadi, yana ko'pi bilan 2 ta oddiy o'q |
| Oxirgi bo'lak oqim bilan ochilishi | Mumkin emas: suv kema turgan katakni hech qachon ochmaydi |
