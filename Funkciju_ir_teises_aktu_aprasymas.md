# Papildymas – 2026-12-24: registras, ataskaitos ir išlaukos

**Statusas: statinė kodo peržiūra, ne teisinė patikra.** Naujausių teisės aktų redakcijos, punktai ir įsigaliojimo datos šiame etape nepatikrinti. Ankstesnės nuorodos ir užduotys išsaugotos žemiau.

- Metinė antimikrobinių vaistų ataskaita: patikrinti VMVT B1-457 aktualią redakciją, 6 priedą, oficialią XLSX formą ir jos pildymo instrukciją. Nustatyti privalomą preparatų apimtį, kiekio vienetus, įsigijimo, faktinio naudojimo ir perdavimo atskyrimą. Dabartinis js/annual-report.js tik paruošiamoji suvestinė, ne patvirtinta oficiali ataskaita.
- Registro šaltiniai: oficialus VMVT registras ir ES veterinarinių vaistų duomenų bazė https://medicines.health.europa.eu/veterinary/lt . Patikrinti duomenų aktualumą, preparato tapatybę, registracijos būseną, oficialią charakteristikų santrauką, rūšį, vartojimo būdą, produkciją ir išlauką. Nepainioti registracijos statuso, ATCvet ir receptinio statuso. PDF naudotojo patvirtinimas nėra automatinė dokumento autentiškumo patikra.
- Išlaukos: saugos sprendimas – planuojama paskutinė dozė nėra faktinė. Nežinoma reikšmė nėra nulis; draudimas nėra nulis. Patikrinti Reglamento (ES) 2019/6 aktualias nuostatas, įskaitant išlauką naudojant ne pagal registracijos sąlygas, ir nacionalinius reikalavimus. Neįrašyti konkrečių teisinių terminų nepatikrinus oficialios redakcijos.
- Bandymų scenarijai: neteisingai klasifikuotas antibiotikas; vienodo pavadinimo skirtingo stiprumo vaistai; pasikeitusi registracija; trūkstama išlauka; 0 val. išlauka; draudimas pienui; užsitęsęs kursas; keli vaistai skirtingomis paskutinėmis dozėmis; kursas per metų ribą; perduotas ir faktiškai sunaudotas kiekis. Visi šie bandymai dar neatlikti.
- Duomenų apsauga: raktų neįtraukti į dokumentus, viešą kodą ar klientų eksportus; patikrinti prieigos izoliaciją ir atsarginių kopijų atkūrimą. Teisinį saugojimo terminą tikrinti atskirai nuo techninio kopijų rotacijos grafiko.

---

# Veterinarijos programos funkcijos ir teisės aktai

2026-12-21 · Papildyta versija · Skirta veterinarijos gydytojui ir programuotojui

## 1. Gydymo patvirtinimas ir vaistų nurašymas

**Tikslas.** Gydytojas vieną kartą įveda gydymą ir prieš patvirtindamas mato, kiek vaisto bus nurašyta ir iš kurio sandėlio.

**Būsena.** Pagal „kontekstas.md“ 5 skyrių programa jau rodo peržiūrą ir po patvirtinimo mažina likutį. Toliau aprašytas vieno mygtuko veikimas yra sutartas pakeitimas. Įprastam gydymui jis pakeičia ankstesnę varnelės ir mygtuko taisyklę. Programos kodas netikrintas.

### Ką mato gydytojas

1. Įvedus dozę, dažnį ir trukmę, programa apskaičiuoja kurso kiekį. Jei dozė kinta arba trūksta duomenų, programa paprašo patikslinti kiekį.
2. Peržiūroje prie kiekvieno vaisto matyti sandėlis, partija ir siūlomas nurašyti kiekis. Pavyzdžiui, „20 ml kartą per dieną × 5 dienos = 100 ml. Iš mano sandėlio bus nurašyta 100 ml.“
3. Mygtuku „Patvirtinti gydymą ir nurašyti“ gydytojas patvirtina, kad rodomą kiekį jau panaudojo arba perdavė laikytojui. Įprastu atveju nereikia varnelės ar pakartotinai įvesti kiekio. Vien kurso apskaičiavimas likučio nekeičia.

### Papildomos parinktys prieš patvirtinimą

Skiltis paprastai suskleista. Žemiau pateikti siūlomi pasirinkimai, kuriuos dar reikia suderinti.

| Situacija | Veiksmas | Pokytis veterinaro sandėlyje |
|---|---|---|
| Suleista 20 ml, likę 80 ml perduoti laikytojui | Patvirtinti visą kiekį | −100 ml vieną kartą |
| Suleista 20 ml, likę 80 ml tebėra pas gydytoją | „Keisti nurašomą kiekį“ → 20 ml | −20 ml, paskirtas kursas lieka 100 ml |
| Tik išrašytas receptas vaistinei | „Tik receptas“ → „Išsaugoti be nurašymo“ | 0 ml |
| Naudojami ūkio vaistai | Pasirinkti to paties ūkio sandėlį | 0 ml, mažėja tik ūkio likutis |

Jei vaistas jau pažymėtas kaip įsigyjamas vaistinėje pagal receptą, nurašymo iš veterinaro sandėlio nesiūlyti. Narkotiniams vaistams palikti atskirą patvirtinimo eilę. Gydymo patvirtinimas negali jų nurašyti anksčiau laiko.

### Teisės aktas ir jo taikymo ribos

[VMVT direktoriaus įsakymas Nr. B1-457, suvestinė redakcija nuo 2024-11-14](https://e-tar.lt/rs/actualedition/TAR.6BBBF9F95FF8/HHWOnzCMGj/format/ISO_PDF) · [Redakcijų sąrašas](https://www.e-tar.lt/portal/lt/legalActEditions/TAR.6BBBF9F95FF8)

| Nuostata | Ką ji nustato |
|---|---|
| Reikalavimų 43.9 punktas | Gydytojas gali palikti laikytojui tęsti gydymą tik tiek vaisto, kiek reikia kursui, jei pats tą vaistą naudojo teikdamas paslaugą. Vaisto su nuoroda „tik veterinarijos gydytojui“ perduoti negalima. Būtina pateikti naudojimo informaciją ir pakuotės lapelį arba jo kopiją. |
| 4 priedo 16 punktas | Ambulatorinio žurnalo 11 skiltyje registruojamas paskirtas gydymas, įskaitant vaistus, dozes, dažnį ir kursą. Kai gydoma laikytojo pagal receptą įsigytais vaistais, prieš pavadinimą rašoma „Rp.:“. |
| 4 priedo 25 ir 26 punktai | Vaistų žurnalo 6 skiltyje pagal ambulatorinį žurnalą per 3 dienas po mėnesio pabaigos įrašomas per mėnesį sunaudotas kiekis. 7 skiltyje rodomas mėnesio pabaigos likutis. |

**Programos sprendimas.** Vienas mygtukas ir automatinis kurso skaičiavimas pasirinkti darbo patogumui. Gydytojo sandėlio likutis sumažėja tiek, kiek vaisto iš jo faktiškai išduota gydymui arba panaudota. Bendras kiekis savaime neparodo, kiek dozių jau suleista gyvūnui.

**Atviras apskaitos klausimas.** Minėti punktai tiesiogiai nenustato, ar perduotą, dar nesunaudotą kiekį įrašyti į 6 skiltį perdavimo mėnesį. Prieš automatizuojant šį atvejį gauti VMVT išaiškinimą. Konkretus pavyzdys – gruodžio 31 d. gydytojas suleido 20 ml ir paliko 80 ml sausio 1–4 d. Kiek įrašyti gruodžio mėnesio 6 skiltyje ir kaip suderinti 7 skilties likutį?

### Patikra po programavimo

- Atšaukus peržiūrą likutis nekinta.
- Jei iš 150 ml patvirtinta 100 ml, lieka 50 ml. Pakartotinis paspaudimas ar vėlesnis dozės registravimas to paties kiekio dar kartą nenurašo.
- Vaistui „tik veterinarijos gydytojui“ nesiūloma perduoti likusio kurso. Jei suleista tik pirma dozė, patvirtinamas tik jos kiekis.
- Nurašymas keičia tik pasirinkto sandėlio ir partijos likutį.

## 2. Narkotinių vaistų nurašymas

**Sutarta programos veikimo tvarka.** Du patvirtinimai yra programos sprendimas. Programos kodas netikrintas.

1. Gydytojas vieną kartą patvirtina balsu arba tekstu įvestą gydymą. Įprasti vaistai nurašomi pagal 1 skyrių. Narkotinio vaisto eilutė perkeliama į laukiančių nurašymų sąrašą. Likutis nesikeičia, laukiantis kiekis rodomas atskirai.
2. Narkotinių vaistų žurnale gydytojas peržiūri vaistą, partiją ir kiekį. Tik atskirai patvirtinus nurašymą, konkrečios partijos likutis sumažėja vieną kartą. Eilutė pašalinama iš laukiančių sąrašo.
3. Jei gydytojas sprendimą atideda, eilutė lieka laukti. Jei nurašymą atmeta, gydymo įraše taisoma tik atmesto vaisto eilutė. Patikrinus faktinį sunaudojimą ir pataisius eilutę, tik ji vėl pateikiama žurnale patvirtinti. Kiti nurašymai lieka galioti.

**Bandymas.** Viename gydyme įvesti įprastą ir narkotinį vaistą. Atmesti narkotinio vaisto nurašymą, pataisyti kiekį ir patvirtinti iš naujo. Patikrinti, kad įprastas vaistas nurašytas tik pirmame etape, o narkotinis tik pagal pataisytą kiekį antrame etape. Pakartotinis paspaudimas likučio nekeičia.

## 3. Teisės aktų patikrų grafikas

Siūlomas vidaus darbo grafikas taikomas visiems šio dokumento skyriams. Už patikrą atsakingas peržiūrą atliekantis asmuo. Automatinės patikros nesuplanuotos.

| Kada | Ką patikrinti |
|---|---|
| Kas mėnesį pirmą darbo dieną, pradedant 2027 m. sausį | E. TAR patikrinti galiojančias ir jau paskelbtas būsimas redakcijas, įsigaliojimo datas bei priedus. Peržiūrėti aktualius VMVT ir SAM išaiškinimus. |
| Kas pusmetį, sausį ir liepą | Palyginti visus apraše nurodytus punktus, žurnalų formas, apskaitos ir ataskaitų terminus su oficialiais šaltiniais. Peržiūrėti neatsakytus klausimus ir programos bandymus. |
| Paskelbus aktualų pakeitimą | Nelaukiant pusmečio nustatyti paveiktas funkcijas, iki įsigaliojimo suplanuoti pataisas ir patikrinti jas prieš naudojant naują tvarką. |

### Pirmoji patikra

- **Iki 2026-12-31.** Sutikrinti SAM įsakymo Nr. V-753 redakcijas ir [2026-12-01 pakeitimą Nr. V-1099](https://www.e-tar.lt/portal/lt/legalAct/f358f2b1ed5211f1a00ce3714d8fe201). Atskirai nustatyti, kurios nuostatos taikomos nuo 2027-01-01 ir kurios nuo 2027-03-01. Patikrinti žurnalo formą, įrašo laiką, taisymų tvarką ir ataskaitas. Įvertinti, kaip registruoti faktinį sunaudojimą, kol programoje laukiama patvirtinimo.
- **Per sausio peržiūrą.** Patikrinti 1 skyriuje nurodytus B1-457 punktus, ypač ar terminas skaičiuojamas kalendorinėmis ar darbo dienomis. Atskirai pažymėti, ar gautas VMVT atsakymas dėl laikytojui perduoto kiekio.

### Patikrų žurnalas

Po kiekvienos patikros pridėti eilutę, net jei pakeitimų nerasta. Jei šaltinio nepavyko atverti, pažymėti, kas liko nepatikrinta.

| Data | Šaltinis, redakcija ir punktas | Rezultatas | Paveikta funkcija ir veiksmas | Kita patikra |
|---|---|---|---|---|
| 2026-12-21 | SAM V-753, pakeitimas V-1099 | Rasta oficiali pakeitimo nuoroda. Punktų ir priedų patikra dar neatlikta. | Narkotinių vaistų žurnalas ir nurašymas. Atlikti pirmąją patikrą. | Iki 2026-12-31 |

## Kitų funkcijų aprašymo šablonas

Kiekvienai funkcijai nurodyti tikslą, dabartinį veikimą, sutartus pakeitimus, išimtis ir patikros pavyzdį. Prie teisinių reikalavimų pridėti oficialią nuorodą, redakcijos datą ir konkretų punktą. Atskirai pažymėti darbo patogumui priimtus sprendimus ir neatsakytus klausimus.
## 2026-12-25 — techninė flakonų ir narkotinių nurašymų patikra

Programos sprendimų patikra, ne teisės aktų redakcijų patikra. 2 skyriaus dviejų patvirtinimų scenarijus (įprastas vaistas patvirtinamas vieną kartą, narkotinis atmetamas, taisomas ir nurašomas atskirai vieną kartą) praeina vietiniame tikrų JS mygtukų teste su imituotu DOM. Pridėta faktinio laiko, pakuočių likučio, galiojimo ir rezervacijų kontrolė; pasibaigęs bei nepatikslintas fizinis likutis nėra automatiškai sunaikinamas. Nurašymai ir grąžinimai turi išlikti atsekami. Oficialios teisės aktų redakcijos bei punktai šiame etape **nepatikrinti**; ankstesni teisinių patikrų terminai ir atviri klausimai palikti. Gyva sąsaja ir dokumentų atitiktis dar tikrintina.


2026-12-26 – sąskaitų importo VMVT pasiūlymai: į peržiūros eilutę iškart parenkamas preliminarus vietinio katalogo atitikmuo pagal registracijos numerį arba pavadinimą, reitinguojant koncentraciją ir pavadinimą. Rodoma farmakologinė grupė, receptinis statusas, ATCvet, registracija, forma ir pakuotės; keli variantai aiškiai pažymimi. Nepatvirtintas pasiūlymas nesukuria kortelės ir nekeičia likučio; išlieka rankinė paieška bei patvirtinimas. Kiekių, kainų skaičiavimas ir teisės aktų taisyklės nepakeisti; šio sąsajos pakeitimo metu nauja teisės aktų redakcija netikrinta. Vietoje praėjo keturi Node regresijos testai, pridėta pirmojo pasiūlymo peržiūros ir nepatvirtinimo patikra; naršyklės patikra per GitHub Actions.


2026-12-27 – Klasifikavimo pertvarkymo 2 etapas A (bandomoji šaka)
PR #7 pirmasis etapas sujungtas į main, GitHub CI praėjo. Vaisto kortelėje nuo šio etapo rodoma papildoma tik skaitoma atskira receptiškumo ir trijų kontrolės požymių peržiūra (Taip / Ne / Nenustatyta), kai atidaroma kortelė arba pasirenkamas VMVT pasiūlymas; pakeitus seną pasirinkimą peržiūra išvaloma iki išsaugojimo. Oficialus VMVT tekstas nėra keičiamas. Esamas šešių reikšmių redagavimas, saugojimas, kind, žurnalai, pakuočių, likučių ir kainų logika šiame mažame etape nepakeisti. 6 vietiniai Node testų rinkiniai ir JS sintaksė praėjo, įskaitant atskirų požymių peržiūrą. Dar reikia GitHub CI ir naršyklės bandymo. Teisinių reikalavimų bei naujos redakcijos patikra šiame vien peržiūros etape neatlikta. Toliau: įdiegti 3 receptiškumo pasirinkimus ir atskirai redaguojamus požymius su saugiu legacy suderinamumu, tada sąskaitų importą, patikrinti žurnalų nukreipimą, tęsti VVAIS paraiškų importą bei specialias ataskaitų formas.


2026-12-27 – Sandėlio auditas ir nedalomų vienetų korekcijos (bandomoji šaka)
Patikrintos sąskaitos pakuotės N24/N270, ml, kg/g, atidarytų flakonų ir rezervacijų scenarijai. Atkurta senos „vnt → ml/g“ konversijos klaida: pavyzdyje 5×100 ml, sunaudotas 1 vnt, konvertuota į 400 ml, sunaudota 15 ml; fizinis 385 ml, bet žurnalo aritmetika 5−1−15 = −11, nes senųjų judėjimų vienetai liko neperskaičiuoti. Šį atskirą konversijos etapą dar taisyti nekeičiant pirminių judėjimų istorijos; kol kas senos konversijos nenaudoti. Antra atkurta klaida: individualios partijos korekcija −0,5 iš 24 vnt leido 23,5 vnt. Šiame etape pridėtas sveikojo skaičiaus reikalavimas individualių pakuočių korekcijoms; jau nesuderintas trupmeninis individualios partijos likutis blokuojamas gydymui ir žymimas inventorizacijai, neapvalinamas automatiškai. Matuojami ml/g ir pradėti flakonai nekeičiami. Vietoje praėjo JS sintaksė, opened-vials (nauji neigiamo/teigiamo pusės vieneto, sveiko vieneto, senos trupmenos ir ml korekcijos scenarijai), invoice-stock-review. GitHub CI/gyvi bandymai dar reikalingi. Teisinių reikalavimų redakcija šiame techniniame etape netikrinta.
Papildomai sutarta dėl galiojimo: pasibaigus gamintojo terminui ar atskiro atidaryto flakono terminui, laikyti fizinį kiekį matomą, tačiau blokuoti panaudojimui; bendrame pasibaigusių likučių sąraše patvirtinti faktinį nurašymą (tik atitinkamo flakono likutis arba visa pasibaigusi partija), data, priežastis, serija, atsakingas asmuo; narkotiniams išlaikyti specialią apskaitą ir rezervacijų kontrolę. Bendras partijų nurašymas dar neįgyvendintas; atskirų pradėtų flakonų nurašymo pagrindas yra.


2026-12-27 – Viena sandėlio kiekių normalizavimo grandinė (bandomoji šaka)
Naudotojas patikslino, kad esami duomenys bandomieji ir galės būti įkelti iš naujo; prioritetas – tvarkingas kodas nuo užpajamavimo, be dubliuojamų konversijų. Pašalintas senas nesaugus „Paversti vnt → ml/g“ mygtukas ir jo handleris, kuris keitė tik partijas, bet ne žurnalo judėjimus. Naujus kiekius normalizuojame vienoje sąskaitų importo grandinėje. Pridėta matavimo vienetų ir koeficiento patikra (ml/g ×1, l/kg ×1000, atitinkama bazinė dimensija); aiškūs tablečių/švirkštų sąskaitos vienetai lieka vnt ir be N žymos. Esamų duomenų nepakeista, neperrašyta ir neištrinta; senų jau nesuderintų duomenų migracija nėra atliekama, naudotojas vėliau galės atskirai nuspręsti dėl švaraus pakartotinio importo. Vietoje praėjo 7 Node testų rinkiniai ir JS sintaksė, įskaitant kg/g, l/ml, N24/N270, tiesiogiai nurodytas tabletes/švirkštus, nesuderinamų dimensijų/koeficientų blokavimą ir senos funkcijos pašalinimą. Dar reikia GitHub CI, tikros sąskaitos ir naršyklės bandymų. Teisinės taisyklės šios techninės pataisos metu nepakeistos ir netikrintos. Toliau – bendras pasibaigusios partijos nurašymas ir atskirų kontrolės požymių redagavimas.


2026-12-27 – Galiojimo perspėjimai ir visos įprastos pasibaigusios partijos nurašymas (bandomoji šaka)
Naudotojas suderino gamintojo galiojimo išankstinius perspėjimus: likus 30 kalendorinių dienų geltona, likus 14 d. oranžinė, pasibaigus raudona ir netinkama naudoti. Sandėlio data rodo likusias dienas, viršuje išskleidžiamas artėjančio galiojimo partijų sąrašas su laisvu nepradėtu kiekiu, surikiuotas pagal terminą. Galiojimo diena imtinai laikoma tinkama iki dienos pabaigos pagal esamą programos logiką; flakonų individualus terminas nepakeistas. Naujame vienos įprastos pasibaigusios partijos mygtuke nurašymas tik patvirtinus faktą, gydytoją, kiekį ir galiojimą; vienas nuostolio judėjimas, pažymimi pradėti flakonai ir neatidarytas likutis, apsauga nuo dvigubo nurašymo, nesuderintų duomenų ir rezervacijų. Bendroje sandėlio nurašymų istorijoje rodoma data, serija, priežastis, kiekis, asmuo. Kontroliuojami narkotiniai/psichotropiniai ir biocidai šiame etape nepatenka į bendrą naują veiksmą – jų atskirų žurnalų nurašymą ir teisinių reikalavimų atitiktį reikia patikrinti atskirai. Teisinės redakcijos šiame techniniame etape netikrintos. Vietoje 7 Node testų rinkiniai ir JS sintaksė praėjo, įskaitant 185 ml per visos partijos nurašymą (85 pradėta +100 neatidaryta), dvigubo nurašymo blokavimą, 30/14/0 d. ribas. Reikia GitHub CI, tikros naršyklės ir duomenų bandymo. Pakeitimas nepaskelbtas pagrindinėje programoje.


## 2026-12-27 — B1-457 patikra pagal pateiktą suvestinę (teisine_baze/B1-457_suvestine_2024-11-14.docx)

**Šaltinis ir apribojimai.** Failas [teisine_baze/B1-457_suvestine_2024-11-14.docx](teisine_baze/B1-457_suvestine_2024-11-14.docx) – VMVT direktoriaus 2012-06-04 įsakymo Nr. B1-457 „Dėl reikalavimų veterinarijos paslaugų teikėjams patvirtinimo“ suvestinė redakcija nuo 2024-11-14 (paskutinis pakeitimas B1-649, 2024-06-10, TAR 2024-06-13). Perskaityta iš failo 2026-12-27; ar po 2024-11-14 yra naujesnė redakcija, **nepatikrinta** (e-tar.lt ir vmvt.lrv.lt iš kūrimo aplinkos grąžina HTTP 403). 6 priedo stulpeliai ir išnašos perskaityti iš dokumento (žr. žemiau); oficiali XLSX forma iš VMVT svetainės **nepatikrinta**.

### Teisiniai reikalavimai (iš B1-457 teksto)

| Punktas | Reikalavimas | Veikia programos funkciją |
|---|---|---|
| 43.9 | Gydytojas gali palikti laikytojui tolesniam gydymui tik tą vaistą, kurį pats naudojo teikdamas paslaugą, ir tik gydymo kursui reikalingą kiekį; negalima, jei dokumentuose nurodyta „tik veterinarijos gydytojui“; reikia pateikti visą naudojimo informaciją, įskaitant pakuotės lapelį ar jo kopiją | Gydymas ir perdavimas laikytojui, VET / „tik veterinarijos gydytojui“ požymis |
| 20 | Vaistų žurnale kiekvienam vaistui atskiras puslapis; nurodomas pavadinimas ir mato vienetas; jei pirminė pakuotė skirta sunaudoti iš karto, mato vienetu galima nurodyti pakuotę; gavimas registruojamas **nedelsiant** | Vaistų žurnalas, užpajamavimas |
| 21–24 | 1 skiltis – įsigijimo data; 2 – dokumento pavadinimas, numeris, data; 3 – gautas kiekis; 4 – tinkamumo laikas; 5 – serija | Vaistų žurnalas |
| 25 | 6 skiltis – per mėnesį sunaudotas kiekis pagal ambulatorinį žurnalą; užpildoma ne vėliau kaip per 3 dienas pasibaigus mėnesiui | Mėnesio suvestinė, pavėlavę įrašai |
| 26 | 7 skiltis – likutis mėnesio pabaigoje | Mėnesio suvestinė |
| 27 | **Psichotropiniai** registruojami vaistų žurnale; **narkotiniai** – atskirame narkotinių žurnale pagal SAM V-753 | Narkotikai ir psichotropikai |
| 28 | Vaistų žurnale galima pridėti papildomų skilčių | Žurnalo išvestis |
| Nurodymai 3 | Kompiuteriniai žurnalai: **mėnesio apskaitos duomenys išsaugomi PDF formatu atskirame aplanke (byloje)** | Mėnesinis PDF archyvas |
| Nurodymai 4 | Gydomų gyvūnų ir biocidų žurnalai saugomi ≥ 3 metus; vaistų žurnalai ≥ 5 metus nuo paskutinio įrašo | Saugojimas, archyvas |
| 29–40 | Biocidų žurnalas: atskiras puslapis kiekvienam produktui; 7–12 skiltys pildomos kiekvieną kartą panaudojus (data, paskirtis, apimtis, sunaudotas kiekis, likutis, asmuo) | Biocidų žurnalas |
| 46 | Metinė antimikrobinių vaistų skyrimo ir sunaudojimo ataskaita (6 priedas), Excel (xlsx), **iki kiekvienų metų vasario 1 d.** el. paštu vaistuataskaitos@vmvt.lt; apima visus paskirtus ir sunaudotus antimikrobinius vaistus | Metinė ataskaita |
| 47 | Atskiros eilutės pagal preparato pavadinimą arba registracijos numerį, pakuotės dydį, gyvūno rūšį, kategoriją ir vystymosi etapą | Metinė ataskaita |
| 48.1 | 2023–2025 m.: galvijai (mėsiniai / pieniniai, jaunesni nei 1 m.), kiaulės (penimos), vištos (broileriai / dedeklės), kalakutai (mėsiniai) | Metinė ataskaita |
| 48.2 | **2026–2028 m.** papildomai: antys ir žąsys, avys, ožkos, pelekinės žuvys (atlantinės lašišos, vaivorykštiniai upėtakiai, auksaspalvės dorados, paprastieji vilkešeriai, paprastieji karpiai), arklinių šeimos gyvūnai, maistiniai triušiai | Metinė ataskaita 2027 m. (už 2026 m.) |
| 48.3 | **Nuo 2029 m.** papildomai: šunys, katės, kailiniai gyvūnai (audinės, lapės) | Metinė ataskaita ateičiai |

**Išvada dėl metinės ataskaitos.** Papildomos gyvūnų rūšys (avys, ožkos, arkliai ir kt.) privalomos jau **už 2026 m.** (teikiama iki 2027-02-01), ne tik vėliau pagal ES 2021/578 15 str. Programos [js/annual-report.js](js/annual-report.js) šiuo metu sudeda skirtingas rūšis į vieną eilutę – tai neatitinka 47 p. Išspręsti prieš 2027-02-01.

### 6 priedas – ataskaitos stulpeliai (iš B1-457 suvestinės)

Antraštė: teikėjo pavadinimas / vardas, pavardė, įmonės kodas, telefonas; „20__ m. antimikrobinių veterinarinių vaistų, vaistinių preparatų skyrimo ir sunaudojimo gyvūnams gydyti ataskaita“, VMVT.

| Stulpelis | Turinys |
|---|---|
| 1 | Vaisto pavadinimas arba registracijos numeris (tikslus, kaip veterinarinių vaistų registre; vaistinio preparato – registre arba Bendrijos registre; turi leisti aiškiai identifikuoti) |
| 2 | Pakuotės dydis |
| 3 | **Gydymui paskirtas kiekis** – pildo paslaugų teikėjas, nurodydamas kiekį, paskirtą išrašant veterinarinį receptą, pagal kurį patys laikytojai (išskyrus turinčius darbuotoją veterinarijos gydytoją) įsigyja vaistą |
| 4 | **Gydymui sunaudotas kiekis** – paslaugų teikėjo įsigytų vaistų kiekis, sunaudotas teikiant paslaugas. **Įskaičiuojami ir vaistai, duoti laikytojui tęstiniam gydymui, pradėtam paslaugų teikėjo ir apskaitomi jo vaistų žurnale.** Laikytojo darbuotojas veterinarijos gydytojas nurodo faktiškai sunaudotą kiekį |
| 5 | Gyvūnų rūšis (-ys), kategorijos ir vystymosi etapai pagal ES 2021/578 15 str. |
| 6 | Antimikrobinės medžiagos nesutrumpintas pavadinimas pagal pakuotės lapelį (druska / darinys / junginys, pvz., amoksicilino trihidratas) |

**Išvados programai:**
- 3 ir 4 stulpeliai yra skirtingi dalykai: „paskirta pagal receptą“ ir „sunaudota (įskaitant perduotą tęstiniam gydymui)“. Dabartinė ataskaita jų neskiria.
- Perduotas tęstiniam gydymui kiekis 4 stulpelyje įskaičiuojamas, jei jis apskaitytas teikėjo vaistų žurnale (patvirtina readme.txt 4 skyriaus išvadą dėl 60 ml pavyzdžio).
- Reikia saugoti 6 stulpelio medžiagos pavadinimą pagal pakuotės lapelį (preparato kortelėje šiuo metu tokio atskiro lauko nėra – patikrinti).
- 25 p.: vaistų žurnalo 6 skiltis (per mėnesį sunaudota) pildoma pagal ambulatorinį žurnalą; tai atskira nuo sandėlio pokyčio, todėl perduoto, bet dar nesuleisto kiekio priskyrimo mėnesiui klausimas lieka atviras (readme.txt 3 skyrius).

### Sutarti programos sprendimai (ne teisės aktas)
- Narkotikų faktinis likutis įvedamas atskirai nuo apskaitinio (PR #10).
- Papildomi techniniai pakeitimai ir terminai – žr. `kontekstas.md` ir `readme.txt`.

### Atviri klausimai
- Ar egzistuoja naujesnė B1-457 redakcija nei 2024-11-14.
- Oficialus VMVT XLSX šablonas (stulpelių tvarka ir pavadinimai turi atitikti 6 priedą).
- Kaip 43.9 p. „tik veterinarijos gydytojui“ nustatomas pagal dokumentus (vaisto aprašą / pakuotės lapelį).
- SAM V-753 su V-1099 (įsigalioja 2027-01-01) ir B1-119 (e. receptai, paraiškos VVAIS) – **tekstų dar neturime**.

### Patikrų žurnalo įrašas

| Data | Aktas | Rezultatas | Veikia funkcijas | Kitas veiksmas |
|---|---|---|---|---|
| 2026-12-27 | B1-457, suvestinė nuo 2024-11-14 (pateiktas failas) | Perskaityti punktai 20–28, 29–40, 43.9, 46–48, Nurodymai 3–4. Naujesnė redakcija nepatikrinta. | Vaistų, biocidų žurnalai, PDF archyvas, perdavimas laikytojui, metinė ataskaita | Gauti 6 priedo formą; patikrinti redakciją e-tar.lt |


## 2026-12-27 — SAM V-1099 (V-753 pakeitimas) pagal pateiktą dokumentą

**Šaltinis.** [teisine_baze/V-1099_V-753_pakeitimas_projektas_2026-11-19.docx](teisine_baze/V-1099_V-753_pakeitimas_projektas_2026-11-19.docx) (failas „V_753_proj_2026_11_19_RED“; tekste: 2026-12-01 Nr. V-1099, SAM Linas Kukuraitis). Tai **projekto redakcijos failas**, ne oficiali TAR publikacija. Galutinis TAR tekstas ir galiojanti V-753 suvestinė **nepatikrinti**; dokumente nėra V-753 III ir IV skyrių, todėl jų turinio nežinome.

> **Neatitikimas dėl įsigaliojimo.** Dokumento 2 punktas: įsakymas įsigalioja **2027 m. kovo 1 d.** Ankstesni projekto užrašai rėmėsi TAR nuoroda „2027-01-01“. Prieš planuojant diegimo datą patikrinti oficialiame TAR (2026-19036).

### Teisiniai reikalavimai (iš V-1099 teksto)

| Punktas | Reikalavimas | Veikia |
|---|---|---|
| 1.2.3 (2.11) | **Narkotinis veterinarinis vaistas** – kurio sudėtyje yra medžiagų iš II sąrašo (SAM 2000-01-06 įsakymas Nr. 5) | Klasifikavimas |
| 1.2.4 (2.21) | **Psichotropinis veterinarinis vaistas** – kurio sudėtyje yra medžiagų iš III sąrašo | Klasifikavimas |
| 1.2.5 (2.4) | Kitos sąvokos – pagal įstatymus ir B1-200 taisykles | – |
| 1.2.6 (21) | Paslaugų teikėjai ir laikytojai, turintys darbuotoją veterinarijos gydytoją, narkotinius ir psichotropinius veterinarinius vaistus įsigyja pagal veterinarijos ir veterinarinės farmacijos teisės aktus | Užpajamavimas |
| 1.2.6 (22) | Laikymui, atsargų dydžiui ir apskaitai taikomi Aprašo III ir IV skyriai (mutatis mutandis). Laikymas ir apskaita turi leisti **atskirti** narkotinius / psichotropinius **veterinarinius vaistus** nuo **vaistinių preparatų**, įsigytų veterinarijos tikslams pagal 3 p. | Sandėlis, žurnalai, VET žyma |
| 1.2.7 (3) | Veterinariniuose receptuose **draudžiama išrašyti narkotinių vaistinių preparatų**; psichotropinius galima. Gydytojas gali skirti ir naudoti narkotinius / psichotropinius vaistinius preparatus, įsigytus vaistinėje pagal paties gydytojo išrašytą paraišką | Receptai, paraiškos, perdavimas laikytojui |
| 1.2.9 | Naujas **1 priedas** – narkotinių vaistinių preparatų ir narkotinių veterinarinių vaistų apskaitos žurnalas | Narkotikų žurnalas |
| 1.2.10 | Naujas **2 priedas** – ketvirčio apyvartos ataskaita (II sąrašo vaistai ir veterinariniai vaistai) | Ketvirčio ataskaita |
| 2 | Įsigalioja **2027-03-01** (žr. neatitikimą aukščiau) | Visi |

### 1 priedas – žurnalo forma

Lapo viršus: konkretus pavadinimas, stiprumas, farmacinė forma, dozuočių kiekis; **žyma „VET“, kai taikoma**; **matavimo vienetas – dozuotė** (tabletė, kapsulė, ampulė ar kt.).

| Skiltis | Turinys |
|---|---|
| 1–6 (gavimas) | gavimo data; tiekėjo pavadinimas; dokumentas (pavadinimas, numeris, data); gautas kiekis; tinkamumo vartoti laikas; serija |
| 7–9 (sunaudojimas) | sunaudojimo data; sunaudotas kiekis; gyvūno registracijos numeris gydomų gyvūnų registracijos žurnale |
| 10 | likutis |
| 11 | veterinarijos gydytojo vardas, pavardė, parašas (popieriniame; gali būti asmeninis spaudas) |

Pastabos: atskiras lapas kiekvienam konkrečiam pavadinimui **ir** atskirai skirtingai farmacinei formai ar stiprumui; VET žyma kiekvieno narkotinio veterinarinio vaisto lape; **gautas, sunaudotas kiekis ir likutis nurodomi dozuotėmis**.

### 2 priedas – ketvirčio apyvartos ataskaita

Adresatas: Valstybinė vaistų kontrolės tarnyba prie SAM. Antraštė: „20__ m. __ ketv. vaistinių preparatų ir veterinarinių vaistų, kurių sudėtyje yra II sąrašo narkotinių ir (ar) psichotropinių medžiagų, apyvartos ataskaita“, data ir numeris, teikėjo / laikytojo duomenys, užpildžiusio asmens pareigos, parašas, vardas, pavardė.

| Stulpelis | Turinys |
|---|---|
| 1 | Konkretus pavadinimas, farmacinė forma, stiprumas, **išorinė pakuotė (jei jos nėra – vidinė)** |
| 2 | Likutis ketvirčio 1 d. |
| 3 | Apyvarta: gauta iš **vaistinių** (vaistinės pavadinimas, kiekis) |
| 4 | Apyvarta: gauta iš **veterinarinių vaistų didmeninės prekybos licencijų turėtojų** (pavadinimas, kiekis) |
| 5 | **Išduotas gydyti** kiekis |
| 6 | **Nurašytas** kiekis |
| 7 | Likutis kito ketvirčio 1 d. |

Pastabos: kiekiai nurodomi **išorinėmis pakuotėmis**, jei jų nėra – vidinėmis; prie veterinarinio vaisto būtina žyma „VET“.

### Išvados programai (palyginus su dabartiniu kodu)
- [js/narcotics.js](js/narcotics.js) jau naudoja 11 skilčių žurnalą (1–11 tokia pat tvarka kaip naujame 1 priede). Trūksta: **žymos „VET“** lapo viršuje, stiprumo ir farmacinės formos lapo antraštėje, matavimo vieneto **dozuotės** (dabar rodomi sandėlio vienetai), atskiro lapo pagal pavadinimą + formą + stiprumą (PR #10 padėjo pagrindą).
- Žurnalo **1 priedas (dozuotės)** ir **2 priedas (išorinės pakuotės)** naudoja skirtingus vienetus. Daugiadoziams flakonams reikia taisyklės, kaip ml perskaičiuoti į dozuotes; automatiškai nespėti.
- Ketvirčio ataskaita: dabartinis juodraštis neturi atskirų „gauta iš vaistinių“ ir „gauta iš didmenininkų“, „išduota gydyti“ ir „nurašyta“ stulpelių; adresatas VVKT (kodas jau mini VVKT).
- **Narkotinių nerašyti veterinariniuose receptuose** (3 p.). Patikrinti receptų / paraiškų funkcijas, jei jos būtų pridėtos.
- Psichotropinių žurnalą išlaikyti vaistų žurnale (B1-457 27 p. ir bendra programos logika). Ar V-1099 kuri nors dalis keičia psichotropinių apskaitos tvarką, III–IV skyriuose nematome.
- Kaip skiriamas **VET** kilmės požymis (veterinarinis vaistas ar žmonėms skirtas vaistinis preparatas) – iš patvirtinto VMVT atitikmens arba rankinio patvirtinimo (nespėti pagal ATCvet).

### Atviri klausimai
- Galutinis TAR tekstas ir įsigaliojimo data (2027-01-01 ar 2027-03-01).
- Galiojanti V-753 suvestinė su III–IV skyriais (atsargų dydis, laikymas, patvirtinimai).
- Kaip konvertuoti ml / flakonus į dozuotes 1 priedui ir į pakuotes 2 priedui.
- Ar ataskaitą VVKT teikia privatus veterinarijos gydytojas, ir kokiu terminu (kiti teisės aktai, ne V-1099).

| Data | Aktas | Rezultatas | Veikia funkcijas | Kitas veiksmas |
|---|---|---|---|---|
| 2026-12-27 | SAM V-1099 (V-753 pakeitimas), pateiktas projekto failas | Perskaitytas visas tekstas, 1 ir 2 priedų formos. Įsigaliojimas 2027-03-01 (neatitinka ankstesnio 2027-01-01). | Narkotikų žurnalas, ketvirčio ataskaita, VET žyma, klasifikavimas | Patikrinti galutinį TAR tekstą ir V-753 III–IV skyrius |

## 2026-12-27 — B1-200 (B1-119), B1-201 (B1-35), B1-562, V-854 patikra pagal pateiktus failus

**Šaltiniai** (visi išsaugoti [teisine_baze/](teisine_baze/)): B1-200 receptų ir paraiškų rašymo taisyklės (suvestinė 2024-02-15, apima B1-119); B1-201 (B1-35 nauja redakcija, 2025-01-23); B1-562 (veterinarinių medicininių atliekų tvarkymas); V-854 (2024-08-29, V-753 pakeitimas). Perskaityta iš failų; ar yra naujesnės redakcijos, **nepatikrinta** (e-tar.lt ir vmvt.lrv.lt iš kūrimo aplinkos grąžina HTTP 403).

### B1-200 / B1-119 – receptai ir paraiškos
- E. receptai ir e. paraiškos rašomi VMVT sistemoje (VVAIS); privalomi nuo 2026-01-01.
- Paraišką gali išrašyti tik veterinarijos gydytojas, turintis galiojančią licenciją ir esantis gyvūnų laikytojo darbuotojas (23 p.). Pagal paraišką įsigyti vaistai naudojami **tik to laikytojo** gyvūnams gydyti.
- Netinkamai užpildyti popieriniai receptai / paraiškos ir pasibaigusio galiojimo – negalioja (14, 32 p.). Popieriniai saugomi ≥5 m. „Faktiškai išduotą kiekį“ pildo vaistinė / didmenininkas.
- Formoje galiojimas: „10 kalendorinių dienų / 5 kalendorinės dienos“. **Sąlyga, kada kuris galioja, pateiktame tekste nenurodyta** (tikėtina, 5 d. – antimikrobiniams pagal Reg. 2019/6 – **nepatikrinta**). Dienų skaičiavimo taisyklė – nepatikrinta.
- Išlauka nurodoma recepte (15.3 p.); „kaskados“ žyma.
- Programai: paraiškų importo iš VVAIS dar nėra; importuojant reikia galiojimo lango, išduoto ir prašyto kiekio skirtumo ir apsaugos nuo dvigubo įsigijimo.

### B1-201 (B1-35, 2025-01-23)
- Daugiausia taikoma didmenininkams ir vaistinėms (mažmenininkų tarpusavio pardavimas iki 50 pirminių pakuočių per mėn.; didmenininko metinė pardavimo ataskaita iki vasario 15 d.).
- Pristatymo dokumente turi būti: pavadinimas, reg. Nr., serija, kiekis, paraiškos Nr. – naudinga sąskaitų / paraiškų sutikrinimui. Tiesioginių pareigų paslaugų teikėjui mažai.

### B1-562 – veterinarinės medicininės atliekos
- Pasibaigę / netinkami vaistai – atliekos: **18 02 07** (pavojingos, pvz. citotoksiniai) arba **18 02 08** (kiti vaistai; rekomenduojama tvarkyti kaip pavojingus).
- Pavojingos laikomos ≤6 mėn., nepavojingos ≤1 m. Atliekų žurnalas: pavojingos – ne rečiau kaip kas 2 savaites, nepavojingos – kas mėnesį; įrašuose atliekos kodas ir perdavimo dokumento Nr./data. Kompiuterinis žurnalas spausdinamas kas mėnesį, pasirašomas, saugomas 5 m.; perdavimo dokumentai 3 m. (nepavojingos) / 5 m. (pavojingos).
- Perdavimui tvarkytojui reikia dokumento (sąskaita ar aktas: rūšis, kodas, svoris, data). ≥10 darbuotojų – procedūros aprašas. Tuščių flakonų pakuotė – kodas 15.
- Programai: **nurašymas** (apskaita), **perdavimas atliekų tvarkytojui** ir **sunaikinimas** – skirtingi veiksmai; atliekų žurnalas dar nerealizuotas.

### V-854 (V-753 pakeitimas)
- 13 p.: skiriant narkotinį / psichotropinį preparatą ambulatorinis žurnalas pildomas tą pačią gydymo dieną.
- 14 p.: psichotropiniai, įsigyti pagal paraišką, į vaistų žurnalą (B1-457 2 priedas) įrašomi **tą pačią dieną**.
- 17 p.: narkotikų ketvirčio apyvartos ataskaita (2 priedas) VVKT (vvkt@vvkt.lt) ir VMVT (info@vmvt.lt) **iki kito po ketvirčio mėnesio 15 d.** (gauta, panaudota, likutis).
- Pereinamasis: senos formos receptų blankai galioja iki 2025-12-31.
- Programoje: dabartinis priminimas `js/narcotics.js` bendras, be 15 d. termino – **neįgyvendinta**.

### Patikrų žurnalas (papildymas)
| Data | Aktas | Būsena | Kas liko |
|---|---|---|---|
| 2026-12-27 | B1-200 / B1-119 | patikrinta pagal failą | 5 vs 10 d. sąlyga, skaičiavimas |
| 2026-12-27 | B1-201 (B1-35) | patikrinta pagal failą | – |
| 2026-12-27 | B1-562 | patikrinta pagal failą | atliekų žurnalo realizacija |
| 2026-12-27 | V-854 | patikrinta pagal failą | 13/14/17 p. kode |

### 2026-12-27 — Naudotojo sprendimas dėl paraiškos galiojimo
Kol nepatikrinta 5 d. sąlyga (B1-200 tekste jos nėra), programoje paraiškos galiojimas laikomas **10 kalendorinių dienų** (naudotojo nurodymas). 5 d. variantas (tikėtina antimikrobiniams) – nepatikrinta ir neįgyvendinta; dienų skaičiavimo taisyklė – nepatikrinta.

**Patikslinimas (naudotojas, 2026-12-27):** galiojimo laikas (10 ar 5 kalendorinės dienos) **nurodomas pačioje įkeliamoje paraiškoje**. Todėl importuojant paraišką laukas „galioja“ imamas iš dokumento, o ne spėjamas pagal taisyklę; jei dokumente nenurodyta – prašyti patvirtinti ranka (numatytoji reikšmė nenaudojama). Ankstesnis „kol kas 10 d.“ pakeistas šiuo patikslinimu. Dienų skaičiavimo taisyklė (nuo kurios dienos) – nepatikrinta.

### 2026-12-27 — Metinės antimikrobinių ataskaitos 1 etapas (sujungta į `main`, atsarginė kopija `backup-before-annual-report-stage1-20261227`)
- Atnaujinti `js/annual-report.js` ir `vetas3.html` pagal VMVT B1-457 46–48 p. ir 6 priedą:
  - eilutės skaidomos pagal preparatą / reg. Nr., pakuotės dydį, gyvūno rūšį, kategoriją ir vystymosi etapą, mato vienetą ir sandėlį;
  - įdiegta B1-457 48.1 (galvijai: pieniniai / mėsiniai / < 1 m., kiaulės, vištos, kalakutai), 48.2 (2026–2028 m.: antys/žąsys, avys, ožkos, pelekinės žuvys, arklinių šeimos gyvūnai, maistiniai triušiai) ir 48.3 (nuo 2029 m.: šunys, katės, kailiniai) klasifikacija; nenurodytos kategorijos nespėjamos tyliai, o pažymimos įspėjimu;
  - atskirti 3 st. („Gydymui paskirtas kiekis“ pagal receptą) ir 4 st. („Gydymui sunaudotas kiekis“, įskaitant tęstiniam gydymui perduotą kiekį, apskaitytą vaistų žurnale);
  - 6 st. ima nesutrumpintą antimikrobinės medžiagos pavadinimą iš lapelio / registro / kortelės;
  - pridėtas vietinis `.xlsx` (OOXML) eksportas be išorinių bibliotekų (lapai `6_priedas_ataskaita` ir `Diagnostika_isigijimai`), sandėlio filtras ir 2029 m. rūšių perjungiklis;
  - ištaisytas el. pašto adresas pagal B1-457 46 p. (`vaistuataskaitos@vmvt.lt`).
- **Dar neįgyvendinta (2 etapas):** gyvūno kategorijos (pieniniai/mėsiniai ir kt.) ir paskyrimo būdo pasirinkimas gydymo įvedimo formoje; paslaugų teikėjo rekvizitai (įmonės/asmens kodas, tel. Nr.) nustatymuose; sutikrinimas su oficialiu VMVT `.xlsx` šablonu (nepatikrinta).
- **Testai:** `tests/annual-report.test.cjs` PASS, `tests/drug-classification.test.cjs` PASS, sugeneruoto `.xlsx` ZIP/CRC ir XML patikra (7 failai) OK; visa testų rinktinė: 32/37 PASS (tie patys 5 iš anksto neveikiantys aplinkos/seni testai).

### 2026-12-27 — Metinės antimikrobinių ataskaitos 2 etapas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-metines-ataskaitos-2-etapa`)
- **Paslaugų teikėjo rekvizitai (`vet_provider_profile_v1`):** `js/app-core.js`, `js/settings-backup.js`, `vetas3.html` – pavadinimas, juridinio asmens kodas, telefonas, patvirtinimo / licencijos Nr. įtraukiami į JSON/debesies atsargines kopijas (išlaikant suderinamumą su senesnėmis kopijomis) ir automatiškai pildo 6 priedo `.xlsx` bei spausdinimo antraštę.
- **Gydymų forma (`js/treatments.js`, `vetas3.html`):** pridėtas pasirenkamas gyvūno kategorijos / etapo (B1-457) laukas (`#t-animal-category`) ir panaudojimo pobūdis (sunaudota gydytojo / perduota laikytojui tęstiniam gydymui, 43.9 p.). Įdiegta B1-457 43.9 p. patikra, neleidžianti perduoti tęstiniam gydymui narkotinių ir „tik veterinarijos gydytojui“ pažymėtų preparatų.
- **Receptiniai paskyrimai (6 priedo 3 st.):** `js/annual-report.js`, `js/app-core.js` (`loadT()` išsaugo `prescriptions`), `vetas3.html` – atskiras įvedimas ir šalinimas ataskaitos kortelėje be nurašymo iš sandėlio likučių.
- **Dar nepatikrinta:** oficialus VMVT `.xlsx` šablonas iš vmvt.lrv.lt.
- **Testai:** `tests/annual-report.test.cjs`, `tests/drug-classification.test.cjs`, `tests/vial-treatment-integration.test.cjs`, `tests/auto-backup.test.cjs`, `tests/cloud-backup-first.test.cjs` – visi PASS; bendra rinktinė 32/37 PASS (tie patys 5 ankstesni nesusiję gedimai).

### 2026-12-27 — Klasifikavimo pertvarkymo 2B etapas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-klasifikavimo-2b`)
- **3 receptiškumo statusai + 3 atskiri kontrolės požymiai** (`js/app-core.js`, `js/medicine-ledgers.js`, `vetas3.html`):
  - Preparato kortelėje receptiškumo sąraše palikti tik trys pagrindiniai pasirinkimai: `Receptinis`, `Nereceptinis`, `Netaikoma (biocidas / priemonė / papildas)` (ir `Nenustatyta`, kai reikia patikrinti).
  - Pridėti trys atskiri trijų būsenų (`Nenustatyta` / `Taip` / `Ne`) pasirinkimai: `Tik veterinarijos gydytojui`, `Narkotinis (II sąrašas)`, `Psichotropinis (III sąrašas)`.
  - Išsaugant tikrinamos prieštaros: narkotiniai, psichotropiniai ir „tik veterinarijos gydytojui“ preparatai negali būti išsaugoti kaip `Nereceptinis` ar `Netaikoma`, o vienas preparatas negali būti kartu ir II, ir III sąraše.
  - Oficialus `tik veterinarijos gydytojui` požymis saugomas nepriklausomai – nepriskiriamas automatiškai vien dėl to, kad preparatas narkotinis (vidinė perdavimo laikytojui apsauga narkotiniams veikia atskirai).
  - Pasiimant duomenis iš VMVT katalogo saugomas originalus teisinis tekstas (`registryLegal`), o nežinomas VMVT požymis neištrina anksčiau gydytojo patvirtinto pasirinkimo.
  - Išsaugoti visi 6 filtrai, `legacy kind` ir `rxStatus` suderinamumas, senieji sandėlio judėjimai ir žurnalai neliečiami, papildai nenukreipiami į biocidų žurnalą.
- **Testai:** `node --check js/*.js` OK; `tests/control-classification.test.cjs` PASS (10 ankstesnių + nauji 2B scenarijai); `tests/drug-classification.test.cjs` PASS; `tests/annual-report.test.cjs` PASS; visa rinktinė 32/37 PASS (tie patys 5 ankstesni nesusiję gedimai).
- **Liko:** 3 etapas – tuos pačius 3+3 laukus pritaikyti sąskaitų importo peržiūroje; gyvas naršyklės bandymas.

### 2026-12-27 — Biocidų nuostolio ir vaistų žurnalų mėnesio sumų pataisos (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-zurnalu-pataisas`)
- **Biocidų žurnalas (`js/medicine-ledgers.js`, `bioRows`):** nuostolio (`nuostolis`) ir inventorizacijos korekcijos (`korekcija`) įrašai dabar rodomi kaip atskiros atsekamos eilutės tiek ekrane, tiek spausdinamame PDF žurnale (su priežastimi, serija/pakuote, kiekiu, likučiu po veiksmo ir asmeniu) – likutis nebekinta „tyliai“ be eilutės.
- **Vaistų žurnalai (`js/medicine-ledgers.js`, `buildReceiptLedgerMetrics`):** jei ta pati partija tą patį mėnesį (arba tame pačiame laikotarpyje) buvo užpajamuota kelis kartus, mėnesio / laikotarpio sunaudojimo suma (6 sk.) ir pabaigos likutis (7 sk.) rodomi tik vieną kartą (paskutinėje chronologinėje tos partijos eilutėje), o ankstesnėse eilutėse nedubliuojami (`#journal`, `#jdtable`, `#uzprint`, `#jprint`). Kelių mėnesių spausdinime perkeltoms partijoms (be naujo gavimo laikotarpyje) pataisyta skaičiuoti viso laikotarpio sunaudojimą (`usedBatchInPeriod`).
- **Testai:** `node --check js/*.js` OK; naujas `tests/medicine-ledgers-integrity.test.cjs` PASS; visa rinktinė 33/38 PASS (tie patys 5 ankstesni nesusiję gedimai).

### 2026-12-27 — Narkotikų ir psichotropikų žurnalo bei ketvirčio ataskaitos 1 etapas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-narkotiku-v1099`)
- **SAM V-854 13, 14 ir 17 p.** (`js/narcotics.js`, `vetas3.html`):
  - ketvirčio priminime ir ketvirčio ataskaitos antraštėje nurodytas konkretus pateikimo terminas **iki kito mėnesio 15 d.** bei adresatai **VVKT (`vvkt@vvkt.lt`) ir VMVT (`info@vmvt.lt`)**;
  - pridėti įspėjimai apie ankstesnių dienų nepatvirtintus narkotinių vaistų nurašymus (V-854 13 p. – pildyti tą pačią gydymo dieną) ir vėliau nei gavimo dieną suvestus psichotropinių (III sąr.) gavimus (V-854 14 p. – į bendrą vaistų žurnalą tą pačią dieną).
- **SAM V-1099 1 ir 2 priedai (juodraštis):**
  - 1 priedo lapo antraštėje ir naujame PDF spausdinime (`#narc-journal-print`) rodoma `VET` žyma (tik patvirtintai veterinarinei kilmei; neaiški kilmė pažymima patikslinimui, nespėjama pagal ATCvet), pavadinimas, stiprumas, farmacinė forma ir aiški pastaba apie matavimo vienetą `dozuotė` (ml automatiškai neverčiami į dozuotes);
  - 2 priedo ketvirčio suvestinėje (`buildNarcReport` ir `#narc-rep-print`) atskirti stulpeliai: 1. pavadinimas/forma/stiprumas/VET/pakuotė, 2. likutis ketvirčio 1 d., 3. gauta iš vaistinių, 4. gauta iš didmenininkų, 5. išduotas gydyti kiekis, 6. nurašytas kiekis (nuostoliai ir nurašymo korekcijos), 7. likutis kito ketvirčio 1 d., atskiras redaguojamas faktinis likutis ir pastabos; įtraukiami paslaugų teikėjo rekvizitai.
- **Dar nepatikrinta / liko:** galutinis V-1099 TAR tekstas ir įsigaliojimo data (2027-01-01 ar 2027-03-01), V-753 III–IV skyriai, daugiadozių flakonų `ml → dozuotė` / išorinių pakuočių konvertavimo taisyklė. Forma aiškiai pažymėta kaip juodraštis.
- **Testai:** `node --check js/*.js` OK; `tests/narc-v854-v1099.test.cjs`, `tests/narc-accounting-groups.test.cjs`, `tests/narc-report-factual.test.cjs` – visi PASS; visa rinktinė 34/39 PASS (tie patys 5 ankstesni nesusiję gedimai).

### 2026-12-27 — Klasifikavimo pertvarkymo 3 etapas: sąskaitų importo peržiūra (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-klasifikavimo-3`)
- **Sąskaitų importo peržiūra ir užpajamavimas (`js/invoices.js`, `vetas3.html`):**
  - VMVT pasiūlymo peržiūroje rodomas suvienodintas 3+3 statusas (`Receptinis / Nereceptinis / Netaikoma`), visi 3 atskiri kontrolės požymiai (`Tik vet. gydytojui`, `Narkotinis`, `Psichotropinis`: `Taip / Ne / Nenustatyta`) ir nepakeistas oficialus VMVT statuso tekstas (`row.legal`); neįvestas antras privalomas patvirtinimo langas (išlaikytas vieno žingsnio patvirtinimas).
  - Po VMVT atitikmens patvirtinimo mygtuku „Patikslinti kontrolės požymius“ galima nepriklausomai patikslinti visus 3 trijų būsenų požymius (pvz., pažymėti `Narkotinis = Taip` nepriverčiant `Tik vet. gydytojui = Taip`), kartu blokuojant draudžiamus derinius (narkotinis + psichotropinis, narkotinis + nereceptinis) ir neleidžiant netyčia nuimti esamos kortelės kontroliuojamo statuso.
  - Rankinėje klasifikacijoje („Klasifikuoti ranka (be VMVT)“) senas 6 reikšmių sąrašas pakeistas į 3 pagrindinius receptiškumo statusus (`PRESCRIPTION_STATUSES`) ir 3 atskirus kontrolės požymių sąrašus, išlaikant papildų atskyrimą nuo biocidų bei `legacy kind` / `rxStatus` suderinamumą.
  - Užpajamuojant kortelėje išsaugomi `prescriptionStatus`, `controlFlags`, suderintas `rxStatus`, `kind` ir originalus `registryLegal`, neištrinant anksčiau patvirtintų požymių esamose kortelėse ir nekeičiant istorinių judėjimų bei žurnalų.
- **Testai:** `node --check js/*.js` OK; naujas `tests/invoice-classification-stage3.test.cjs` PASS (5 scenarijai); visi ankstesni sąskaitų, klasifikavimo ir narkotikų testai (`invoice-vmvt-flow`, `invoice-vmvt-identity`, `invoice-private-import`, `invoice-stock-review`, `control-classification`, `narc-accounting-groups`) PASS; bendra rinktinė 35/40 PASS (tie patys 5 ankstesni nesusiję aplinkos/seni gedimai).
- **Liko / nepatikrinta:** gyvas naršyklės bandymas su bandoma sąskaita; teisės aktų redakcijos šiame techniniame klasifikavimo etape netikrintos.

### 2026-12-27 — Pasibaigę vaistai ir veterinarinės medicininės atliekos pagal VMVT B1-562 (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-b1562-atliekas`)
- **Atskirti 3 teisiniai etapai (`js/medical-waste.js`, `db.wasteLog` saugomas `STORE_M`):**
  1. **Nurašymas (apskaita / nuostolis sandėlyje):** nurašius pasibaigusią partiją ar pradarytą flakoną sukuriamas susietas atliekų įrašas su būsena `laukiama_perdavimo` (be dubliavimo pagal judėjimo ID); nurašymas niekada nepažymi atliekų kaip perduotų ar sunaikintų.
  2. **Perdavimas atliekų tvarkytojui (B1-562 11 ir 42.1–42.10 p.):** atskiras veiksmas su privalomais duomenimis – atliekų kodu (`18 02 07*`, `18 02 08`, `18 02 05*`, `18 02 06`, `18 02 01`, `18 02 02*`, `18 02 03`, `15 01 10*`, `15 01 02`), svoriu kilogramais (> 0), atliekų tvarkytoju, vežėju, perdavimo data (ne ankstesne už susidarymo datą), perdavimo dokumento Nr. ir data bei atsakingu asmeniu (`laukiama_perdavimo → perduota`). Sandėlio likučių antrą kartą nekeičia.
  3. **Sunaikinimas:** atskiras patvirtinimas tik po perdavimo (`perduota → sunaikinta`) su sunaikinimo data (ne ankstesne už perdavimo datą), sunaikinimo akto / pažymos Nr. ir pastabomis.
- **Atskirų apskaitos grupių pasibaigusios partijos (`js/opened-vials.js`, `js/medicine-ledgers.js`):**
  - Įprastas `disposeExpiredBatch` toliau blokuoja specialias partijas; pridėta atskira `disposeSpecialExpiredBatch` su privalomu kategorijos patvirtinimu ir 0 rezervacijų apsauga:
    - **Biocidai:** nurašomi kaip atskiras `nuostolis` (rodomas biocidų žurnale ir PDF) ir patenka į atliekų žurnalą (`18 02 05*`).
    - **Psichotropiniai (III sąr.):** nurašomi į bendrą vaistų žurnalą ir patenka į atliekų žurnalą su būsena `laukiama_perdavimo`.
    - **Narkotiniai (II sąr.):** leidžiami tik kai nėra laukiančių (rezervuotų) nurašymų; išsaugo `accountingProduct` ir `med_key` (patenka į V-1099 žurnalą ir 2 priedo 6 st. „Nurašytas kiekis“) bei atliekų žurnalą.
- **Laikino laikymo ribos, spausdinimas ir atsarginės kopijos (`js/medical-waste.js`, `js/app-core.js`, `js/settings-backup.js`, `vetas3.html`):**
  - Įspėjimai apie laikino laikymo ribas (`180 d.` / 6 mėn. pavojingoms, `365 d.` / 1 m. nepavojingoms; išankstinis perspėjimas likus ≤ 30 d.).
  - Rankinis kitų atliekų (adatų, švirkštų, tuščių pakuočių) įvedimas ir spausdinamas B1-562 42 p. žurnalas (visos 42.1–42.10 skiltys + sunaikinimo aktas + paslaugų teikėjo rekvizitai + 5 m. / 3 m. saugojimo priminimas).
  - `wasteLog` saugomas `STORE_M` ir patikrinamas atsarginių kopijų atkūrime (išlaikant suderinamumą su senesnėmis kopijomis).
- **Testai:** `node --check js/*.js` OK; naujas `tests/medical-waste-b1562.test.cjs` PASS; visi ankstesni `opened-vials`, `narc-*`, `medicine-ledgers-integrity`, `auto-backup` testai PASS; bendra rinktinė **36/41 PASS** (tie patys 5 ankstesni nesusiję aplinkos/seni gedimai).
- **Liko / nepatikrinta:** gyvas naršyklės bandymas; ar po pateiktos B1-562 redakcijos buvo naujesnių pakeitimų (nepatikrinta dėl e-tar.lt 403).

### 2026-12-27 — VVAIS paraiškų importas ir sutikrinimas su sąskaitomis (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-vvais-paraiskas`)
- **Privatus VVAIS PDF nuskaitymas (`invoice-reader.html`, `js/paraiskos.js`):**
  - Pagal pateiktos realios VVAIS paraiškos PDF struktūrą nustatyta, kad dalyje VVAIS PDF tekstinio sluoksnio lietuviškas šriftas būna paslinktas kodavime (įskaitant skaitmenis eilutėje „paraiška galioja … d.“). `invoice-reader.html` pridėtas automatinis tokio sugadinto teksto atpažinimas ir `forceOcr` režimas, kad VVAIS PDF būtų skaitomas vietiniu naršyklės OCR (be išorinio DI, neperduodant asmens/ūkio duomenų).
  - Realus naudotojo PDF į repozitoriją neįkeltas; visi testai 100 % sintetiniai.
- **Paraiškų apskaita ir sutikrinimas (`js/paraiskos.js`, `js/invoices.js`, `js/app-core.js`, `js/settings-backup.js`, `vetas3.html`):**
  - Paraiškos saugomos atskirai (`db.paraiskos` `STORE_M` saugykloje, įtrauktos į atsargines kopijas) ir **niekada neprideda** likučių į sandėlį (sandėlis užpajamuojamas tik vieną kartą iš tiekėjo sąskaitos).
  - Galiojimo trukmė (pvz., `5 d.` ar `10 d.`) skaitoma tik iš paraiškos teksto; jei nepavyksta nuskaityti – paliekama tuščia ir neleidžiama išsaugoti be rankinio patvirtinimo (nespėjama). Vaisto tinkamumo data niekada nepainiojama su paraiškos galiojimo data.
  - Sąskaitos peržiūroje galima susieti vieną ar kelias paraiškas (1:N ir N:1): kiekiai lyginami **pirminėmis pakuotėmis** (pagal pakuotės koeficientą, niekada raw ml/g su vnt.), neleidžiama viršyti faktiškai išduoto (ar norėto) kiekio, tikrinamas galiojimo intervalas, tiekėjo kodas ir sandėlio priskyrimas (B1-200 23 p.). Nereceptinėms / biocidų eilutėms paraiškos nereikalaujama; jei pasirinktose paraiškose trūksta receptinės eilutės ar viršytas kiekis – patvirtinimas blokuojamas.
  - Patvirtinus sąskaitą, paraiškos eilučių `matched_packs` atnaujinami atomiškai kartu su užpajamavimu, ant gavimo judėjimo įrašomas `paraiska_numbers`, o susietos paraiškos neleidžiama ištrinti.
- **Testai:** `node --check js/*.js` OK; naujas sintetinis `tests/vvais-paraiska.test.cjs` PASS; visi ankstesni sąskaitų, klasifikavimo, narkotikų ir atliekų testai PASS; bendra rinktinė **37/42 PASS** (tie patys 5 ankstesni nesusiję aplinkos/seni gedimai).
- **Liko / nepatikrinta:** tiksli galiojimo dienų skaičiavimo taisyklė (įskaitant ar neįskaitant išrašymo dienos); gyvas realaus VVAIS PDF bandymas naršyklėje.

### 2026-12-27 — Mėnesinių PDF žurnalų archyvo ir saugojimo kontrolė + testų sutvarkymas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-menesini-archyva`)
- **Teisinis pagrindas (perskaityta iš `teisine_baze/`):** VMVT B1-457 4 priedo 3–4 p. (pildant kompiuteriu, kiekvieno mėnesio apskaitos duomenys išsaugomi PDF formatu atskirame aplanke / byloje; gydomų gyvūnų ir biocidų žurnalai saugomi ≥ 3 m., vaistų – ≥ 5 m.), B1-562 43–44 p. (atliekų žurnalas spausdinamas kas mėnesį, pasirašomas ir saugomas ≥ 5 m.), SAM V-753 / V-1099 (narkotikų žurnalas).
- **Techninė sąžiningumo pastaba:** žiniatinklio naršyklė saugumo sumetimais negali tyliai pati įrašyti PDF failų į kompiuterio aplanką be naudotojo veiksmo, todėl vietoj netikro „automatinio išsaugojimo“ įdiegta patikima **archyvavimo ir duomenų vientisumo kontrolė** (`js/monthly-archive.js`, `db.monthlyArchives` saugomas `STORE_M` ir kopijose):
  - automatiškai tikrina visus 5 žurnalus (gydomų gyvūnų, vaistų, biocidų, medicininių atliekų, narkotikų) pasirinktam ir praėjusiam mėnesiui;
  - kiekvieno mėnesio kiekvienam žurnalui skaičiuoja deterministinį duomenų kontrolinį kodą (`fingerprint`) ir tikslų įrašų skaičių;
  - jei po PDF išsaugojimo patvirtinimo į tą mėnesį įrašomas, pataisomas arba ištrinamas bent vienas įrašas, būsena iškart pasikeičia į **„PASIKEITĖ po PDF – perspausdinti!“**, o viršuje rodomas perspėjimas; pakartotinis patvirtinimas išsaugo ankstesnės versijos istoriją (`revisions[]`);
  - automatiškai apskaičiuoja saugojimo terminus (`3 m.` / `5 m.` nuo mėnesio pabaigos), siūlo vienodus PDF failų pavadinimus, vienu paspaudimu atidaro reikiamo mėnesio žurnalą spausdinimui ir spausdina **Mėnesio PDF archyvo suvestinę (bylos aprašą)** su kontroliniais kodais ir parašo vieta.
- **Testų sutvarkymas:** atnaujinti 2 pasenę testai (`tests/catalog-withdrawal-assist.test.cjs` 14 d. – tikrina patvirtintą VMVT tapatybę; `tests/r2-storage-checks.test.cjs` – priima `?v=...` versijos žymeklius), o gyvas `tests/vmvt-open-registry-live.test.cjs` pažymėtas kaip rankinis (`LIVE_VMVT_TEST=1` arba GitHub `workflow_dispatch`), kad netrukdytų įprastiems atnaujinimams.
- **Testai:** `node --check js/*.js` OK; **42/43 PASS**. `invoice-vmvt-browser` praėjo įdiegus Chromium. `invoice-reader-browser` neįvykdytas dėl išorinio `pdfjs-dist@4.10.38` modulio iš jsDelivr nepasiekiamumo. Tai testinės aplinkos/CDN priklausomybė.
- **Liko / nepatikrinta:** gyvas naršyklės bandymas (spausdinimas į PDF aplanką).






## Dabartinė preparatų, VVAIS ir dokumentų eiga

- Preparatų kortelėse oficialaus VMVT atitikmens rekvizitai išsaugomi prieš atidarant to paties preparato EMA dokumentą. Duomenis nuskaičius DI arba vietiniu skaitytuvu, juodraštis peržiūrimas ir patvirtinamas kortelėje. EMA dokumentas į privatų R2 archyvą įrašomas kortelę išsaugant. Patvirtintos kortelės užbaigimas perjungia EMA eilę prie kito preparato.
- Ranka pasirinktas preparato PDF iškart rodomas kortelėje. Naudotojas naršyklėje patvirtino, kad ši peržiūra veikia. „Albiotic“ EMA automatinis importas sustojo ties registracijos atitikmens patikra, o rankinis kelias veikė.
- „Lentelėje rodyti tik galvijų išlaukas“ yra peržiūros filtras. Nuskaitytos kitų rūšių eilutės lieka juodraštyje ir išsaugomos kartu su kortele. Tikslinis testas su dviem rūšimis praėjo.
- Gydymui išlaukos iš esmės jau ieškomos vaisto kortelės `withdrawalRules` sąraše pagal rūšį ir vartojimo būdą. Trečiojo aprašo skyriaus `dosing_rules` yra atskiri duomenys. Jų pasiūlymų integravimas į gydymą ir išlaukų sąlygų patvirtinimas dar neįgyvendinti. Sutartas kitas etapas: DI pasiūlymai pakeičia vietinio skaitytuvo juodraštį, sąlygos ir draudimai pažymimi atskirai, pasiūlymai sutikrinami su trumpomis PDF citatomis.
- VVAIS paraiškos užpildo rekvizitus iš pasirinktų kortelių ir nustatymų. Sandėlis užpajamuojamas iš sąskaitos. Žurnale rodomi susietų paraiškų numeriai ir yra informacinis nesusietų sąskaitų filtras. Paraiškų failai skirti laikinai peržiūrai. Sąskaitos dokumento R2 saugykla ir ZIP eksportas veikia atskiru keliu. Senas VMVT ZIP paketo įkėlimo ir atsisiuntimo skydelis programoje išjungtas.

Naujausi pakeitimai patikrinti tiksliniais bandymais; visa testų rinktinė po jų neperleista. Teisės aktų patikros būseną žr. `2027_atitikties_registras.md`.

### 2026-12-29 — Balso vedlys po visus 26 gydymo laukus (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-balso-laukus`)
- **Integracija į esamą atjungiamą balso modulį (`js/voice-treatment.js`, `js/treatments.js`, `vetas3.html`, `css/app.css`):**
  - Prijungtas tiesiai į esamą `#t-voice-panel` skydelį (todėl paklūsta bendram nustatymų jungikliui `#voice-enable-chk` ir automatiškai stabdo mikrofoną, jei įjungiamas laisvo teksto diktavimas arba išjungiamas balso modulis).
  - Leidžia balsu (ir komandų laukeliu bandymams) keliauti per **visus 26 gydymo laukus** (1. ūkis, 2. data, laikas, 3–4. gyvulys / keli gyvuliai, 5. rūšis ir lytis, kortelės rūšis, B1-457 kategorija, 6. amžius, 7. požymių data, 8. sveikatos būklės pasirinkimas, būklės komentaras, temperatūra °C, 9. tyrimai, 10. diagnozė, tešmens ketvirčiai `KP/DP/KU/DU`, 11. vaistas, kiekis, būdas, dozavimas, kurso trukmė paromis arba kartais, tarpas valandomis, 43.9 p. pobūdis, 12. išlaukos pastaba, 13. baigtis, 14. gydytojas, peržiūra) arba **Greituoju režimu (12 pagrindinių laukų)**.
  - **Komandos:** `toliau` / `praleisti`, `atgal`, `pakartok`, `perskaityk viską`, `išvalyk`, `pridėti vaistą`, `pašalinti vaistą`, `pridėti gyvulį [Nr.]`, `greitas režimas` / `visi laukai`, `pagalba`, `stop` bei tiesioginis peršokimas į bet kurį lauką (su arba be reikšmės, pvz. `temperatūra 39,8`, `ketvirčiai kairys užpakalinis`, `diagnozė mastitas`).
  - **Saugikliai ir apskaitos tęstinumas:** vaistai parenkami **tik iš realių sandėlio partijų** (su lietuviška fonetine paieška, neišgalvojant nesamų vaistų); įrašai pažymimi `input_source: "voice"` (matomi su `🎤 Balsu` žyma ir juodraščių filtre); bet koks lauko taisymas uždaro pasenusią peržiūrą; paprasti žodžiai (`taip`, `gerai`) nieko nenurašo – patvirtinti galima tik atidarius peržiūrą ir paspaudus mygtuką arba pasakius tikslią frazę **`patvirtinu ir nurašau`** (narkotikų atskira eilė nepakeista).
- **Teisės aktai:** šiame techniniame sąsajos etape teisės aktų redakcijos nekeistos; gydymo ir apskaitos taisyklės (B1-457 1 priedas, 43.9 p., V-753 / V-1099) išlaikytos.
- **Testai:** `node --check js/*.js` OK; `tests/voice-input.test.cjs` PASS; naujas `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai).
- **Liko / nepatikrinta:** gyvas bandymas su mikrofonu POCO X6 Pro telefone.

### 2026-12-29 — Balso vedlio tempo, trumpų frazių ir stabilaus mikrofono pataisa (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-balso-tempo-pataisa`)
- **Pakeista (`js/voice-treatment.js`, `vetas3.html?v=20261229-guide2`, `tests/voice-treatment.test.cjs`):**
  - **Jokių per ankstyvų šuolių:** pagal nutylėjimą išjungtas automatinis šuolis (`autoAdvance = false`, pridėta pasirenkama varnelė `#t-vguide-auto` „Auto-toliau“). Vedlys lieka aktyviame laukelyje (laisvo teksto laukuose pauzių metu tekstą papildo), kol vartotojas pats pasako **`toliau`** / **`atgal`** arba užbaigia frazę vienu įkvėpimu (pvz., `39,8 toliau`).
  - **Trumpi 1–3 žodžių atsakymai be pavyzdžių:** visi 26 laukų raginimai sutrumpinti iki pavadinimo (pvz., `Ūkis.`, `Diagnozė.`, `Temperatūra: 39,8 °C.`), kad netrukdytų diktuoti.
  - **Stabilus mikrofonas Android Chrome naršyklėje:** įjungtas nepertraukiamas klausymasis (`continuous = true`), tylos klaida `no-speech` nebestabdo mikrofono, pridėta apsauga nuo dubliuotų Android frazių, lėtesnis atstatymo laikas po staigių Android pertraukimų ir TTS saugiklio laikmatis (`speakWatchdog`), kad po įgarsinimo mikrofonas niekada neužstrigtų.
- **Testai:** `node --check js/*.js` OK; `tests/voice-input.test.cjs` PASS; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node testai PASS.

### 2026-12-29 — Gydymų juodraščių patvirtinimo saugiklis („tikrai taip“) (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`)
- **Pakeista (`js/treatments.js`, `vetas3.html?v=20261229-draftconfirm1`, `tests/treatment-stage1.test.cjs`):**
  - Paspaudus **„Patvirtinti žurnalui iki datos“** arba **„Patvirtinti pažymėtus“**, vietoj paprasto naršyklės `confirm()` lango atsidaro aiški patvirtinimo juosta (`#t-drafts-confirm-box`).
  - Galutinio patvirtinimo mygtukas **„Patvirtinti galutinai“** (`#t-drafts-confirm-ok`) lieka išjungtas, o VMVT eilės numeracija nesuteikiama, kol ranka tiksliai neįrašoma frazė **`tikrai taip`** (`isDraftConfirmPhraseValid`, neskiria didžiųjų/mažųjų raidžių ir papildomų tarpų).
  - Pataisius ar ištrynus juodraštį, pakeitus balsu suvestų įrašų filtrą arba paspaudus **Atšaukti**, patvirtinimo juosta automatiškai uždaroma.
- **Teisės aktai:** šiame techniniame apsaugos etape teisės aktų redakcijos nekeistos; chronologinės VMVT numeracijos ir mėnesio archyvo taisyklės išlaikytos.
- **Testai:** `node --check js/*.js` OK; `tests/treatment-stage1.test.cjs` (įsk. `isDraftConfirmPhraseValid` ir pilną `#t-drafts-confirm-box` eigą) PASS; **54/54** ne-naršyklės Node testai PASS.

### 2026-12-29 — Balso vedlio tešmens ketvirčių rinkimas skaičiais 1–4 (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`)
- **Pakeista (`js/voice-treatment.js`, `vetas3.html?v=20261229-guide4`, `tests/voice-treatment.test.cjs`):**
  - Tešmens ketvirčių žingsnyje pridėtas aiškus rinkimas skaičiais pagal esamą programos eiliškumą nuo priekinio kairio: **`1` = `KP` (kairys priekinis)**, **`2` = `DP` (dešinys priekinis)**, **`3` = `KU` (kairys užpakalinis)**, **`4` = `DU` (dešinys užpakalinis)**.
  - Atpažįstami skaitmenys ir žodžiai: `1 3`, `vienas, du`, `vienas trys`, `pirmas ir ketvirtas`, sujungti skaitmenys (`13`, `24`, `1234`), taip pat ankstesni žodiniai pavadinimai (`kairys priekinis`, `visi keturi` ir t. t.).
  - Ištaisyta lietuviška dviprasmybė: žodis **`du`** (skaičius 2) visada parenka **`DP`**, o ne ketvirtį **`DU`** (kuriam skirtas `4` / `keturi` / `dešinys užpakalinis` / didžiosios `DU`).
  - Jei tame pačiame žingsnyje ketvirčiai pasakomi su pauze (pvz., `1`, tada `3`), programa abu sujungia (`KP, KU`), o komanda `išvalyk` juos nuima; pasakius `3 toliau` iškart pereinama į kitą lauką.
- **Teisės aktai:** šiame techniniame patogumo etape teisės aktų redakcijos nekeistos; B1-457 gydymo duomenų struktūra ir vaistų nurašymo saugikliai išlaikyti.
- **Testai:** `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai).

### 2026-12-29 — Balso vedlio 5 paskutinių skaitmenų įgarsinimas, „visas numeris“ ir keli gyvūnai (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`)
- **Pakeista (`js/voice-treatment.js`, `vetas3.html?v=20261229-guide4`, `tests/voice-treatment.test.cjs`):**
  - **5 skaitmenys nuo galo pagal nutylėjimą:** vedlys atsakymuose, pasirinkimo sąraše ir santraukoje rodo bei garsiai po vieną skaitmenį perskaito tik paskutinius 5 gyvulio numerio skaitmenis (pvz., `LT000012300421` → `00421`, garsiai `0 0 4 2 1`, todėl nenukandami priekiniai nuliai ir nesakomi šimtai tūkstančių). Pačioje gydymo formoje (`#t-animal-num`) visada išlieka pilnas oficialus VMVT/ŽUDC numeris.
  - **Komanda `visas numeris`** (taip pat `pilnas numeris`, `visi numeriai`): bet kuriuo metu garsiai perskaito visą pilną gyvulio (-ių) numerį (įskaitant atvejus, kai laukiama pasirinkimo tarp kelių panašių gyvulių).
  - **Keli gyvūnai į vieną grupinį gydymą:** galima pasakyti kelis numerius iš karto (`4567 ir 8910`, `4567, 8910`), pridėti papildomą gyvulį komanda `pridėti gyvulį 8910` / `pridėk 8910` arba pasakius tik `pridėti gyvulį` (vedlys paprašo kito numerio ir jį prijungia prie jau pasirinktų).
- **Teisės aktai:** šiame techniniame patogumo etape teisės aktų redakcijos nekeistos; gydymo apskaitos, oficialios pilnos numeracijos ir vaistų nurašymo saugikliai išlaikyti.
- **Testai:** `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai).

### 2026-12-29 — Žodžiais diktuotų skaičių vertimas į skaitmenis ir apsauga nuo gyvulių ištrynimo (sujungta į `main`, atsarginė šaka `backup-main-2026-12-30-pries-skaiciu-ir-dar-apsaugos`)
- **Pakeista (`js/voice-treatment.js?v=20261229-guide5`, `js/voice-input.js?v=20261229-voice4`, `vetas3.html`, `tests/voice-treatment.test.cjs`, `tests/voice-input.test.cjs`):**
  - **Skaičių žodžiai → skaitmenys (tiek vedlyje, tiek diktafone):** lietuviški žodžiai („penki penki“ → `55`, „penkiasdešimt penki šeši septyni“ → `5567`, „39 kablelis aštuoni“ → `39,8`, „penki kablelis nulis penki“ → `5,05`, „du su puse ml“ → `2,5 ml`, „penkiolika ml vienai karvei“ → `15 ml vienai karvei`) paverčiami skaitmenimis tiek gyvulio numeriuose, temperatūroje, kiekiuose, laike, tiek laisvuose laukuose ir diktafone (išlaikant didžiąją `DU` santrumpą ir nebepainiojant „du švirkštai“ su `DU` ketvirčiu).
  - **Apsauga nuo esamų gyvulių ištrynimo („dar“ ir pauzės):**
    - Pasakius vieną žodį `dar` / `pridėk` / `plius` (su pauze prieš numerį), vedlys pereina į pridėjimo laukimą („Pridėk gyvulį.“) ir niekada nebeperrašo pasirinktų gyvulių.
    - Jei formoje jau pasirinktas bent vienas tikras ūkio gyvulys, bet koks naujas pasakytas gyvulio numeris **visada pridedamas** (net jei mikrofonas praleido žodį `dar`), o pašalinis triukšmas be skaitmenų sąrašo neištrina ir neteršia.
    - Pridėta komanda **`nuimk paskutinį`** (nuima tik paskutinį pridėtą gyvulį, kitus palikdama), **`pakeisk [Nr.]`** aiškiam pakeitimui, o viską išvalo tik aiški komanda **`išvalyk`**.
- **Teisės aktai:** šiame techniniame sąsajos etape teisės aktų redakcijos nekeistos; gydymo duomenų ir vaistų nurašymo saugikliai išlaikyti.
- **Testai:** `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; `tests/voice-input.test.cjs` PASS; **54/54** ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai).

### 2026-12-30 — Balso vedlio grupinio gydymo (kelių gyvūnų) atpažinimas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-30-pries-grupinio-balso-pataisos`)
- **Pakeista (`js/voice-treatment.js?v=20261230-guide6`, `js/treatments.js?v=20261230-group1`, `vetas3.html`, `tests/voice-treatment.test.cjs` ir 6 testų `treatments.js` versijos žymos):**
  - **Daugiskaitos būklės, baigtys ir kategorijos:** vedlys atpažįsta „kliniškai sveiki“, „klinikiškai sveiki“, „sveiki / sveikos“, „patenkinami / patenkinamos“, „vidutiniai“, „sunkios“, „įvairios“, „atlikti / atliktos“, „gydomi / gydomos“, „išvežti“ ir t. t.
  - **Tikroji grupės `#t-condition` reikšmė (`resolveConditionValue`):** kai pasirinkti 2+ gyvūnai ir formoje parinktis pasikeičia iš `Kliniškai sveikas` į `Kliniškai sveiki`, vedlys parenka būtent aktyvią sąrašo parinktį (`Kliniškai sveiki`).
  - **Paslėptos temperatūros praleidimas:** grupiniam gydymui vedlys automatiškai praleidžia paslėptą temperatūros lauką (o bandant į jį peršokti praneša „Grupiniam gydymui temperatūra nerašoma.“).
  - **Grupiniai tešmens ketvirčiai (`vetTreatmentFormApi.setUdderQuarters` / `getUdderQuarters`):** įvedus kelis gyvūnus, balsu pasakyti ketvirčiai (pvz., `1 3`) priskiriami visiems pasirinktiems gyvūnams, o ne vieno gyvulio raktui `__single__`.
- **Teisės aktai:** šiame techniniame sąsajos pataisyme teisės aktų redakcijos nekeistos; gydymo duomenų ir vaistų nurašymo saugikliai išlaikyti.
- **Testai:** `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` (įsk. pilną kelių gyvūnų grupinio gydymo testą) PASS; **54/54** ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai).









---

### 2026-12-30 — „Kaskados“ ir vaisto naudojimo ne pagal lapelį (Regl. (ES) 2019/6 ir LT teisės aktai) suvestinė
- **Išsaugotas dokumentas:** [`teisine_baze/Kaskada_ir_ne_pagal_lapeli_Reglamentas_2019_6_ir_LT.md`](teisine_baze/Kaskada_ir_ne_pagal_lapeli_Reglamentas_2019_6_ir_LT.md)
- **Apimtis:** Reglamentas (ES) 2019/6 (106, 107, 113, 115 str. – minimalios išlaukos taisyklės `× 1,5`, `min. 1 d.` prie `0 d.`, ir `7 d. pienui / 28 d. mėsai`, kai nėra nustatytos išlaukos), LR veterinarinių vaistų įstatymas Nr. XIV-1088 (18 str.), VMVT B1-457 (Gydymų žurnalo 12 skilties žyma), VMVT patikrinimo klausimynas KT-2-6-D3 (2 priedo 8 p.) ir VMVT 2026-06-02 praktinis paaiškinimas dėl „kaskados“ (įskaitant 15 d. pranešimą apie nepageidaujamus reiškinius el. paštu `info@vmvt.lt`).
- **Kodo pakeitimai:** šiame žingsnyje atlikta tik teisinės bazės dokumentacija; „Kaskados“ UI/skaičiuoklės įdiegimas gydymų formoje derinamas su naudotoju.
