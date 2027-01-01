# 3. Uchta ko'rinish va ekranlar

## Asosiy fikr: bitta sahna, uchta ko'rinish

O'yinda uchta alohida grafika yo'q. Bitta 3D sahna bor, faqat kamera va ikkita son o'zgaradi: relyef balandligi va «qog'ozlik» darajasi. Shuning uchun ko'rinishlar orasidagi o'tish ham sehrli chiqadi: qog'oz xarita ko'z oldingizda ko'tarilib, dengizga aylanadi.

| | **Xarita** | **Maket** | **Kino** |
|---|---|---|---|
| Vazifasi | aniq nishon, joylashtirish, kuchsiz telefon | asosiy o'yin | muhim lahzalar |
| Kamera | tepadan, 90° | 48° qiya, ikkala taxta ko'rinadi | past, 10°, voqea yonida |
| Relyef balandligi | 0 (tekis) | to'liq | to'liq |
| Qog'oz va siyoh | to'liq | yo'q | yo'q |
| Kim yoqadi | o'yinchi (M yoki tugma) | o'yinchi | o'yin o'zi, o'tkazib yuborsa bo'ladi |

Quyidagi uch kadr brauzerdagi sinov sahifasidan olingan. Uchalasida bitta jang: [ssenariydagi misol](01-ssenariy.md#bitta-jang-qanday-otadi). Xarita va Maket'da 7-raund oxiri, Kino'da undan keyingi o'q. Kadrlar 1-bosqichdagi sodda modellar bilan olingan, hozirgi ko'rinish: [jang kadri](rasmlar/oyin-jang.jpg). Mo'ljal bo'lgan konsept-kadrlar: [Xarita](rasmlar/xarita.jpg), [Maket](rasmlar/maket.jpg), [Kino](rasmlar/kino.jpg).

### 1. Xarita ko'rinishi

![Xarita ko'rinishi: ikkita qog'oz xarita yonma-yon](rasmlar/oyin-xarita.jpg)

Bobodan qolgan qog'oz xarita. Har xil chuqurlik alohida bo'yoq tusi va siyoh chizig'i bilan ajratilgan. Suv — akvarel, tegish — qizil belgi, buy — doira ichidagi raqam. Kichik ekranda va aniq hisob kerak bo'lganda eng qulay ko'rinish.

### 2. Maket ko'rinishi

![Maket ko'rinishi: chapda dengiz, o'ngda qurigan taxta](rasmlar/oyin-maket.jpg)

O'yinning yuzi. Kapitan stolida eski xarita, ustida ikkita jonli maket. Chapda **mening dengizim**: to'la suv, raqib otgan joylar quduqdek qurib qolgan. O'ngda **Sarob dengizi**: qum pog'onalari, mening o'qlarim ochgan suv zinadan sharsharadek tushmoqda. Kim oldinda ekanini suv miqdorining o'zi aytib turadi.

Rasmdagi vazifani ham o'qib ko'ring: o'ngdagi D7, E7 va G7 da uchta bayroqcha, F7 hali yopiq. Keyingi o'q qayerga?

### 3. Kino ko'rinishi

![Kino ko'rinishi: past kamera, Flagman cho'kmoqda, qum sachramoqda, oldinda sharshara](rasmlar/oyin-kino.jpg)

Kamera taxta labiga tushadi: suv to'pi uchib keladi, qum kema yemiriladi, sharshara gumburlaydi. Kino zeriktirmasligi kerak, shuning uchun u faqat quyidagi hollarda yoqiladi:

| Voqea | Davomiyligi |
|---|---|
| Korvet, Kreyser yoki Flagman cho'kdi | 2,2 s |
| Yaylim yoki Torpeda | 2 s |
| Oxirgi o'q va g'alaba | 5 s |

Oddiy o'q (0,9 s), tegish (1,2 s) va kater cho'kishi Kino'siz, Maket ichida ko'rsatiladi. Mavj rejimida bitta jangdagi hamma animatsiya jami 2 daqiqadan sal ko'proq davom etadi (o'lchov: o'rtacha 127 s, 10 jangdan 9 tasida 141 s gacha).

Sozlamada uch holat bor: to'liq, qisqa (faqat Flagman cho'kkanda va oxirgi o'qda), o'chirilgan. Ekranga tegish yoki Bo'sh joy tugmasi Kino'ni darhol o'tkazadi.

### Kamera qiymatlari

Bitta katak = 1 birlik, pog'ona balandligi = 0,42, o'z xaritangizdagi dengiz sathi = 1,0. Maket: vertikal FOV 31°, qiyalik 48° (tik telefonda 58–68°, ekran qancha baland bo'lsa, shuncha tik: taxta bo'sh joyni to'ldiradi, kataklar barmoqqa kattaroq chiqadi), burish ±25°. Kino: FOV 34°, qiyalik 10°, masofa taxminan 8 birlik, kamera doim quyosh tomonda, chapda turadi. Xarita: FOV 6°, kamera uzoqda (tasvir deyarli ortografik bo'ladi, lekin kamera almashmaydi, shuning uchun o'tish silliq). Xarita va Maket'da masofa yozib qo'yilmagan: taxtalar ekranga to'liq sig'adigan joy har kadrda hisoblanadi, shuning uchun har qanday ekranda ishlaydi. O'tish 0,7 s. Hammasi `config/sozlamalar.json` ning `view` bo'limida.

## Jang ekrani

**Kompyuter:** ikkala taxta birga ko'rinadi (yuqoridagi Maket kadridek).

```
┌────────────────────────────────────────────────────────────────┐
│ Siz  ▮▮▮▮ ▮▮▮ ▮▮▮ ▮▮ ▯▯ ▮▮ ▮▮▮▮        0:18        Sarob  7/10 │  kemalar holati, vaqt
│                                                                │
│      [ MENING DENGIZIM ]              [ SAROB DENGIZI ]        │
│                                                                │
│ Bosim ●●●●●○○○                                                 │
│ [Suzish 1] [Sonar 2] [Sarob 2] [Torpeda 4] [Yaylim 6]  [Xarita]│  yetmaganlari xira
└────────────────────────────────────────────────────────────────┘
```

**Telefon (tik):** bitta taxta butun eniga. O'z navbatingizda raqib taxtasi, raqib navbatida sizniki. Ikkinchisi tepada kichik xarita bo'lib turadi, ustiga bossangiz almashadi. «Otish» tugmasi joyidan yo'qolmaydi, nishon yo'q paytda faqat xiralashadi: taxta sakramaydi.

**To'liq ekran.** Android telefonda ekranga birinchi tegishdayoq o'yin to'liq ekranga o'tadi va o'zi yonlama buriladi. Sozlama'dagi «Telefon» ro'yxatida tik holatni tanlasa ham bo'ladi. Sozlama'dagi «To'liq ekran» buni o'chiradi, tanlov eslab qolinadi. iPhone brauzerida bunday imkon cheklangan: o'yin «Bosh ekranga qo'shish» orqali o'rnatilsa, brauzer qatorisiz ochiladi.

**Yonlama telefon (asosiy holat).** Ikkala taxta yonma-yon chiqadi, chetlar yupqalashadi. iPhone va ilova ichidagi brauzerlar (masalan, Telegram'niki) sahifaga ekranni burishga ruxsat bermaydi: menyuda telefonni yonboshlatish so'raladi, o'yin o'zi moslashadi.

```
┌──────────────────┐
│ Siz 9   0:18  7/10│
│ ┌──────┐ Bosim   │
│ │ mini │ ●●●●●○○○│
│ └──────┘         │
│ ┌──────────────┐ │
│ │ raqib taxtasi│ │
│ └──────────────┘ │
│ [1][2][3][4][5]  │  qobiliyatlar
│ [     OTISH     ]│
└──────────────────┘
```

## Boshqaruv

| Amal | Sichqoncha va klaviatura | Sensorli ekran |
|---|---|---|
| Nishonga olish | kursorni olib borish yoki strelkalar | katakka tegish yoki barmoqni surish |
| Otish | chap tugma yoki Enter | «Otish» tugmasi yoki o'sha katakka yana tegish |
| Buy nimani sanayotganini ko'rish | ustiga olib borish | bosib turish |
| Xarita ↔ Maket | M | tugma |
| Kamerani burish, yaqinlashtirish | o'ng tugma bilan surish, g'ildirak | ikki barmoq |
| Qobiliyat | 1–5 | pastdagi tugmalar |
| Kino'ni o'tkazish | Bo'sh joy | ekranga tegish |

Tab ataylab band qilinmagan: brauzerda u tugmadan tugmaga o'tadi, faqat klaviatura bilan o'ynaydiganlarga shu kerak.

Telefonda otish ikki bosqichli. 360 px enli ekranda bitta katak taxminan 33 px chiqadi, bu barmoq uchun kichik. Bir marta adashib tegish jangni hal qilib qo'ymasligi kerak.

**Relyef yordamchisi:** nishon yopiq katakda turganda suv yetishi mumkin bo'lgan qo'shnilar suv rangiga bo'yalib turadi (o'z dengizingizda qum rangiga: u yerda o'q suvni quritadi). Buy ustida turganda esa u sanaydigan kataklar sariq yonadi. «Suv yuqoriga chiqmaydi» qoidasini o'yinchi matndan emas, shu yorug'likdan o'rganadi.

## Menyu oynalari

- **Bosh menyu:** kim bilan, qaysi jang, raqib, xarita. Hamma telefonda surilmasdan sig'adi. Ostida «Qanday o'ynaladi?» va «Sozlama».
- **Sozlama:** tovush, musiqa, sifat, Kino, to'liq ekran, bosh menyuga qaytish. Jangda ham ochiladi, onlayn jangda vaqt to'xtamaydi.
- **Qanday o'ynaladi?** To'rtta rasmli karta: otish, buy raqami, suvning oqishi, joylash qoidasi. Ostidagi boshqaruv izohi telefon va kompyuterda har xil.
- **Natija:** g'alaba yoki mag'lubiyat, raund, otilgan o'qlar, aniqlik.

Sozlama va yo'riqnoma Esc, ✕ yoki tashqarisini bosish bilan yopiladi.

## Joylashtirish ekrani

O'yinning yarmi shu yerda, shuning uchun unga alohida e'tibor.

1. Ekran **Xarita** ko'rinishida ochiladi. Kemalar allaqachon tasodifiy joylangan: shoshgan odam darhol «Tayyor»ni bosadi, qolganlar o'zgartiradi.
2. Kemani sudraysiz, u mos joyga o'zi yopishadi. Aylantirish: ustiga bosish yoki R. Klaviaturada Enter oladi va qo'yadi, strelkalar suradi, Esc qaytaradi.
3. Joy to'g'ri kelmasa, kema qizaradi va sababi yoziladi: «Pog'ona ustida turibdi», «Kemalar tegib qoldi», «Qoya».
4. **Xavf xaritasi** tugmasi har katakni nechta qo'shni ko'rishiga qarab bo'yaydi: qancha ko'p bo'lsa, shuncha qizil. Bitta rangning quyuq-ochi rang ajratolmaydigan odamga ham tushunarli.
5. **Qayta joylash** yangi tasodifiy joylashuv beradi. «Yana o'ynash» oldingi joylashuvni saqlab qoladi. Har xarita uchun 3 tagacha joylashuvni eslab qolish keyin qo'shiladi.
6. **Tayyor** bosilganda qog'oz ko'tariladi, suv to'ladi, kemalar jonlanadi. Bu o'yinning eng chiroyli lahzasi, har jang shundan boshlanadi.

## Ekranlar ketma-ketligi

```
Yuklanish → Dunyo xaritasi ─┬─ Kampaniya jangi ─→ Joylashtirish → Jang → Natija ─┐
                            ├─ Tezkor / Klassik ─→ Joylashtirish → Jang → Natija ─┤
                            ├─ Do'st bilan (havola) → Kutish → Joylashtirish → …  ┤
                            └─ Ustaxona (kemalar ko'rinishi) · Sozlamalar          │
                 ▲                                                                │
                 └────────────── dengiz sathi ko'tariladi ────────────────────────┘
```

**Dunyo xaritasi** — bosh menyu. Orol havzasining 3D relyefi, boshida qumlik, har g'alabada suv ko'tariladi. O'yinchi menyuga kirganda nimaga erishganini ko'radi.

**Natija ekrani:** yulduzlar, qaytarilgan suv, raqib kemalarining to'liq joylashuvi va «Qayta jang» tugmasi.

## Ekrandagi belgilar

| Belgi | Ma'nosi | Rangsiz qanday ajraladi |
|---|---|---|
| Qum pog'onasi | yopiq katak | qattiq soya, tekis yuza |
| Suv | ochilgan bo'sh katak | harakat, yaltirash |
| Buy va raqam | otilgan bo'sh katak | raqamning o'zi |
| Qum uyumi va bayroqcha | tegilgan, hali cho'kmagan | shakli |
| Zanglagan butun kema | cho'kkan | to'liq siluet |
| Halqa ichidagi raqam | Sonar maydoni | 3×3 chegara chizig'i |
| Jiringlayotgan buy | raqami hozir o'zgardi | tebranish va tovush |
| Oq pat | Saqo ko'rib kelgan kater joyi | shakli |

## Maket o'qiladigan bo'lishi uchun

Bu qoidalar konsept-kadrlarni yasash paytida topilgan kamchiliklardan chiqdi.

1. **Ramka chuqur sathdan baland bo'lmaydi.** Birinchi qoralamada baland ramka 10-qatorni to'sib qo'ygan edi.
2. **Baland buyum katakni yashirmaydi.** Kadrda mayoq F4 dagi buyni qisman to'sib turibdi. O'yinda ortida buy yoki nishon bo'lgan buyum shaffoflashadi.
3. **Raqam doim kameraga qaraydi** va ekranda 18 px dan kichraymaydi. Siyoh rangli raqamning belgi fonidagi kontrasti 13:1.
4. **Tegish belgisi ma'lumot bermaydi.** Kema turi yoki yo'nalishi shaklidan bilinib qolsa, bu qoidabuzarlik.
5. **Pog'ona rangsiz ham bilinadi:** soya, ko'pik va qatlam chiziqlari bilan.

## Qulaylik

- «Kam harakat» rejimi: kamera uchmaydi, suv bir zumda ochiladi. Qurilma sozlamasidan avtomatik olinadi.
- Raqamlarni kattalashtirish, tebranishni va tovushni alohida o'chirish.
- Buy raqami tovush bilan ham beriladi: qo'ng'iroq raqamga teng marta chaladi.
- Butun jangni klaviatura bilan o'ynash mumkin.
- Matnlar uch tilda: o'zbek, rus, ingliz.
