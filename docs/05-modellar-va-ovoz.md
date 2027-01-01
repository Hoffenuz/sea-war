# 5. Modellar, uslub va ovoz

## Uslub: qatlamli dengiz xaritasi

Devorga osiladigan, qatlam-qatlam kesilgan yog'och dengiz xaritalarini eslang. Relyef shunday: yumaloq qirrali uch pog'ona, yonida qatlam chiziqlari. Kemalar sodda, silueti tepadan ham, yondan ham darhol taniladi. Mayda detal emas, aniq shakl va material kayfiyat beradi.

| Nima | Ranglar |
|---|---|
| Qum: chuqur, o'rta, sayoz | `#b98552` `#dba768` `#f0cf93` |
| Qaytgan suv: chuqur, o'rta, sayoz | `#1b6f95` `#2499ad` `#49c4bd` |
| O'z dengizimiz: chuqur, o'rta, sayoz | `#0e4f7c` `#1c84a3` `#45bdb8` |
| Qog'oz, siyoh | `#ead9b5` `#1d2b3f` |
| Kema: qizil, ko'k, sariq, oq | `#a33125` `#1f4f78` `#e9a92f` `#f3ece0` |
| Zang | `#9a4f2a` `#5b2c19` |
| Signal (buy, bayroqcha), chiroq | `#d2392b` `#ffd58a` |

## Nima kodda, nima Blender'da

| Kod o'zi quradi | Blender'da yasaladi |
|---|---|
| Relyef, suv, sharshara, katak chiziqlari | Kemalar, buy, tegish belgisi, ramka |
| Raqamlar, nishon, xavf xaritasi | Mayoq, qoya, qamish va boshqa manzara |
| Qum va zang ko'rinishi (material parametri) | Saqo va besh boss |
| Suv to'pi izi, tomchilar, chang | Orol havzasining dunyo xaritasi, stol buyumlari |

Relyefni qo'lda modellash shart emas: u `config/sozlamalar.json` dagi 10 qator matndan quriladi. Konsept-kadrlardagi relyef ham shunday chiqqan. Yangi xarita qo'shish — yangi 10 qator yozish.

**Uch holat, bitta model.** Kemaning tirik, qum (raqibniki) va zanglagan (cho'kkan) holatlari alohida model emas. Model bitta, material parametri uch xil. Bu modellash ishini uch baravar kamaytiradi.

## Modellar ro'yxati

Chegara — uchburchaklar soni. «Bosqich» ustuni [ish rejasiga](07-ish-rejasi.md) mos.

| Model | Soni | Chegara (har biri) | Bosqich | Izoh |
|---|---|---|---|---|
| Kema: Flagman, Kreyser, Korvet, Kater | 4 | 4000 / 3000 / 2200 / 1200 | 4 | Uzunligi 3,8 / 2,85 / 1,9 / 0,9 birlik |
| Buy | 1 | 400 | 4 | Ko'p nusxada chiziladi (instancing) |
| Tegish belgisi | 1 | 300 | 4 | Har tomondan bir xil: kema yo'nalishini bildirmaydi |
| Ramka va burchaklar | 1 | 500 | 4 | Chuqur sathdan baland emas |
| Mayoq (Borsakelmas) | 1 | 1200 | 4 | Balandligi 1,5 katakdan oshmaydi |
| Port krani (Mo'ynoq), qamish chayla (Delta), to'g'on darvozasi (Ko'korol), tosh minora (Ustyurt) | 4 | 1500 | 5 | Har xaritaning `#` katagida turadigan belgisi |
| Qoya, qamish, saksovul | 3+1+2 | 200 / 60 / 300 | 4 | Bezak |
| Stol, chiroq, kompas, o'ralgan xarita | 4 | 1500 jami | 4 | Fon |
| Saqo | 1 | 3500, 20 tagacha suyak | 5 | Harakatlari: tinch, gapirish, quvonch, xafa, uchish |
| Boss byusti: Zang, Quyun, Izsiz, Sho'rxon, Sarob | 5 | 3000 | 5 | Bitta umumiy asos, har biriga o'z materiali va bosh kiyimi. Suyaksiz, 2–3 shakl kaliti (shape key) |
| Dunyo xaritasi: havza relyefi, Mo'ynoq porti | 1 to'plam | 25 000 | 5 | O'nta zanglagan kema tayyor modellardan olinadi |

**Sahna byudjeti:** jang ekranida jami 180 000 uchburchak va 120 chizish buyrug'idan (draw call) oshmasin.

### Kemalar qanday farqlanadi

- **Flagman «Mavj»** — eski paroxod: baland sariq mo'ri, ikki machta, uch qavat ko'prik, ikki to'p. Hikoyaning markazi, eng ko'p mehnat shunga.
- **Kreyser** — past va uzun, bitta mo'ri, bitta machta, oldi va orqasida to'p.
- **Korvet** — kalta, tepasida aylanadigan sariq sonar diski.
- **Kater** — sariq korpusli qayiq, bayroqchali. Eng kichigi, lekin eng tirigi: to'lqinda boshqalardan ko'ra ko'proq chayqaladi.

Har kemaning bortida nomi yoziladi. «Laqqa cho'kdi» degan xabar «korvet cho'kdi» dan ko'ra ko'proq ta'sir qiladi.

## Blender qoidalari

- Dastur: Blender 5.1.1, faqat EEVEE (videokarta GTX 1660 Ti).
- O'lcham: 1 katak = 1 birlik. Kemaning markazi nuqta (0, 0, 0) da, suv chizig'i Z = 0 da, tumshug'i +X tomonda.
- **Hamma model — bitta material.** Rang uchlarda saqlanadi (`COLOR_0`), alfa kanali esa yaltiroqlik: 0 xira, 1 silliq. Tekstura fayli kerak emas, bir turdagi hamma kema bitta buyruqda chiziladi. Zang, qum va qog'oz ko'rinishini shader shu ranglardan o'zi chiqaradi. Konsept kemalarda avval 7 tadan material bor edi, 20 ta kema 140 ta chizish buyrug'i bo'lardi. Eksport skripti ularni bittaga keltiradi. Bortdagi nom kabi yozuvlar uchun 4-bosqichda bitta kichik tekstura qo'shiladi.
- Aylanadigan qism (sonar diski, to'p) alohida obyekt bo'ladi va nomi `_burish` bilan tugaydi.
- Nomlar: `kema_flagman`, `manzara_mayoq`, `qahramon_saqo`. Probel va kirill harfi bo'lmaydi.
- Faska (bevel) va boshqa modifikatorlar eksportda qo'llanadi, manba `.blend` faylda ochiq qoladi.
- Manbalar `blender/`, tayyor GLB fayllar `public/assets/` da.

## Eksport

Zanjir ishlayapti, sinov sahifasi modellarni shundan oladi. `blender` — `C:\Program Files\Blender Foundation\Blender 5.1\blender.exe`.

```
blender -b --factory-startup --python-exit-code 1 -P blender/konsept/eksport.py -- konsept.glb
npx @gltf-transform/cli meshopt konsept.glb public/assets/konsept.glb
```

Bitta faylda o'nta model bor: Blender'dan 356 KB chiqadi, siqilgach 78 KB qoladi.

| Konsept model | Uchburchak | | Konsept model | Uchburchak |
|---|---|---|---|---|
| Flagman | 1512 | | Tegish belgisi | 726 |
| Kreyser | 1228 | | Mayoq | 920 |
| Korvet | 976 | | Qoyalar | 120 |
| Kater | 628 | | Chiroq | 276 |
| Buy | 316 | | Chiroq shishasi | 156 |

O'rnatilgan Blender'ning glTF eksportida Meshopt yo'q, faqat Draco bor. Shuning uchun siqish `gltf-transform` da qilinadi. Saqo uchun `export_animations=True`.

### Model qabul qilinadi, agar

- [ ] uchburchak soni va fayl hajmi chegarada;
- [ ] bitta material, nomi va markazi qoidaga mos;
- [ ] uch holatda ham (tirik, qum, zang) yaxshi ko'rinadi;
- [ ] Xarita ko'rinishida tepadan ham taniladi;
- [ ] telefon ekranida, 60 px kattalikda boshqa kemadan farqlanadi.

## Ovoz

Asosiy g'oya: **ovoz ham dengiz bilan qaytadi.** Jang boshida shamol va qum shitirlashi eshitiladi. Suv ochilgan sari to'lqin, chag'alay va port tovushlari kuchayadi, shamol esa pasayadi. Nisbat to'g'ridan-to'g'ri ochilgan kataklar ulushidan olinadi.

| Guruh | Tovushlar |
|---|---|
| O'q | to'p otilishi, uchish, suvga tushish, qumga tushish |
| Natija | buy qo'ng'irog'i (raqamga teng marta), yog'och qarsillashi, kemaning yemirilishi, zang g'ijirlashi |
| Suv | yoyilish (uzunligi kataklar soniga bog'liq), sharshara |
| Qobiliyat | yaylim, torpeda yurishi, sonar «ping»i, sarob shivirlashi, dvigatel |
| Interfeys | qog'oz shitirlashi, kema joyiga o'tirishi, tugma, vaqt tugayapti |
| Musiqa | menyu, jang (2 qatlam: xotirjam va tarang), boss, g'alaba, mag'lubiyat. Dutor va qo'biz ohangi asosida |

Tovushlar o'zimizniki yoki CC0 litsenziyali bo'ladi, manbasi `docs/litsenziyalar.md` da qayd qilinadi. Hajmi jami 3 MB dan oshmaydi.
