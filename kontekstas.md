
Veterinarinės programėlės kontekstas

Šis failas skirtas bet kuriam dirbtiniam intelektui, kuris tęsia darbą. Perskaityk jį pirmiausia. Pabaigęs darbą, atnaujink skyrius „Padaryta“, „Kas toliau“ ir „Darbo žurnalas“.

Apie žmogų ir projektą

Vytas yra veterinaras, dirba daugiausia su stambiais gyvuliais (galvijais). Su broliu kuria internetinę programėlę (vetas3.html / gyvuliu_sarasas.html), veikiančią telefono ir kompiuterio naršyklėje. Tikslas: sumažinti biurokratiją, kad daugiau laiko liktų gydymui.
Vytas nėra programuotojas. Aiškink paprastai, be žargono, ir prieš darant prielaidą visada paklausk. Po kiekvieno pakeitimo pasakyk, kas pasikeitė ir ką reikia išbandyti. Neskubame.
Pastaba dėl failo dydžio ir architektūros: Nesiųsti milžiniškų vidinių bibliotekų (pvz., JSZip teksto) viename atsakyme, nes atsakymas gali nutrūkti. JSZip užkraunama dinamiškai iš https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js. Kadangi programėlės failas jau viršija ~900–1100 eilučių, didesnius pakeitimus reikia daryti po vieną funkciją arba pateikti tiksliais kodo fragmentais („Rask... Pakeisk į...“), arba išskaidyti programėlę į atskirus .js failus tame pačiame aplanke (vaistai.js, gydymai.js, narkotiniai.js).

Pagrindinės funkcijos

1. Sąskaitų skenavimas per DI: nuskenavus sąskaitą vaistai patenka į užpajamavimo žurnalą ir likučius.
2. Kelių ūkių ir dviejų tipų sandėlių (Veterinaro / Ūkio) apskaita.
3. Gyvulių sąrašas, paimtas iš ŽUDC Word (.docx) ataskaitos.
4. Gydymų įvedimas (tekstu ir vėliau balsu) pagal VMVT B1-457 1 priedą su vaistų nurašymu tik po patvirtinimo.
5. Narkotinių vaistų apskaitos žurnalas (SAM V-753 / V-1099 1 priedas) su privalomu patvirtinimu prieš nurašant ir redaguojamomis mėnesio / ketvirčio ataskaitomis.
6. Biocidų apskaitos žurnalas (VMVT B1-457 3 priedas) su panaudojimo vieta, kiekiu, likučiu ir spausdinimu.
Seka: pirma gyvulių sąrašas ir ūkiai, paskui vaistai iš sąskaitų, tada gydymai ir specialūs žurnalai (narkotiniai, biocidai, ataskaitos).

Apsauga nuo klaidų

Programėlė niekada nieko nenurašo ir neįrašo pati be patvirtinimo. Kur kažką suprato iš balso ar nuotraukos, arba prieš nurašant vaistus gydyme, narkotinių vaistų žurnale ar biocidų panaudojimo įraše – pirma parodo duomenis, o Vytas patvirtina varnele ir mygtuku. Sąskaitoje DI nuskaitytas tiekėjas tėra pasiūlymas, todėl prieš užpajamuojant reikia pasirinkti katalogo kortelę; naują kortelę galima sukurti toje pačioje peržiūroje. Pradžioje bandoma su netikrais įrašais, ne su tikra apskaita.

Padaryta


1. Keli ūkiai ir dviejų tipų sandėliai (padaryta)

Programėlė pritaikyta darbui su keliais aptarnaujamais ūkiais:
• Puslapio viršuje yra pasirinkimas „Aktyvus ūkis / sandėlis“ (galima pasirinkti „Mano (veterinaro) sandėlis“ arba konkretų ūkį).
• Ūkiai sukuriami automatiškai įkėlus ŽUDC Word ataskaitą (pagal valdos numerį ir laikytoją), o skiltyje „Ūkiai ir nustatymai“ juos galima pridėti ir ranka (pvz., jei pirma atėjo sąskaita). Skirtingų ūkių gyvuliai niekada nesusimaišo.
• Dviejų tipų sandėlių logika:
	• Mano (veterinaro) sandėlis (vet): bendras veterinaro krepšys – iš jo vaistus galima nurašyti bet kurio ūkio gyvuliams.
	• Konkretaus ūkio sandėlis (f_...): ūkio vardu pirkti vaistai – iš jo vaistus galima nurašyti tik to paties ūkio gyvuliams (apsauga, kad svetimo ūkio vaistų net neleistų pasirinkti).

2. Gyvulių sąrašas (padaryta)

Skirtukas „Gyvuliai“: failas vetas3.html (anksčiau gyvuliu_sarasas.html) nuskaito ŽUDC ataskaitą „Gyvų gyvūnų sąrašas“ (Word, .docx), parodo peržiūrą prieš išsaugant ir saugo sąrašą tik naršyklėje (localStorage). Gyvuliai be numerio pažymimi geltonai ir neišsaugomi, nes numeris yra atpažinimo raktas. Pasikartojantys numeriai pažymimi raudonai. Yra paieška, filtravimas pagal ūkį, amžiaus skaičiavimas mėnesiais iš gimimo datos, atsarginės kopijos atsisiuntimas (.json) ir ištrynimo mygtukas.

3. Vaistai, 19 rūšių ir kortelės (padaryta)

Skirtukas „Vaistai“:
• Sąskaitų skaitymas per DI: Vytas įkelia sąskaitą (nuotrauką su galimybe užtamsinti pirkėjo/pardavėjo rekvizitus arba PDF), DI (claude-sonnet-5-5) ją perskaito, programėlė parodo redaguojamą peržiūrą su pasirinkimu, kuriam sandėliui (Mano veterinaro ar konkretaus ūkio) priskirti prekes.
• Patikrinimai peržiūroje: sąskaitos numeris privalomas; tas pats tiekėjas ir sąskaitos numeris blokuojamas kaip dublikatas; tokios pačios prekės leidžiamos, jei sąskaitos numeris skiriasi. Taip pat tikrinama kiekis × kaina = suma kiekvienoje eilutėje, eilučių suma sutampa su sąskaitos suma be PVM, privaloma serija ir galiojimo data griežtai apskaitomiems vaistams (antibiotikas, vakcina, psichotropinis, narkotinis, hormoninis, antiparazitinis (receptinis), receptinis). Rūšys įsimenamos kataloge (catalog), kad kitą kartą nereikėtų rinktis iš naujo.
• 19 rūšių sąrašas ir DI apmokymas: DI užklausa papildyta aiškiais stambių gyvulių preparatų ir ūkio prekių pavyzdžiais šioms 19 rūšių:
	• Receptiniai vaistai: antibiotikas, vakcina, psichotropinis (pvz., diazepamas, midazolamas, fenobarbitalis), hormoninis, antiparazitinis (receptinis) (maistiniams galvijams), receptinis.
	• Narkotiniai vaistai: narkotinis (pvz., ketaminas, butorfanolis, fentanilis, metadonas).
	• Nereceptiniai vaistai: antiparazitinis (nereceptinis), nereceptinis.
	• Biocidai: dezinfekcinis / biocidas, rodenticidas (nuo graužikų), insekticidas (nuo vabzdžių).
	• Ūkio ir darbo priemonės: papildas / mineralai, nagų priežiūra, reprodukcija / sėklinimas, diagnostika / testai, ženklinimas, priemonė, įranga / instrumentas.
• Atskiros kortelės (filtrai) su įrašų skaičiais: Likučiuose, Užpajamavimo žurnale ir Žurnale pagal vaistą įdiegtos 6 kortelės:
	1. Visi
	2. Receptiniai vaistai (įskaitant psichotropinius – nes pagal įstatymą jie vedami tame pačiame žurnale)
	3. Nereceptiniai
	4. Narkotiniai (visiškai atskirai, nes jiems būtinas atskiras sunumeruotas, antspauduotas ir parašu patvirtintas žurnalas)
	5. Biocidai (VMVT 3 priedo apskaitai)
	6. Ūkio ir darbo priemonės

3.1. Tiekėjų katalogas ir sąskaitų susiejimas (padaryta)

Skiltyje „Ūkiai ir nustatymai“ yra tiekėjų sąrašas. Kiekvienoje kortelėje privalomi įmonės pavadinimas ir įmonės kodas; PVM kodas, adresas, telefonas, el. paštas, kontaktinis asmuo ir pastabos neprivalomi. Korteles galima kurti ir redaguoti, jos neištrinamos, kad istorinės sąskaitos neprarastų tiekėjo nuorodos. Sąskaitos peržiūroje tiekėjas pasirenkamas iš katalogo; DI nuskaitytas pavadinimas ir įmonės kodas rodomi tik kaip pasiūlymas. Jei kortelės nėra, ją galima sukurti toje pačioje peržiūroje, o nauja kortelė iškart pasirenkama. Atskiro papildomo patvirtinimo žingsnio nėra – sąskaitą patvirtina esamas bendras peržiūros žymimasis langelis ir įrašymo veiksmas. Dublikatas tikrinamas pagal tiekėjo ID ir normalizuotą sąskaitos numerį, išlaikant suderinamumą su senais įrašais, kuriuose saugomas tik tiekėjo pavadinimas. Sąskaitų tiekėjai eksportuojami JSON atsarginėje kopijoje.

4. PDF išsaugojimas ir spausdinimas (padaryta)

Visuose žurnaluose („Užpajamavimo žurnalas“, „Žurnalas pagal vaistą“, „Gydomų gyvūnų registracijos žurnalas“, „Narkotinių vaistų apskaitos žurnalas“, „Biocidinių produktų apskaitos žurnalas“) veikia spausdinimas ir išsaugojimas PDF formatu tame pačiame lange (@media print, be blokuojamų window.open langų):
• Galima pasirinkti vieną ataskaitos mėnesį (palikus antrą laukelį tuščią) arba bet kokį laikotarpį tarp dviejų mėnesių (pvz., 2 mėn., 1 m., 2 m.).
• „Žurnale pagal vaistą“ likutis iš ankstesnių mėnesių automatiškai perkeliamas į laikotarpio pradžią, o kiekvienas vaistas pradedamas nuo naujo puslapio (pagal VMVT 2 priedą).
• Galima pasirinkti spausdinti kiekvieną kortelę atskirai arba sujungti Receptinius (su psichotropiniais) + Nereceptinius į vieną bendrą VMVT 2 priedo žurnalą.

5. Gydymų žurnalas ir vaistų nurašymas (padaryta)

Skirtukas „Gydymai“ (pagal VMVT įsakymo B1-457 1 priedą):
• Įvedamas gydymas konkrečiam ūkiui su visomis 14 įstatymo skilčių (automatinis eilės numeris per metus ūkyje, gyvulio parinkimas iš ūkio sąrašo su automatiniu rūšies, lyties ir amžiaus užpildymu, ligos požymių data, būklė, tyrimai, diagnozė, išlauka, baigtis, gydytojas).
• Prie gydymo galima pridėti vieną ar kelis vaistus tik iš to ūkio sandėlio arba iš Mano (veterinaro) sandėlio.
• Patvirtinimas ir automatinis nurašymas: prieš išsaugant rodoma peržiūra; tik Vytui patvirtinus, paprasti vaistai atimami iš likučių ir automatiškai užpildo Vaistų apskaitos žurnalo 6 skiltį („Sunaudotas kiekis per mėnesį“) bei perskaičiuoja likutį mėnesio pabaigoje, o narkotiniai vaistai nukreipiami į skirtuko „Narkotiniai“ patvirtinimo eilę.
• Dvigubas atvaizdavimas be dvigubo vedimo: gydymų žurnalą galima perjungti tarp „pasirinkto ūkio gydymų žurnalo“ (visi to ūkio gyvulių gydymai) ir „Mano (veterinaro) gydymų žurnalo“ (visi gydymai, kuriuose naudoti veterinaro vaistai), taip pat išsisaugoti PDF.

6. Narkotinių vaistų apskaitos žurnalas (SAM V-753 / V-1099 1 priedas) (paruošta / sujungta per Copilot į vetas3.html)

Skirtukas „Narkotiniai“:
• Patvirtinimo eilė prieš nurašant: narkotiniai vaistai iš patvirtintų gydymų patenka į laukiančių nurašymų lentelę (su skaičiuku viršutiniame meniu), kur Vytas gali pakoreguoti kiekį, patvirtinti nurašymą arba atmesti.
• 11 tikslių oficialios formos skilčių: gavimo data, tiekėjas, dokumentas, gautas kiekis, tinkamumo laikas, serija, sunaudojimo data, sunaudotas kiekis, gyvūno reg. Nr. Gydymų žurnale, likutis, gydytojas.
• Korekciniai įrašai: įrašai netrinami (audito atsekamumas), klaidoms ar sudužusioms ampulėms fiksuoti sukurtas korekcinio įrašo mechanizmas su priežastimi.
• Automatiniai priminimai ir redaguojamos PDF ataskaitos: programėlė pati primena apie mėnesio faktinio likučio sutikrinimą ir ketvirčio apyvartos ataskaitą VVKT/VMVT (2 priedas); prieš spausdinant PDF lentelę galima redaguoti ranka, o išvestyje pridedama puslapių numeracija, parašo ir antspaudo eilutės.

7. Pagaminimo data ir biocidų apskaitos žurnalas (įdiegta)

• Sąskaitos DI užklausa papildyta pasirenkama pagaminimo data. Jei data aiškiai matoma, ją galima patikrinti ar pataisyti peržiūros lentelėje; jei nėra – palikti tuščią. Duomenys saugomi prie partijos ir gavimo įrašo visų rūšių preparatams.
• Jei vienodo pavadinimo, serijos ir galiojimo preparatų pagaminimo datos skiriasi, jos laikomos atskiromis partijomis, kad data ir likučiai nesusimaišytų.
• Pridėtas atskiras skirtukas „Biocidų žurnalas“: galima pasirinkti sandėlį ir biocido partiją, įvesti panaudojimo datą, paskirtį/vietą, darbų apimtį, sunaudotą kiekį ir asmenį. Prieš įrašymą privalomas patvirtinimas; tik tada kiekis nurašomas iš likučio.
• Žurnale rodomi pirkimo ir panaudojimo įrašai pagal produktą. Spausdinamame 12 skilčių išraše yra pirkimo pagaminimo data, likutis po panaudojimo ir vieta parašui. Biocidų ir kitų vaistų duomenys lieka esamoje atsarginės kopijos saugykloje.
• Jei biocidas buvo nurašytas per seną gydymo formą, žurnalas įtraukia gydymo įrašo nuorodą ir aiškiai perspėja, kad paskirtį bei vietą reikia patikrinti; jų nespėlioja.
• Bandymas atliktas tik su laikinais TEST duomenimis; jie pašalinti, tikrieji naršyklės duomenys atkurti. Patikrintas pagaminimo datos išsaugojimas, biocido kiekio nurašymas, žurnalo atvaizdavimas ir spausdinimo išrašo sudarymas.

Saugykla ir saugumas

GitHub, viešas projektas vvv (README, vetas3.html, kontekstas.md). Duodant nuorodą kitiems DI naudoti Raw nuorodą (raw.githubusercontent.com).
Dirbtinio intelekto raktas ir gydytojo vardas įvedami skiltyje „Ūkiai ir nustatymai“ ir saugomi tik Vyto naršyklėje (localStorage). Rakto ir tikrų ūkio/gyvulių/sąskaitų duomenų niekada nekelti į GitHub.

Svarbios taisyklės

• Saugykla vieša: į ją nekeliame tikrų ūkio duomenų, tikrų gyvulių numerių, Word ataskaitų ar tikrų sąskaitų. Tik kodą ir planą.
• Gyvulio numeris yra laisvas tekstas (ne tik LT ir 12 skaičių), unikalus konkrečiame ūkyje (farm_id::number).

Teisės aktų reikalavimai (patikrinta e-TAR / e-Seimas / VMVT)

1. VMVT įsakymas Nr. B1-457 „Dėl reikalavimų veterinarijos paslaugų teikėjams patvirtinimo“ (suvestinė redakcija):
	• 1 priedas – Gydomų gyvūnų registracijos žurnalas (14 skilčių, saugomas 3 metus / 36 mėn.).
	• 2 priedas – Veterinarinių vaistų apskaitos žurnalas (7 skiltys, kiekvienam vaistui atskiras puslapis su mato vienetu viršuje, sunaudotas kiekis per mėnesį suvedamas ne vėliau kaip per 3 darbo dienas pasibaigus mėnesiui, mėnesio duomenys išsaugomi PDF formatu ir saugomi ne trumpiau kaip 5 metus). Psichotropiniai vaistiniai preparatai (pvz., diazepamas, midazolamas, fenobarbitalis) registruojami šiame bendrame žurnale.
	• 3 priedas – Biocidinių produktų apskaitos žurnalas (atskiras žurnalas dezinfekantams, rodenticidams nuo žiurkių, insekticidams).
	• 6 priedas – Metinė antimikrobinių vaistų ataskaita (kasmet iki vasario 1 d. teikiama VMVT Excel .xlsx formatu el. paštu vaistuataskaitos@vmvt.lt).
2. SAM įsakymas Nr. V-753 ir 2026-12-01 įsakymas Nr. V-1099 (įsigalioja nuo 2027-01-01, o atnaujintos priedų formos – nuo 2027-03-01):
	• Narkotiniai vaistiniai preparatai (pvz., ketaminas, butorfanolis, fentanilis, metadonas) registruojami visiškai atskirame Narkotinių vaistinių preparatų (ir narkotinių veterinarinių vaistų) apskaitos žurnale (1 priedas), kurio puslapiai sunumeruoti, patvirtinti antspaudu ir atsakingo veterinarijos gydytojo parašu.
	• Tikslios 11 skilčių (1 priedas):
		1. Gavimo data
		2. Tiekėjo pavadinimas
		3. Dokumento pavadinimas, numeris, data
		4. Gautas kiekis
		5. Tinkamumo vartoti laikas
		6. Serija
		7. Sunaudojimo data
		8. Sunaudotas kiekis
		9. Gyvūno registracijos numeris Gydomų gyvūnų registracijos žurnale
		10. Likutis
		11. Veterinarijos gydytojo vardas, pavardė, parašas
	• Kas mėnesį (paskutinę mėnesio dieną) atliekamas faktinis narkotinių ir psichotropinių vaistų likučių sutikrinimas.
	• Kas ketvirtį (iki kito mėnesio 15 d.) VVKT ir VMVT teikiama II sąrašo narkotinių ir psichotropinių medžiagų apyvartos ataskaita (2 priedas).

Kas toliau

1. Likusi patikra po izoliuoto bandymo: kai bus tinkama galimybė, patikrinti faktinį „Išsaugoti PDF / Spausdinti“ rezultatą ir sąskaitos DI skaitymą su užtamsinta bandomąja sąskaita bei API raktu. Sintetinių duomenų bandymas atliktas 2026-12-20: gyvulių DOCX importas / pakartotinis importas, ūkių ir nustatymų laukai, vaistų likučiai ir filtrai, gydymų įrašymas, narkotinių patvirtinimas / atmetimas / korekcija, biocidų sunaudojimas, žurnalai, mėnesio ir ketvirčio ataskaitų turinys bei JSON atsarginės kopijos eksportas. Tikri duomenys nenaudoti; spausdinimo lango ir DI sąskaitos skaitymo patikra dar neatlikta.
2. Atsarginės kopijos įkėlimo (atkūrimo) mygtukas skiltyje „Ūkiai ir nustatymai“, kad iš .json failo būtų galima atkurti visus duomenis (įskaitant narkotinius duomenis ir tiekėjų katalogą) kitame įrenginyje ar naršyklėje.
3. Gydymų įvedimas balsu: diktuojant gydymą balsu tvarte, DI pagal paskutinius 4–5 gyvulio skaitmenis arba vardą susieja gyvulį su to ūkio sąrašu, užpildo diagnozę, vaistus ir dozes, parodo peržiūrai, o Vytas patvirtina.
4. Aktyvių išlaukų skydelis („Šiandien galiojančios išlaukos“): Gydymų skiltyje pridėti greitą sąrašą pienui ir mėsai (pagal vaisto išlaukos dienas), kad ūkininkas / melžėjos matytų, kurių gyvulių pieną atskirti.
5. Atidaryto flakono kontrolė: prie likučių partijos pridėti galimybę pažymėti „Atidaryta [data]“ ir sekti 28 dienų (ar kitą nurodytą) galiojimą po pradūrimo VMVT patikroms.
6. Metinės antimikrobinių vaistų ataskaitos (B1-457 6 priedas) suvestinė iki vasario 1 d.
7. Ateities idėja iš Ababu palyginimo: sukurti atskirą ilgalaikį gyvulio sveikatos atvejį / problemą (įtariama, aktyvi, ilgalaikė, uždaryta), susieti su ja diagnozes, tyrimus ir gydymus bei priminti apie pakartotinį apsilankymą. Tai būtų papildomas klinikinės istorijos sluoksnis, nepakeičiantis oficialaus B1-457 gydymų žurnalo.
7.1. Ataskaitų logika: skirtingų to paties preparato partijų likučiai ir sunaudojimas spausdinimuose bei lentelėse skaičiuojami atskirai pagal konkrečią partiją / batch ID. Partijos eilutėse nenaudoti bendro vaisto likučio. Pataisyta 2026-12-20: užpajamavimo ir vaisto žurnalų lentelėse bei PDF pasirinktą laikotarpį skaičiuojama kiekvienai partijai atskirai, su serija, tinkamumo data ir likučiu mėnesio pabaigoje.
8. Patikimumo patikra po OpenVPM palyginimo: narkotinio nurašymo patvirtinimas jau iš naujo patikrina, ar laukiamas įrašas dar yra sąraše, o gydymo patvirtinimas tikrina, ar juodraštis dar egzistuoja. Šių veiksmų apsaugos nedubliuoti; prieš dedant bendrą pakartotinių įrašų apsaugą pirmiausia patikrinti kitus įrašymo kelius. Liudytojo lauką atliekų nurašymams svarstyti tik patikrinus Lietuvos oficialius reikalavimus.
9. Ateities idėja iš OpenVPM palyginimo: gyvulių svorio istorija ir veterinaro patvirtinamas dozės skaičiavimas pagal konkretaus preparato oficialų dozavimą. Skaičiavimas turi rodyti naudotą svorį ir formulę, o į gydymą įrašomas tik po žmogaus peržiūros ir patvirtinimo.
10. Failų išskaidymas (jei failas toliau augs): prieš pridedant sudėtingas naujas funkcijas, išskaidyti vetas3.html į atskirus .js failus (vaistai.js, gydymai.js, narkotiniai.js), kad kodo redagavimas būtų greitas ir nepasiektų atsakymo ilgio ribos.

Darbo žurnalas

• 2026-12-19: sukurta saugykla vvv, įkeltas gyvuliu_sarasas.html, parašytas šis failas.
• 2026-12-20 (rytas): perskaitytas failas su skirtuku „Vaistai“, perskaitytas VMVT įsakymas B1-457, į šį failą įrašyti žurnalų reikalavimai.
• 2026-12-20 (diena):
	• JSZip pakeistas į išorinį užkrovimą iš cdnjs.cloudflare.com, sutvarkyti tiesioginiai mygtukų paspaudimai.
	• Pridėtas PDF išsaugojimas / spausdinimas tame pačiame lange (@media print) su vieno mėnesio arba laikotarpio (nuo–iki) pasirinkimu tiek „Žurnalui pagal vaistą“, tiek „Užpajamavimo žurnalui“.
	• Pridėta 19 vaistų ir ūkio prekių rūšių, atnaujintas DI užklausos tekstas su stambių gyvulių preparatų pavyzdžiais ir griežta serijos/galiojimo patikra.
	• Sukurtos atskiros kortelės (filtrai) su įrašų skaičiais: Visi, Receptiniai vaistai (su psichotropiniais), Nereceptiniai, Narkotiniai (atskirai pagal SAM V-753 / V-1099), Biocidai, Ūkio ir darbo priemonės, bei galimybė spausdinti kiekvieną atskirai arba sujungus receptinius su nereceptiniais.
	• Įdiegta kelių ūkių ir dviejų tipų sandėlių sistema (Mano (veterinaro) sandėlis – bendras visiems ūkiams; Konkretaus ūkio sandėlis – tik tam ūkiui).
	• Sukurtas skirtukas „Gydymai“ (VMVT B1-457 1 priedas) su patvirtinimu prieš nurašant vaistus, automatiniu vaistų žurnalo 6 skilties („Sunaudota per mėnesį“) užpildymu, dvigubu rodymu (ūkio / veterinaro) ir PDF spausdinimu.
• 2026-12-20 (vakaras): pagal SAM įsakymus Nr. V-753 ir V-1099 (11 skilčių) paruoštas skirtukas „Narkotiniai“ su laukiančių nurašymų patvirtinimo eile, korekciniais įrašais, automatiniais mėnesio/ketvirčio priminimais ir redaguojamomis PDF ataskaitomis; fragmentai perduoti sujungimui į vetas3.html
• 2026-12-20: sąskaitos peržiūroje pridėtas pasirenkamas pagaminimo datos laukas visų preparatų partijoms. Atnaujintas skirtukas „Biocidų žurnalas“ su patvirtinamu panaudojimu, likučio nurašymu ir spausdinamu 12 skilčių išrašu. Patikrinta naršyklėje su laikinais testiniais duomenimis; po bandymo duomenys atkurti.
• 2026-12-20: į „Kas toliau“ įrašyta iš Ababu palyginimo kilusi būsima idėja: gyvulio ilgalaikė sveikatos problema, su ja susieti gydymai / tyrimai ir pakartotinio apsilankymo priminimas. Idėja dar neįgyvendinta ir nekeičia oficialaus gydymų žurnalo.
• 2026-12-20: išanalizuotas OpenVPM. Į „Kas toliau“ įrašytos būsimos idėjos: apsauga nuo dubliuotų atsargų / narkotinių vaistų veiksmų, galimas liudytojo laukas (tik patikrinus Lietuvos oficialius šaltinius) ir svoriu pagrįstas, veterinaro patvirtinamas dozės skaičiavimas.
• 2026-12-20: peržiūrėtas narkotinių vaistų pakartotinio įrašo kelias. Gydymo patvirtinimas stabdomas, jei juodraštis jau panaudotas; narkotinio nurašymo patvirtinimas tikrina, ar laukiamas įrašas dar yra, o sėkmingai patvirtinus jį pašalina. Programos kodas nekeistas, nes šiame kelyje pagrindinė apsauga jau yra.
• 2026-12-20: izoliuotoje naršyklės kilmėje atlikta plati patikra su vien išgalvotais duomenimis. Patikrinti DOCX gyvulių importas ir atnaujinimas, įrašų validacija, atsargų nurašymai, narkotinių patvirtinimas / atmetimas / korekcija, biocidų žurnalas, vaistų ir gydymų žurnalai, mėnesio / ketvirčio ataskaitų duomenys ir JSON eksporto turinys. Bandymo metu JavaScript vykdymo klaidų nebuvo; tikras sąskaitos DI skaitymas ir OS spausdinimo / PDF langas nebandyti. Programos kodas nekeistas.
• 2026-12-20: pridėtas [Paleisti_Veterinarine_programa.bat](</E:/New folder/Paleisti_Veterinarine_programa.bat>) paleidimo failas. Jis patikrina Edge, tada Chrome ir atidaro vetas3.html atskirame naršyklės lange, todėl nebūtina ieškoti HTML failo tarp PDF kortelių ar paleisti serverį.
• 2026-12-20: sutvarkytas sąskaitos DI atsakymo parsinimas. Jei modelis grąžina JSON su Markdown/paaiškinimais arba pirmas bandymas turi sintaksės klaidą, programa dabar iškelia JSON objektą iš atsakymo ir, nesant skliaustų derinio, vieną kartą prašo grąžinti taisytą JSON. Klaida ankstesniame bandyme buvo „Nepavyko suprasti atsakymo.“; pirmasis programos pilnas testas po pataisos baigėsi be JavaScript klaidų.
• 2026-12-21: sutvarkytas vaistų užpajamavimo žurnalo spausdinimas. `uzprint` cikle buvo naudojamas neapibrėžtas `ow`, todėl spausdinimas nutrūkdavo prieš `window.print()`. Dabar savininko / sandėlio ID paimamas iš kiekvieno judėjimo įrašo; patikrinta, kad PDF/spausdinimo turinys sugeneruojamas su tiekėjo, sąskaitos, serijos ir likučio laukais. Bandymas atliktas su sintetiniais duomenimis, jie išvalyti.
• 2026-12-21: sąskaitų peržiūroje sąskaitos numeris tapo privalomas; identiškas tiekėjas + numeris nebeleidžiamas patvirtinti, o tų pačių prekių įrašymas su kitu sąskaitos numeriu leidžiamas. Tikrinama dar kartą pačiame išsaugojimo veiksme, ne vien peržiūros mygtuko būsena. Izoliuotai patikrinta: numeris tuščias – mygtukas išjungtas; dublikatas – užblokuotas; kitas numeris ir tokia pati prekė – sėkmingai įrašyta.
• 2026-12-21: sukurta tiekėjų kortelių saugykla ir valdymas nustatymuose (privalomi pavadinimas bei įmonės kodas, papildomi kontaktai neprivalomi, esamas korteles galima redaguoti). Sąskaitos peržiūroje galima pasirinkti tiekėją arba sukurti kortelę vietoje; DI nuskaitytas tiekėjas nėra automatiškai laikomas patvirtintu. Sąskaitų dublikatai naujuose įrašuose siejami su stabiliu tiekėjo ID, o senų įrašų tikrinimas pagal pavadinimą išlaikytas. Tiekėjų duomenys įtraukti į JSON atsarginės kopijos eksportą.