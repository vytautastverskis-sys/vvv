Veterinarinės programėlės kontekstas
Šis failas skirtas bet kuriam dirbtiniam intelektui, kuris tęsia darbą. Perskaityk jį pirmiausia. Pabaigęs darbą, atnaujink skyrių „Padaryta“ ir „Kas toliau“.
Apie žmogų ir projektą
Vytas yra veterinaras, dirba daugiausia su stambiais gyvuliais. Su broliu kuria internetinę programėlę, veikiančią telefono naršyklėje. Tikslas: sumažinti biurokratiją, kad daugiau laiko liktų gydymui.
Vytas nėra programuotojas. Aiškink paprastai, be žargono, ir prieš darant prielaidą visada paklausk. Po kiekvieno pakeitimo pasakyk, kas pasikeitė ir ką reikia išbandyti. Neskubame.
Pagrindinės funkcijos
1.  Sąskaitų skenavimas: nuskenavus sąskaitą vaistai patenka į užpajamavimo žurnalą.
2.  Gydymų įvedimas balsu: gyvulio numeris, kokie vaistai ir kiek panaudota.
3.  Gyvulių sąrašas, paimtas iš bendrovės duomenų bazės.
Seka: pirma gyvulių sąrašas, paskui vaistai iš sąskaitų, ir tik tada gydymai.
Apsauga nuo klaidų
Programėlė niekada nieko nenurašo ir neįrašo pati be patvirtinimo. Kur kažką suprato iš balso ar nuotraukos, pirma parodo, ką suprato, o Vytas patvirtina. Pradžioje bandoma su netikrais įrašais, ne su tikra apskaita.
Padaryta
Gyvulių sąrašo dalis veikia: failas gyvuliu_sarasas.html nuskaito ŽUDC ataskaitą „Gyvų gyvūnų sąrašas“ (Word, .docx), parodo peržiūrą prieš išsaugant ir saugo sąrašą tik naršyklėje. Gyvuliai be numerio pažymimi geltonai ir neišsaugomi, nes numeris yra atpažinimo raktas. Pasikartojantys numeriai pažymimi raudonai. Yra paieška, atsarginės kopijos atsisiuntimas ir ištrynimo mygtukas. Išbandyta su užmaskuotu pavyzdiniu failu: perskaityti šeši gyvuliai, numeris buvo tik vienam, ir programa elgėsi teisingai.
Principai: amžius skaičiuojamas iš gimimo datos. Nežinomi stulpeliai nenukrenta, o keliauja į papildomus laukus. Kiekvienas įrašas prisimena šaltinį. Nauji įkėlimo būdai (Excel, nuotrauka) yra priedai, ne perdarymas.
Saugykla: GitHub, viešas projektas vvv. Joje yra README ir gyvuliu_sarasas.html.
Svarbios taisyklės
Saugykla vieša, todėl į ją niekada nededame tikrų ūkio duomenų, tikrų gyvulių numerių ar Word ataskaitų. Tik kodą ir planą.
Gyvulio numeris yra laisvas tekstas, ne tik LT ir 12 skaičių. Svarbu tik, kad būtų unikalus.
Kas toliau
1.  Vaistai iš sąskaitų: skaitytuvas turi perskaityti bet kokio formato sąskaitą, rodyti, ką suprato, tikrinti sumas, o Vytas patvirtina. Receptiniai vaistai ir antibiotikai visada turi turėti seriją. Vaistai saugomi su partijos numeriu ir galiojimo data, kiekiai su trimis skaičiais po kablelio, likutis negali nukristi žemiau nulio, kiekvienas įrašas turi unikalų operacijos numerį, kad nebūtų dvigubo įrašo.
2.  Gydymai balsu.
3.  Ataskaitos ir žurnalas: kiekviena ataskaita yra atskiras šablonas, kad pasikeitus formai nereikėtų perkelti rankomis. Prieš kuriant Vytas atsiųs tikrą šabloną.
4.  Vėlesni etapai: anamnezės, dirbtinio intelekto antra nuomonė, žinių biblioteka.
Darbo žurnalas
Čia kiekvienas DI trumpai įrašo, ką padarė ir kurią datą.
• 2026-12-19: sukurta saugykla vvv, įkeltas gyvuliu_sarasas.html, parašytas šis failas.
