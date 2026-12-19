# Veterinarinės programėlės kontekstas

Šis failas skirtas bet kuriam dirbtiniam intelektui, kuris tęsia darbą. Perskaityk jį pirmiausia. Pabaigęs darbą, atnaujink skyrius „Padaryta“, „Kas toliau“ ir „Darbo žurnalas“.

## Apie žmogų ir projektą

Vytas yra veterinaras, dirba daugiausia su stambiais gyvuliais. Su broliu kuria internetinę programėlę, veikiančią telefono naršyklėje. Tikslas: sumažinti biurokratiją, kad daugiau laiko liktų gydymui.

Vytas nėra programuotojas. Aiškink paprastai, be žargono, ir prieš darant prielaidą visada paklausk. Po kiekvieno pakeitimo pasakyk, kas pasikeitė ir ką reikia išbandyti. Neskubame.

## Pagrindinės funkcijos

1. Sąskaitų skenavimas: nuskenavus sąskaitą vaistai patenka į užpajamavimo žurnalą.
2. Gydymų įvedimas balsu: gyvulio numeris, kokie vaistai ir kiek panaudota.
3. Gyvulių sąrašas, paimtas iš bendrovės duomenų bazės.

Seka: pirma gyvulių sąrašas, paskui vaistai iš sąskaitų, ir tik tada gydymai.

## Apsauga nuo klaidų

Programėlė niekada nieko nenurašo ir neįrašo pati be patvirtinimo. Kur kažką suprato iš balso ar nuotraukos, pirma parodo, ką suprato, o Vytas patvirtina. Pradžioje bandoma su netikrais įrašais, ne su tikra apskaita.

## Padaryta

### Gyvulių sąrašas

Veikia: failas gyvuliu_sarasas.html nuskaito ŽUDC ataskaitą „Gyvų gyvūnų sąrašas“ (Word, .docx), parodo peržiūrą prieš išsaugant ir saugo sąrašą tik naršyklėje. Gyvuliai be numerio pažymimi geltonai ir neišsaugomi, nes numeris yra atpažinimo raktas. Pasikartojantys numeriai pažymimi raudonai. Yra paieška, atsarginės kopijos atsisiuntimas ir ištrynimo mygtukas. Išbandyta su užmaskuotu pavyzdiniu failu: perskaityti šeši gyvuliai, numeris buvo tik vienam, ir programa elgėsi teisingai.

Principai: amžius skaičiuojamas iš gimimo datos. Nežinomi stulpeliai nenukrenta, o keliauja į papildomus laukus. Kiekvienas įrašas prisimena šaltinį. Nauji įkėlimo būdai (Excel, nuotrauka) yra priedai, ne perdarymas.

### Vaistai (pradėta)

Tame pačiame faile atsirado skirtukai „Gyvuliai“, „Vaistai“ ir „Nustatymai“. Vaistų skirtuką pradėjo kurti kitas DI kitoje paskyroje. Jis veikia taip: Vytas įkelia sąskaitą (nuotrauką arba PDF), dirbtinis intelektas ją perskaito, programėlė parodo peržiūrą, ir tik Vytui patvirtinus eilutės įrašomos į užpajamavimo žurnalą ir likučius.

Patikrinimai peržiūroje: kiekis × kaina = suma kiekvienoje eilutėje, eilučių suma sutampa su sąskaitos suma be PVM, receptiniai vaistai ir antibiotikai turi turėti seriją ir galiojimo datą. Vaisto rūšis (receptinis, antibiotikas, nereceptinis, priemonė) spėjama ir rodoma patvirtinti. Yra skilčių „Likučiai“ ir „Užpajamavimo žurnalas“.

Dirbtinio intelekto raktas įvedamas skiltyje „Nustatymai“ ir saugomas tik Vyto naršyklėje (localStorage). Rakto nėra faile. Rakto niekada nerašyti į failą, GitHub, README ar pokalbį.

Pastaba: šį naują failą kitas DI tik perskaitė, nepaleido. PDF programėlė užtamsinti negali, jis siunčiamas toks, koks yra. Geriau naudoti nuotrauką su užtamsintais pirkėjo ir ūkio duomenimis. GitHub saugykloje gali būti senesnė failo versija be skirtuko „Vaistai“, kol Vytas neįkels naujos.

### Saugykla

GitHub, viešas projektas vvv. Joje yra README, gyvuliu_sarasas.html ir kontekstas.md. Saugyklos puslapių su failų sąrašu kai kurie DI negali atidaryti, todėl duoti reikia Raw nuorodą į šį failą (prasideda raw.githubusercontent.com).

## Svarbios taisyklės

Saugykla vieša, todėl į ją niekada nededame tikrų ūkio duomenų, tikrų gyvulių numerių, Word ataskaitų ar tikrų sąskaitų. Tik kodą ir planą.

Gyvulio numeris yra laisvas tekstas, ne tik LT ir 12 skaičių. Svarbu tik, kad būtų unikalus.

## Teisės aktų reikalavimai

Šaltinis: Valstybinės maisto ir veterinarijos tarnybos įsakymas Nr. B1-457 „Dėl reikalavimų veterinarijos paslaugų teikėjams patvirtinimo“, suvestinė redakcija nuo 2024-11-14. Žurnalų formos yra jo prieduose 1–3, pildymo tvarka 4 priede.

### Vaistų apskaitos žurnalas (2 priedas)

Skiltys tokia tvarka: 1 gavimo data, 2 dokumentas, pagal kurį gautas vaistas (pavadinimas, numeris, data), 3 gautas kiekis, 4 tinkamumo naudoti laikas, 5 serija, 6 sunaudotas kiekis, 7 likutis.

Pildymo tvarka:
- Kiekvienam vaistui skiriamas atskiras žurnalo puslapis. Viršuje rašomas vaisto pavadinimas ir mato vienetas (g, kg, ml, l arba ampulė, jei ji sunaudojama iš karto).
- Gavus vaistų, duomenys registruojami nedelsiant.
- 6 skiltyje rašomas per mėnesį sunaudotas kiekis, remiantis gydomų gyvūnų registracijos žurnalu. Pasibaigus mėnesiui, ši skiltis užpildoma ne vėliau kaip per 3 dienas.
- 7 skiltyje rašomas likutis mėnesio pabaigoje.
- Psichotropiniai preparatai registruojami šiame žurnale. Narkotiniai preparatai registruojami atskirame narkotinių preparatų žurnale, jų čia nededame.
- Galima pridėti papildomų skilčių patogumui.

Bendra:
- Žurnalai gali būti pildomi kompiuteriu. Tada kiekvieno mėnesio apskaitos duomenys turi būti išsaugomi PDF formatu atskirame aplanke.
- Vaistų žurnalas saugomas ne trumpiau kaip 5 metus nuo paskutinio įrašo. Gydomų gyvūnų žurnalas saugomas ne trumpiau kaip 3 metus.
- Vaistų žurnalo galima nepildyti, jei kitoje apskaitos sistemoje fiksuojamas įsigijimas ir sunaudojimas pagal tuos pačius punktus (20–26).

### Gydomų gyvūnų registracijos žurnalas (1 priedas)

Skiltys: 1 eilės numeris (kasmet pradedama iš naujo), 2 data, 3 laikytojo duomenys, 4 rūšis ir lytis, 5 amžius, 6 ženklinimo numeris (neženklintiems tvarto, sekcijos ar gardo numeris), 7 pirmųjų ligos požymių data, 8 sveikatos būklė, 9 tyrimai ir rezultatai, 10 diagnozė, 11 gydymas (vaistas, dozė, dažnumas, kursas), 12 laikotarpis, kai draudžiama skersti ir naudoti produktus maistui, 13 ligos baigtis, 14 gydytojo vardas, pavardė, parašas.

### Antimikrobinių vaistų ataskaita

Kasmet iki vasario 1 d. teikiami duomenys apie paskirtus ir sunaudotus antimikrobinius vaistus (reikalavimų 46–48 punktai). Receptus kol kas paliekame valstybinėje sistemoje (VVAIS).

## Kas toliau

1. Pridėti vaistų žurnalo skiltis „Sunaudotas kiekis per mėnesį“ ir „Likutis mėnesio pabaigoje“ pagal 2 priedą. Pirmos penkios skiltys jau yra. Atviras klausimas: kol nėra gydymų dalies, sunaudotą kiekį Vytas suvestų ranka kas mėnesį ar skiltis liktų tuščia, kol bus gydymai. Vytas dar nenusprendė, paklausk jo.
2. Vaistų žurnalą rodyti atskirai kiekvienam vaistui, su mato vienetu viršuje, kaip reikalauja 2 priedas.
3. Mėnesio žurnalo išsaugojimas PDF formatu.
4. Skaitytuvas turi perskaityti bet kokio formato sąskaitą. Vaistai saugomi su partijos numeriu ir galiojimo data, kiekiai su trimis skaičiais po kablelio, likutis negali nukristi žemiau nulio, kiekvienas įrašas turi unikalų operacijos numerį, kad nebūtų dvigubo įrašo.
5. Gydymai balsu, iš kurių pildosi gydomų gyvūnų žurnalas ir sunaudotas vaistų kiekis.
6. Ataskaitos ir žurnalas: kiekviena ataskaita yra atskiras šablonas, kad pasikeitus formai nereikėtų perkelti rankomis. Prieš kuriant Vytas atsiųs tikrą šabloną.
7. Vėlesni etapai: anamnezės, dirbtinio intelekto antra nuomonė, žinių biblioteka.

## Darbo žurnalas

Čia kiekvienas DI trumpai įrašo, ką padarė ir kurią datą.

- 2026-12-19: sukurta saugykla vvv, įkeltas gyvuliu_sarasas.html, parašytas šis failas.
- 2026-12-20: perskaitytas naujas failas su skirtuku „Vaistai“ (kodas peržiūrėtas, nepaleistas), perskaitytas VMVT įsakymas B1-457, į šį failą įrašyti žurnalų reikalavimai. Kodas nekeistas.
