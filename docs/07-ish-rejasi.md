# 7. Ish rejasi

Har bosqich oxirida ko'rib, sinab bo'ladigan narsa chiqadi, davom etish yoki o'zgartirish shunga qarab hal qilinadi. Tartib ataylab shunday: avval eng katta noaniqliklar (telefon ko'taradimi, o'yin qiziqmi), keyin ko'p mehnat ketadigan ishlar (modellar, kampaniya, onlayn).

## Bosqichlar

### 1. Texnik sinov

- **Qilinadi:** bitta sahifa. Ikkala taxta sozlama faylidagi relyefdan quriladi, katak bosilsa suv yoyiladi, uchta ko'rinish orasida o'tsa bo'ladi. Konsept kemalardan 20 tasi turadi.
- **Tayyor, agar:** kompyuterda 60, arzon Android telefonda 40 FPS dan tushmasa; WebGL 2 da ham xuddi shunday ko'rinsa; Xarita → Maket o'tishi silliq bo'lsa.
- **Qaror:** shart bajarilmasa, chizish `WebGLRenderer` ga o'tkaziladi.

**Natija (2027-yil 1-yanvar).** Sahifa qurilgan, to'rt shartdan uchtasi bajarilgan. `WebGPURenderer` hozircha qoladi, yakuniy qaror telefon sinovidan keyin.

| Shart | Holati | O'lchov |
|---|---|---|
| Kompyuterda 60 FPS | Bajarildi | 3440×1440, yuqori sifat, GTX 1660 Ti: sinovning olti qismida ham 180 FPS, bu monitor chegarasi. Eng sekin 1% kadrda 149 |
| WebGL 2 da xuddi shunday | Bajarildi | Bir xil holatdagi kadrlarda piksellarning ko'pi bilan 0,34% i sezilarli farq qiladi. Tezligi ham 180 FPS, eng sekin 1% da 162 |
| Xarita → Maket silliq | Bajarildi | O'tish paytida 180 FPS, eng sekin 1% da 175 |
| Arzon Android telefonda 40 FPS | **Sinalmagan** | Haqiqiy telefon kerak |

#### Telefonda sinash

**Oson yo'li:** telefonda https://game.izlanish.uz ni oching va 3-qadamdan davom eting (Sozlama → «Tezlik sinovi»). Sayt ochilmasa, kompyuter orqali kiring: telefon va kompyuter bitta Wi-Fi da bo'lsin.

1. Kompyuterda [oyinni-ochish.cmd](../oyinni-ochish.cmd) ni ikki marta bosing (yoki `npm run telefon`). Windows xavfsizlik devori so'rasa, ruxsat bering.
2. Ekranda chiqqan «Network» manzilini telefondagi Chrome'da oching. Manzil bir nechta bo'lsa, `192.168` bilan boshlanganini oling. O'yinning o'zi ochiladi: Sozlama → «Tezlik sinovi».
3. Sinov sahifasida yana Sozlama → «Tezlik sinovi» ni bosing. Sinov bir daqiqaga yetmaydi, tugaguncha ekranga tegmang.
4. Chiqqan natijani «Nusxa olish» bilan saqlang. Birorta qismda 40 FPS dan past bo'lmasa, 1-bosqich yopiladi.

### 2. Qoidalar yadrosi

- **Qilinadi:** qoidalar va botlar TypeScript'da, `tools/balans` ham shu yadroga o'tadi.
- **Tayyor, agar:** 1000 ta jang hozirgi yadro bilan bir xil tugasa; balans jadvallari o'zgarmasa; o'yinchi ko'rinishida raqib siri yo'qligi testda isbotlansa.

**Natija (2027-yil 1-yanvar): bajarildi.** 1000 ta jang ikkala yadroda aynan bir xil tugadi. Balans jadvallarining hammasi harfma-harf o'zgarmadi. Faqat yashirin narsasi farq qiladigan holatlar raqibga bir xil ko'rinishi testda tekshiriladi.

### 3. Birinchi o'ynaladigan versiya

- **Qilinadi:** joylashtirish ekrani, botga qarshi Mavj va Tezkor janglari (hali qobiliyatsiz), natija ekrani. Modellar sodda, telefon va kompyuterda ishlaydi.
- **Tayyor, agar:** 5 ta yangi o'yinchidan 4 tasi birinchi jangdan keyin buy raqami nimani bildirishini o'z so'zi bilan aytib bersa; kamida 3 tasi so'ramasdan ikkinchi jangni boshlasa.
- **Holati (2027-yil 1-yanvar):** qurilgan, boshidan oxirigacha o'ynaladi. Yangi o'yinchilar bilan sinov hali o'tkazilmagan.
- **Qaror:** eng muhim nuqta shu. Qoida tushunarsiz yoki zerikarli chiqsa, modellar yasalmasdan oldin, shu yerda o'zgartiriladi.

### 4. Ko'rinish va ovoz

- **Qilinadi:** to'rt kema, buy, tegish belgisi, ramka, mayoq, manzara, stol; suv va sharshara; Kino; asosiy tovushlar.
- **Tayyor, agar:** har model [5-hujjatdagi ro'yxatdan](05-modellar-va-ovoz.md#model-qabul-qilinadi-agar) o'tsa; o'yin kadri konsept-kadr yonida undan yomon ko'rinmasa; [byudjet](06-texnik-reja.md#byudjet) saqlansa.
- **Holati (2027-yil 1-yanvar):** qilindi, saytda. 15 ta model yangidan yasaldi, kema nomlari bortida, ovoz va musiqa qo'shildi, menyular qayta qurildi. Eng og'ir sahna 177 ming uchburchak, kompyuterda 180 FPS. Telefondagi tezlik hali o'lchanmagan.

### 5. Qobiliyatlar va kampaniya

- **Qilinadi:** beshta qobiliyat, 25 jang, besh boss, Saqo va dialoglar, dunyo xaritasi, ustaxona.
- **Tayyor, agar:** kampaniyani boshidan oxirigacha o'tsa bo'lsa; o'yinchilarning yutish foizi [jadvaldan](04-sozlamalar.md#kampaniya) 10% dan ko'p farq qilmasa; jang o'rtasida yopilgan sahifa o'sha joydan davom etsa.

### 6. Onlayn

- **Qilinadi:** havola orqali do'stga qarshi va tasodifiy raqib bilan jang.
- **Holati (2027-yil 1-yanvar):** foydalanuvchi so'rovi bilan navbatidan oldin qilindi, saytda ishlayapti. 50 ta jang, aloqa uzilishi va sir saqlash sinovdan o'tdi. Ikki xil tarmoqdagi ikki haqiqiy qurilma sinovi qoldi. Qobiliyatlar 5-bosqichdan keyin qo'shiladi.
- **Tayyor, agar:** ikki xil tarmoqdagi ikki qurilma jangni tugatsa; aloqasi bir daqiqaga uzilgan o'yinchi jangni davom ettira olsa; tarmoq yozuvida raqib kemalari umuman uchramasa; bir vaqtda 50 ta jang xatosiz o'tsa.
- **Server:** o'zimizniki, [tafsiloti](06-texnik-reja.md#onlayn-server).

### 7. Nashr

- **Qilinadi:** uch til, telefonga o'rnatish (PWA), qulaylik sozlamalari, kichik sinov guruhi.
- **Tayyor, agar:** Chrome, Safari va Firefox'da, Android va iPhone'da sinovdan o'tsa; klaviaturaning o'zi bilan o'ynasa bo'lsa; hikoyadagi har fakt asl manbadan tekshirilsa; matnlarni qoraqalpog'istonlik o'quvchi ko'rib chiqsa; nom bo'yicha rasmiy tovar belgisi tekshiruvi o'tsa.

## Xavflar

| Xavf | Qanday bilinadi | Nima qilinadi |
|---|---|---|
| Qoida murakkab tuyuladi | 3-bosqichda o'yinchilar raqamni tushunmaydi | Relyef yordamchisi kuchaytiriladi, 1-bobga yana bitta o'quv jangi qo'shiladi |
| Telefonda sekin | 1-bosqichda 40 FPS dan past | `WebGLRenderer`, relyef to'ri siyraklashadi, soya o'chadi |
| Modellash cho'zilib ketadi | 4-bosqich ro'yxati yarmida to'xtaydi | Avval faqat kema, buy va mayoq. Boss byustlari o'rniga chizma portret |
| Odamlar botdek o'ynamaydi | 5-bosqichda yutish foizi jadvaldan uzoq | Jang boti va qobiliyatlari o'zgartiriladi, asosiy qoida emas |
| Nom band chiqadi | Tovar belgisi tekshiruvi | Zaxira nom: «Dengiz qaytadi» |

## Loyiha egasi hal qiladigan narsalar

| Qaror | Taklif | Qachongacha kerak |
|---|---|---|
| Mavzu: Orol dengizi hikoyasi | Ha | 4-bosqichgacha |
| Nom: «Mavj» | Ha, rasmiy tekshiruv bilan | 4-bosqichgacha (kema bortiga yoziladi) |
| Tartib: avval bot va kampaniya, keyin onlayn | Ha. Shunda birinchi kundan yolg'iz o'ynasa ham bo'ladi, server xarajati yo'q | 5-bosqichgacha |

1–3-bosqichlar bu qarorlarning birortasiga bog'liq emas, ularni hozir boshlasa bo'ladi.

## Birinchi versiyaga kirmaydi

- Tasodifiy raqib qidirish, reyting, turnirlar.
- Umumiy dengiz: hamma o'yinchi birgalikda bitta dengizni to'ldirishi.
- Ob-havo, xarita muharriri, bitta qurilmada ikki kishi.
- Google Play va App Store ilovalari, reklama, pulli narsalar.
