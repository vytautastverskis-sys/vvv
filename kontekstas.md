# Veterinarinė programėlė. Darbo perdavimas kitam DI

2026-12-22 · Savarankiška konteksto kopija

## Privalomos bendro DI darbo taisyklės (2026-12-23)

Prie projekto `vytautastverskis-sys/vvv` gali dirbti keli DI. Visiems galioja šios taisyklės, nepaisant to, kokį modulį jie tvarko:

1. **Prieš darbą** pasiimti naujausią GitHub `main` versiją ir perskaityti šį kontekstą. Nedirbti su pasenusia vietine kopija. Užfiksuoti pradinio commit SHA ir keičiamus failus.
2. **Vienas darbas vienu metu.** Skirtingi DI gali dirbti su atskirais moduliais, bet ne vienu metu redaguoti to paties failo be susitarimo. Nauji darbai pirmiausia atskiroje šakoje; integracija į `main` po patikrų. Nepakeisti kitų DI funkcijų ar duomenų struktūros be suderinimo su Vytu.
3. **Prieš įkeliant** dar kartą patikrinti aktualią `main` versiją. Jei ji pasikeitė, palyginti skirtumus ir sujungti tik savo pakeitimus, išsaugant kitų DI darbą. Nepakeisti viso HTML ar konteksto pasenusia kopija. Nenaudoti force push. Jei konfliktas neaiškus, sustoti ir paklausti Vytą.
4. **Atsarginės kopijos.** Prieš didesnį pakeitimą išsaugoti patikrintą kodo kopiją (atskirą GitHub šaką ir, pagal susitarimą, ZIP debesyje). Kodo kopija nėra apskaitos duomenų kopija. Duomenų struktūros pakeitimams reikia atskiros duomenų kopijos bei atkūrimo patikros.
5. **Suderinamumas su Supabase.** Tikrinti aktualią `js/app-core.js`, `js/supabase.js`, SQL schemų ir naudojamų duomenų struktūrų versiją. Nekeisti sinchronizavimo, RLS, autentifikacijos, SQL lentelių ar apskaitos duomenų, jei tai nėra konkreti suderinta užduotis. Nauji ataskaitų moduliai turi skaityti esamą struktūrą, ne kurti alternatyvias lenteles ar saugyklas. Nepublikuoti privačių duomenų ir slaptų raktų.
6. **Regresiniai testai.** Patikrinti įkėlimo tvarką, HTML elementų ID, JavaScript sintaksę, naujas ir susijusias senas funkcijas, ypač vaistų likučius, gydymus, narkotinių vaistų patvirtinimą ir sinchronizavimą. Iš pradžių naudoti tik sintetinius duomenis. Nepatikrintų funkcijų nežymėti kaip išbandytų.
7. **Darbo perdavimas.** Atnaujinti `kontekstas.md` papildant, o ne ištrinant ankstesnius susitarimus ir kitų DI darbo istoriją. Nurodyti konkrečius pakeistus failus, GitHub commit, testų rezultatą, kliūtis, kitą žingsnį. Faktiškai atliktus darbus atskirti nuo planuojamų. Prieš keičiant užduoties apimtį pasitarti su Vytu.

### Aktualus darbų pasidalijimas ir pastebėti neatitikimai

- Preparatų registro integracija (5.1) yra `main` šakoje. Supabase `vmvt-registry` Edge Function kodas paruoštas; Vytas pranešė jį įkėlęs. Realus prisijungusio naudotojo registro ir PDF bandymas dar neatliktas. Kol kas neperrašyti preparatų modulių vykdant kitus darbus.
- Metinė antimikrobinių vaistų ataskaita (`js/annual-report.js`) yra kito DI užduotis. Ji turi būti laikoma juodraščiu, kol duomenų laukai, skaičiavimas ir oficiali forma patikrinti.
- Metinės ataskaitos kode rasti neatitikimai: užpajamavimo data yra `received_at` (įrašymo laikas `at`), judėjimo partijos raktas `batch`, tipas `užpajamavimas`; gydymo gyvūno numeris `animal_num`, rūšis `withdrawalSpecies` arba susieto gyvūno rūšis. Preparatų registro duomenys yra `medsDb.catalog[med_key].preparationDescription.record`. Tiksliai susieti pagal partijos ir preparato raktus, nemaišyti skirtingų ūkių gyvūnų. Ataskaitos kodas dar nepataisytas šiame etape – paliktas jį kūrusiam DI.
- 2026-12-23 metinės ataskaitos HTML pakeitimas netyčia pašalino registro HTML bloką ir dviejų modulių įkėlimo eilutes. Tai atkurta commit `84b4a82`, išsaugant metinę ataskaitą. Kito DI pakeitimai `js/supabase.js` ir SQL failams nenustatyti. Esamas sinchronizavimo kodas rašo į `app_state`, o repozitorijoje esantis ankstesnis `supabase/sync_snapshots.sql` aprašo kitą lentelę (`vet_sync_snapshots`); vien iš repozitorijos negalima patvirtinti gyvos Supabase schemos ar pilno abipusio sinchronizavimo. Nekeičiant šių modulių, tikrą schemą tikrinti atskirai su prieiga.

---

## Šio etapo instrukcija

Ši instrukcija turi pirmenybę prieš žemiau esančius ankstesnius nurodymus dėl dokumentų skaitymo ir atnaujinimo. Šiame etape užbaik šiame faile aprašytus ir sutartus darbus. Tik „readme.txt“ numatytus papildymus, ateities idėjas ir dokumentų pertvarkymą palik kitam etapui. Jei kiti du dokumentai nepateikti, jų turinio nespėliok. Atnaujink tik šią darbo kopiją. Jei trūksta būtinos detalės, pažymėk ją prie konkrečios užduoties ir tęsk nepriklausomus darbus.

1. Perskaityk visą failą, įskaitant darbo žurnalą. Sudaryk kontrolinį sąrašą iš visų skyrių. Išsaugok originalius punktų numerius. Prie kiekvieno darbo pažymėk būseną „nepatikrinta“, „nepradėta“, „įgyvendinta iš dalies“, „įgyvendinta, reikia išbandyti“, „išbandyta“ arba „reikia sprendimo“.
2. Patikrink naujausią „vetas3.html“ ir susijusius failus. Ankstesnis pavadinimas buvo „gyvuliu_sarasas.html“. Jei kodo neturi, parenk sąrašą pagal dokumentą ir paprašyk prieigos prie aktualaus projekto. Vien iš aprašo nespręsk, kad funkcija veikia.
3. Prieš keisdamas kodą išsaugok pradinę versiją ir pasirūpink duomenų kopija. Bandymams naudok izoliuotą aplinką ir išgalvotus duomenis. Pirmiausia patikrink JSON eksportą ir atkūrimą. Jei atkūrimo nėra, įgyvendink jį prieš keisdamas duomenų struktūrą.
4. Dirbk po vieną užduotį. Išsaugok veikiančias funkcijas ir senus įrašus. Tikrink, ar pakartotinis patvirtinimas arba sinchronizavimas nenurašo vaisto antrą kartą. Vieno mygtuko patvirtinimą ir narkotinio vaisto dalies taisymą laikyk sutartais reikalavimais, kol jų veikimą patikrinsi kode.
5. Teisinius teiginius tikrink pagal oficialius šaltinius. Jei kyla esminis prieštaravimas, užrašyk klausimą ir prieš keisdamas tą taisyklę suderink sprendimą su Vytu.
6. Po kiekvieno etapo atnaujink kontrolinį sąrašą ir darbo žurnalą. Užrašyk pakeistus failus, bandymų rezultatus, kas liko nepatikrinta ir nuo kur tiksliai tęsti. Išsaugok šią informaciją ir prieš darbo pertrauką. Neištrink neužbaigtų užduočių.

---

## 2026-12-23. Nauji su Vytu suderinti reikalavimai

Šie reikalavimai papildo ankstesnius susitarimus; įgyvendinimo būsenos toliau pateiktos kontroliniame sąraše. Ankstesnės veikiančios funkcijos ir apskaitos taisyklės turi išlikti.

**2.1. Sinchronizavimas – atskira Antigravity užduotis.** Vytas numato pavesti Supabase integraciją kitam DI. Jis turi remtis naujausia GitHub projekto versija, saugoti privačius apskaitos duomenis ne viešoje GitHub saugykloje, užtikrinti darbą neprisijungus, paskyros prieigos kontrolę, atsargines kopijas, vienkartinį nurašymą ir konfliktų sprendimą pagal esamą 2.1 punktą. Gavus kodą, prieš integraciją palyginti su naujausia versija, patikrinti saugumą ir atlikti izoliuotus bandymus. Šios užduoties nedubliuoti. Jokių slaptų raktų ar tikrų ūkio duomenų į GitHub.

**5.1. Preparatų aprašai – sutarta ir dar reikia įgyvendinti registro importą.**
- Užpajamuojant naują arba papildant anksčiau užpajamuotą preparatą, pasiūlyti atitikmenį VMVT registre. Patvirtinus susieti pagal stabilų registro ID, patikrinti registracijos numerį, stiprumą / formą ir pakuotę. Dviprasmiško atitikmens automatiškai nepatvirtinti. Vietinė sandėlio apskaita lieka atskirai.
- Šaltinis: https://data.gov.lt/datasets/5343/ ; duomenų modelis https://data.gov.lt/datasets/5343/versions/4473/models/Medikamentas/ ; API https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas. Patikrinta 2026-12-23: paskelbta 20 dalykinių laukų: med_id, atcvet_kodas, medikamento_pavadinimas, veiklioji_medziaga, gyvunu_rusys, vaisto_forma, indikacijos, naudojimo_budas, islauka, med_registracijos_numeris, med_registracijos_data, registracijos_statusas, vaisto_klasifikacija, med_registruotojas, med_reg_salis, med_reg_salies_kodas, pakuociu_id, pakuociu_pavadinimai, pakuociu_kiekiai, pakuociu_vienetai. Viešoje lentelėje taip pat yra techninis _id. Išsaugoti visą originalų API atsakymą, visus dabartinius ir naujai atsirandančius laukus, šaltinį, gavimo datą bei versijų istoriją; naudoti importuotus duomenis be interneto ir atnaujinti atsiradus ryšiui. Išsaugoti susietus naudotus preparatus; viso registro nereikia krauti į atmintį. Pagrindinėje kortelėje rodyti tik kasdien reikalingus laukus, kitus – „Išsami informacija“. ATCvet saugoti, nereikalauti rankinio įvedimo.
- Išsaugoti originalų oficialų preparato charakteristikų aprašą (PDF ar kitas oficialus formatas), jo tekstą paieškai, šaltinį ir versiją / datą. Mygtukas „Oficialus vaisto aprašas“; atsiųstas dokumentas prieinamas be interneto. Dokumento atsisiuntimo būdą dar patikrinti. Importuotas išlaukas, kurių produkto, rūšies ar vartojimo būdo negalima vienareikšmiškai nustatyti, laikyti nepatikrintomis; nenaudoti skaičiavimams iki patikros pagal oficialų aprašą. Koncentracija, dozavimas, kontraindikacijos ir laikymo sąlygos API nėra atskirais laukais. Neišgalvoti trūkstamų duomenų. Atnaujinimai negali keisti ankstesnių gydymų momentinių kopijų.

**9. Dozavimo skaičiuoklė – naujai sutarta, nepradėta.** Rankinis kiekio įvedimas visada pagrindinis. Šalia laukelio mažas mygtukas „Skaičiuoklė“, atidaromas tik pageidaujant. Pasirinkta rūšis, indikacija, vartojimo būdas ir svoris; tik pagal patikrintą konkretaus preparato oficialios dozės taisyklę skaičiuoti dozę, dažnį, kursą, bendrą kiekį ir (kai patikima) išlaukas. Rodyti formulę, svorį ir šaltinį. „Perkelti kiekį“ įrašo pasiūlytą dozę į dar nepatvirtintą gydymą; uždarius be perkėlimo niekas nekinta. Vytas gali taisyti ranka; skaičiuoklė savaime nenurašo vaistų. Jei trūksta patikrintos taisyklės, neskaičiuoti. Skaičiuoklė veikia be interneto.

**10. Architektūra ir našumas – naujas bendras reikalavimas.** Esamas failų išskaidymas jau padarytas, tačiau vien atskiri failai nereiškia nepriklausomo įkėlimo. Toliau palaipsniui atskirti modulius, bendras duomenų ir verslo taisykles laikyti vienoje vietoje; įkelti ir aktyvuoti tik naudojamas funkcijas, ypač DI, balso / nuotraukų atpažinimą, dokumentus, ataskaitas ir skaičiuoklę. Baigus sunkesnį veiksmą atlaisvinti resursus. Pagrindiniai veiksmai turi veikti be interneto; telefono ir kompiuterio funkcionalumas vienodas, sąsaja prisitaiko pagal ekraną. Dideli sąrašai kraunami dalimis, vietinė paieška indeksuojama, sinchronizuojami tik pokyčiai, be nereikalingų animacijų. Tikslas – sklandus darbas net 3–4 GB RAM telefonuose; matuoti įkėlimą, atmintį, reakcijos laiką su sintetiniais dideliais sąrašais. Prieš keičiant saugyklą pasirūpinti migracija ir JSON atkūrimu; nekeisti apskaitos taisyklių.

**Darbo vedimas.** Po kiekvieno realaus pakeitimo atnaujinti šio failo kontrolinį sąrašą ir darbo žurnalą, išsaugant ankstesnius numerius, nurodyti konkrečius pakeistus failus, bandymų rezultatus, likusias problemas ir kitą žingsnį. Apie prieštaravimą esamoms sąlygoms pranešti Vytui prieš keičiant taisyklę. Gyvulio numerį visada leisti įvesti ir pataisyti rankiniu būdu.

## Ankstesnis kontekstas, išsaugotas visas


Veterinarinės programėlės kontekstas

Šis failas skirtas bet kuriam dirbtiniam intelektui, kuris tęsia darbą. Perskaityk jį pirmiausia. Pabaigęs darbą, atnaujink skyrius „Padaryta“, „Kas toliau“ ir „Darbo žurnalas“.
Kartu skaityk readme.txt ir [funkcijų bei teisės aktų aprašą](Funkciju_ir_teises_aktu_aprasymas.md). Prieš keisdamas funkciją perskaityk jos skyrių faile Funkciju_ir_teises_aktu_aprasymas.md. Patikrink dabartinį kodą. Oficialiuose šaltiniuose palygink taikomą teisės akto redakciją ir konkrečius punktus su aprašu. Įrašyk tikrinimo datą, šaltinį, redakcijos įsigaliojimo datą, kas pasikeitė ir kurias funkcijas tai veikia. Jei patikrinti nepavyko, pažymėk „nepatikrinta“. Atskirai aprašyk teisinius reikalavimus, sutartus programos sprendimus ir atvirus klausimus. Po pakeitimų atnaujink visus tris dokumentus ir užrašyk bandymų rezultatus.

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

Programėlė niekada nieko nenurašo ir neįrašo pati be patvirtinimo. Įprastą gydymą, įvestą balsu ar tekstu, Vytas peržiūri ir patvirtina vienu mygtuku be varnelės (žr. „Kas toliau“ 5.2 punktą). Narkotinis vaistas gydymo patvirtinimo metu tik rezervuojamas; jo nurašymui reikia atskiro „Patvirtinti“ veiksmo nurašymų lape. Pasirinkus „Nepatvirtinti“, taisoma tik narkotinio vaisto eilutė. Biocido panaudojimui taikomas atskiras jo patvirtinimas. Sąskaitoje DI nuskaitytas tiekėjas tėra pasiūlymas, todėl prieš užpajamuojant reikia pasirinkti katalogo kortelę; naują kortelę galima sukurti toje pačioje peržiūroje. Pradžioje bandoma su netikrais įrašais, ne su tikra apskaita.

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

3. Vaistai, 19 rūšių ir vaistų filtrai (padaryta)

Skirtukas „Vaistai“:
• Sąskaitų skaitymas per DI: Vytas įkelia sąskaitą (nuotrauką su galimybe užtamsinti pirkėjo/pardavėjo rekvizitus arba PDF), DI (claude-sonnet-5-5) ją perskaito, programėlė parodo redaguojamą peržiūrą su pasirinkimu, kuriam sandėliui (Mano veterinaro ar konkretaus ūkio) priskirti prekes.
• Patikrinimai peržiūroje: sąskaitos numeris privalomas; tas pats tiekėjas ir sąskaitos numeris blokuojamas kaip dublikatas; tokios pačios prekės leidžiamos, jei sąskaitos numeris skiriasi. Taip pat tikrinama kiekis × kaina = suma kiekvienoje eilutėje, eilučių suma sutampa su sąskaitos suma be PVM, privaloma serija ir galiojimo data griežtai apskaitomiems vaistams (antibiotikas, vakcina, psichotropinis, narkotinis, hormoninis, antiparazitinis (receptinis), receptinis). Rūšys įsimenamos kataloge (catalog), kad kitą kartą nereikėtų rinktis iš naujo.
• 19 rūšių sąrašas ir DI apmokymas: DI užklausa papildyta aiškiais stambių gyvulių preparatų ir ūkio prekių pavyzdžiais šioms 19 rūšių:
	• Receptiniai vaistai: antibiotikas, vakcina, psichotropinis (pvz., diazepamas, midazolamas, fenobarbitalis), hormoninis, antiparazitinis (receptinis) (maistiniams galvijams), receptinis.
	• Narkotiniai vaistai: narkotinis (pvz., ketaminas, butorfanolis, fentanilis, metadonas).
	• Nereceptiniai vaistai: antiparazitinis (nereceptinis), nereceptinis.
	• Biocidai: dezinfekcinis / biocidas, rodenticidas (nuo graužikų), insekticidas (nuo vabzdžių).
	• Ūkio ir darbo priemonės: papildas / mineralai, nagų priežiūra, reprodukcija / sėklinimas, diagnostika / testai, ženklinimas, priemonė, įranga / instrumentas.
• Likučiuose, Užpajamavimo žurnale ir Žurnale pagal vaistą įdiegti 6 vaistų filtrai su įrašų skaičiais:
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
• Galima pasirinkti spausdinti kiekvieno filtro atrinktus įrašus atskirai arba sujungti Receptinius (su psichotropiniais) + Nereceptinius į vieną bendrą VMVT 2 priedo žurnalą.

5. Gydymų žurnalas ir vaistų nurašymas (padaryta)

Skirtukas „Gydymai“ (pagal VMVT įsakymo B1-457 1 priedą):
• Įvedamas gydymas konkrečiam ūkiui su visomis 14 įstatymo skilčių (automatinis eilės numeris per metus ūkyje, gyvulio parinkimas iš ūkio sąrašo su automatiniu rūšies, lyties ir amžiaus užpildymu, ligos požymių data, būklė, tyrimai, diagnozė, išlauka, baigtis, gydytojas).
• Prie gydymo galima pridėti vieną ar kelis vaistus tik iš to ūkio sandėlio arba iš Mano (veterinaro) sandėlio.
• Patvirtinimas ir automatinis nurašymas: prieš išsaugant rodoma peržiūra; tik Vytui patvirtinus, paprasti vaistai atimami iš likučių ir automatiškai užpildo Vaistų apskaitos žurnalo 6 skiltį („Sunaudotas kiekis per mėnesį“) bei perskaičiuoja likutį mėnesio pabaigoje, o narkotiniai vaistai nukreipiami į skirtuko „Narkotiniai“ patvirtinimo eilę.
• Sutartas pakeitimas aprašytas 5.2 punkte. Esamo automatinio įrašo į 6 skiltį taikymą perdavimams dar reikia patikrinti.
• Dvigubas atvaizdavimas be dvigubo vedimo: gydymų žurnalą galima perjungti tarp „pasirinkto ūkio gydymų žurnalo“ (visi to ūkio gyvulių gydymai) ir „Mano (veterinaro) gydymų žurnalo“ (visi gydymai, kuriuose naudoti veterinaro vaistai), taip pat išsisaugoti PDF.

6. Narkotinių vaistų apskaitos žurnalas (SAM V-753 / V-1099 1 priedas) (įgyvendinta)

Skirtukas „Narkotiniai“:
• Nurašymo lapas: kiekvienas narkotinis vaistas iš patvirtinto gydymo rezervuojamas atskirai, o nurašymo lape rodomas kaip „Laukia patvirtinimo“. „Patvirtinti“ vieną kartą nurašo kiekį, išsaugo patvirtinimo laiką ir gydytoją; „Nepatvirtinti“ atveria susietą gydymą taisyti tik tą narkotinio vaisto eilutę. Išsaugojus pataisą ta pati eilutė grįžta į patvirtinimo eilę kaip nauja rezervacija. Paprastų vaistų nurašymas nekartojamas. Iš ankstesnės programos likę atmesti įrašai, kuriuos pavyksta susieti su gydymu, automatiškai paruošiami tęsti kaip „Taisomas“.
• Būsenos „Laukia patvirtinimo“, „Taisomas“, „Nurašytas“ ir „Atšauktas“ rodomos tame pačiame nurašymų lape. Atskiros atmestų įrašų istorijos nėra.
• Galutinai nurašytą vaistą galima atšaukti privaloma priežastimi. Išsaugomas pirminis įrašas, atšaukimo data ir gydytojas; atsargos grąžinamos tik pasirinkus, kad vaistas faktiškai nepanaudotas. Atšaukimo informacija lieka nurašymų lape, o grąžintas kiekis pažymimas narkotinių korekcijų žurnale.
• Pakartotinis patvirtinimas ar atšaukimas nekeičia likučio antrą kartą; du atskiri narkotiniai vaistai taisomi ir patvirtinami nepriklausomai. Narkotinių įrašų istorijos negalima pašalinti įprastu vaistų ar gydymų ištrynimo mygtuku.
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
	  - **Teisinė informacija ir šaltiniai (patikrinta 2026-12-23):** VMVT direktoriaus įsakymas Nr. B1-457 (suvestinė redakcija su 2024-06-10 Nr. B1-649 pakeitimu), <https://www.e-tar.lt/portal/lt/legalAct/TAR.6BBBF9F95FF8/asr> ; oficialios formos puslapis <https://vmvt.lrv.lt/lt/veiklos-sritys/privati-veterinarija/privati-veterinarija-ataskaitos/>.
	  - **Ko dar trūksta pilnai 6 priedo ataskaitai (nuorodos į modulius):**
	    - `5.1` (VMVT registro importas): `med_id`, `atcvet_kodas`, `veiklioji_medziaga`, `vaisto_forma`, `med_registracijos_numeris`, standartizuoti pakuotės dydžiai/vienetai (`pakuociu_kiekiai`, `pakuociu_vienetai`).
	    - `5.2` (gydymo patvirtinimas / B1-457 43.9 pp.): atskyrimas tarp faktiškai sunaudoto ir laikytojui perduoto kiekio.
	    - Nustatymai: veterinarijos paslaugų teikėjo rekvizitai (pavadinimas, įmonės/asmens kodas, patvirtinimo Nr., kontaktai).
	    - Oficialios `.xlsx` formos patikra: prieš galutinį eksportą sutikrinti tikslų stulpelių eiliškumą su `vmvt.lrv.lt` atsisiųstu šablonu.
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

## Faktinio kodo patikra ir kontrolinis sąrašas (2026-12-22)

Šiame etape vykdomos tik šiame kontekste aprašytos ir sutartos užduotys. „readme.txt“ numatyti papildymai, ateities idėjos ir dokumentų pertvarkymas paliekami kitam etapui. Šiame darbo aplanke yra `vetas3.html` ir šis kontekstas, tačiau `readme.txt` bei `Funkciju_ir_teises_aktu_aprasymas.md` nepateikti; jų turinys nebuvo spėjamas. Tikrintas dabartinis `vetas3.html`, ne ankstesnis `gyvuliu_sarasas.html`.

Būsenos reiškia: **nepatikrinta** – kodo ar bandymo įrodymų neužteko; **nepradėta** – kodo funkcijos nėra; **įgyvendinta iš dalies** – dalis reikalavimo yra, dalis ne; **įgyvendinta, reikia išbandyti** – kodas rastas, tikslinis elgesys nepatikrintas; **išbandyta** – kodas ir ankstesnis dokumentuotas sintetinis bandymas patvirtina funkciją; **reikia sprendimo** – reikšminga elgsena dar nesuderinta.

### Pagrindinės funkcijos ir esami moduliai

1. **Sąskaitų nuskaitymas ir užpajamavimas – įgyvendinta, sintetiškai išbandyta.** Išbandyta su išgalvota sąskaita ir vietoje pamėgdžiotu DI atsakymu: peržiūra, patikra ir užpajamavimas veikė. Tikras Anthropic API ryšys bandymo metu nenaudotas.
2. **Keli ūkiai ir atskiri sandėliai – išbandyta.** Kodas atskiria veterinaro ir ūkių sandėlius; ankstesniame kontekste užfiksuotas sintetinis bandymas.
3. **Gyvulių sąrašas iš DOCX – išbandyta.** Yra peržiūra, importas ir ūkio susiejimas; ankstesniame kontekste užfiksuotas sintetinis importo ir pakartotinio importo bandymas.
4. **Gydymų įrašymas tekstu – įgyvendinta iš dalies.** Gydymas patvirtinamas vienu mygtuku po peržiūros, atskiros varnelės nėra. Sintetiniame bandyme patikrintas gydymas su dviem narkotiniais ir vienu įprastu vaistu; balsu gydymo įvesti negalima. Gydymo įraše išsaugoma tuo metu taikyta preparato išlauka ir preliminari paskutinės dozės data, kad vėlesnis kortelės pakeitimas istorijos nepakeistų.
5. **Narkotinių vaistų žurnalas – įgyvendinta, išbandyta su sintetiniais duomenimis.** Atskiros narkotinių vaistų eilutės rezervuojamos, tvirtinamos ir taisomos nepriklausomai; taisymas leidžia redaguoti tik pasirinktą narkotinį vaistą, nepakartojant įprastų vaistų nurašymo. Galutinį nurašymą galima atšaukti su priežastimi; atsargos grąžinamos tik neva panaudoto vaisto atveju. Išbandytas dviejų langų pasikartojančio patvirtinimo stabdymas, abu atšaukimo variantai ir istorijos išsaugojimas.
6. **Biocidų žurnalas – išbandyta.** Yra atskiras panaudojimo patvirtinimas, konkrečios partijos nurašymas ir žurnalas; ankstesniame kontekste užfiksuotas sintetinis bandymas.
7. **Preparatų kortelių išlaukos ir jų skydelis – įgyvendinta ir sintetiškai išbandyta izoliuotoje naršyklėje.** Išlauka saugoma pagal gyvūno rūšį, naudojimo būdą ir produkciją, kaip valandos arba paros; tuščia reikšmė yra nežinoma, o `0` – žinoma nulinė. Gydymo metu galima įvesti trūkstamą kortelės taisyklę; registro šaltinio taisyklės tik skaitomos. Gydymo įrašas išsaugo taisyklių kopiją, kurso trukmę ir dozavimo intervalą, o preliminari išlauka skaičiuojama nuo numatomos paskutinės dozės. Senų įrašų duomenys nekeičiami.
3.1. **Tiekėjų katalogas ir sąskaitų susiejimas – išbandyta.** Yra katalogas, įmonės kodo dublikato apsauga, kortelių redagavimas, pasirinkimas arba sukūrimas sąskaitos peržiūroje, tiekėjo ID pagrįsta sąskaitų apsauga ir JSON eksporto laukas. Šiame etape naršyklėje su sintetiniais duomenimis patikrintas sukūrimas, redagavimas, dublikatų blokavimas, sąskaitos įrašymas / dublikato stabdymas ir skirtingo tiekėjo ar numerio leidimas; testiniai duomenys išvalyti.
4. **PDF žurnalų išvestis – sintetiškai išbandyta.** Atskira „Chrome“ kopija sugeneravo vieno puslapio PDF iš išgalvotos narkotinių vaistų ataskaitos; PDF antraštė, dydis ir puslapio skaičius patikrinti. Tikras naršyklės spausdinimo / „Išsaugoti PDF“ langas nebuvo pasiektas.
**Atsarginė kopija – įgyvendinta, išbandyta su sintetiniais duomenimis.** JSON kopiją galima atsisiųsti ir saugiai atkurti: prieš pakeičiant duomenis patikrinama forma, parodoma peržiūra ir reikalaujama atsisiųsti dabartinės būsenos kopiją bei aiškiai patvirtinti pakeitimą. Kelių saugyklų įrašymas grąžina ankstesnes reikšmes, jei nepavyksta išsaugoti. Senesnė kopija be tiekėjų katalogo neatmeta atkūrimo ir išsaugo šiuo metu turimus tiekėjus; DI raktas ir gydytojo nustatymas neįtraukiami į atkūrimą.
**Teisės aktų nuostatų perpatikra – nepatikrinta šiame etape.** Čia nebuvo tikrinami naujausi oficialūs šaltiniai ar nuo 2027 m. įsigaliojančios redakcijos; teisinės formos nelaikyti iš naujo patvirtintomis.

### „Kas toliau“ užduočių būsenos (paliekant originalius numerius)

1. **Spausdinimo ir DI patikros – sintetiškai išbandytos.** Patikrintas spausdinamo turinio sugeneravimas ir vieno puslapio PDF kūrimas, taip pat išgalvotos PDF sąskaitos peržiūra, tikrinimas bei įrašymas su pamėgdžiotu DI atsakymu. Tikras naršyklės spausdinimo langas ir Anthropic API ryšys dar nebandyti.
2. **JSON atsarginės kopijos atkūrimas – įgyvendinta ir išbandyta.** Netinkamas JSON nepakeičia saugomų duomenų; senesnė kopija be tiekėjų katalogo atkuriama išsaugant dabartinius tiekėjus. Atkuriami gyvuliai, vaistai, gydymai, narkotinių vaistų įrašai ir, jei kopijoje yra, tiekėjai.
2.1. **Automatinis telefono ir kompiuterio sinchronizavimas – nepradėta; reikia sprendimo dėl sinchronizavimo paslaugos.** Programoje nėra serverio ar sinchronizavimo mechanizmo. Prieš diegimą suderinti paslaugą, prisijungimo būdą, duomenų saugojimą ir konfliktų sprendimą.
3. **Gydymų įvedimas balsu ir vienareikšmis gyvulio atpažinimas – nepradėta.** Nėra balso atpažinimo, galūnės paieškos ar dviprasmybių išsprendimo.
4. **Aktyvių ir preliminarių išlaukų skydelis – įgyvendinta ir sintetiškai išbandyta izoliuotoje naršyklėje.** Gydymų sąraše, peržiūroje, spausdinamame žurnale ir skydelyje rodoma paskutinė numatoma dozė, atskira produkcijos išlauka bei preliminari jos pabaiga. Trūkstama trukmė ar kurso pabaiga aiškiai rodoma kaip nežinoma, ne kaip nulis.
5. **Atidaryto flakono kontrolė pakuotei – įgyvendinta iš dalies.** Yra partijos gamybos / galiojimo datos, bet neatidarytų pakuočių apskaitos, atidarymo laiko ir atskiro termino kiekvienam flakonui nėra. `readme.txt` 2.1 ir 2.5 punktai nepasiekiami, todėl jų papildomų reikalavimų patikrinti negalima.
5.1. **Vaistų filtrai ir preparatų aprašai – įgyvendinta iš dalies.** Šeši esami vaistų filtrai kode yra; individualių preparatų aprašų funkcijos nėra. Filtrų pavadinimai ir veikimas nepakeisti.
5.2. **Gydymo patvirtinimas ir nurašymas – narkotinių vaistų suderinta eiga įgyvendinta ir išbandyta; kitos idėjos dalinės.** Įprasti vaistai nurašomi vieną kartą patvirtinus gydymą. Narkotiniai vaistai tik rezervuojami ir turi atskirą patvirtinimą; „Nepatvirtinti“ atveria gydymą taisyti tik vieną narkotinio vaisto eilutę, o pataisius rezervacija perskaičiuojama. Galutinio nurašymo atšaukimas išsaugo pirminį įrašą, priežastį, laiką ir gydytoją, o atsargas grąžina tik pažymėjus, kad vaistas nepanaudotas. Kurso kiekio automatinis skaičiavimas ir suskleistos „Papildomos parinktys“ neįgyvendinti; jų tiksli apimtis ir perduoto, bet dar nesunaudoto kiekio mėnesio priskyrimas palikti **reikia sprendimo** būsenoje.
6. **Metinė antimikrobinių vaistų ataskaita (B1-457 6 priedas) – nepradėta.** Programoje nerasta ataskaitos generavimo funkcijos.
7. **Ilgalaikiai gyvulio sveikatos atvejai – nepradėta (ateities idėja).** Nepradėti šiame etape, nebent Vytas atskirai pakeistų apimtį.
7.1. **Likučių ir sunaudojimo atskyrimas pagal partiją – išbandyta.** Kode naudojami konkrečios partijos skaičiavimai; ankstesnis sintetinis bandymas ir spausdinimo lentelės logika aprašyti darbo žurnale.
8. **Pakartotinio įrašo / sinchronizavimo patikimumas – narkotinių nurašymų dubliavimas išbandytas; sinchronizavimas neįgyvendintas.** Patvirtinant antrame pasenusiame lange jau pakeistas nurašymas atmetamas; atsargos ir judėjimų įrašas lieka pakeisti vieną kartą. Platesnis pakartotinis siuntimas dar nepatikrintas, nes sinchronizavimo nėra. Liudytojo laukui reikalinga atskira oficialių reikalavimų patikra.
9. **Gyvulių svorio istorija ir dozės skaičiavimas – nepradėta (ateities idėja).** Nepradėti šiame etape.
10. **Failų išskaidymas – įgyvendinta.** Programa padalyta į `css/app.css` ir funkcinius `js/` failus; failų žemėlapis pateiktas `README.md`. Pagrindinis paleidimo failas ir technologijos nepasikeitė.

### Nuo ko tęsti

1. JSON atkūrimas ir sutarta narkotinių vaistų patvirtinimo / taisymo / atšaukimo eiga įgyvendinti ir patikrinti sintetinėje aplinkoje.
2. Toliau pagal likusių darbų sąrašą: kai bus galimybė, patikrinti tikrą spausdinimo / PDF langą ir DI sąskaitos skaitymą su užtamsintu bandomuoju dokumentu bei API raktu. Tikrų ūkio duomenų nenaudoti.
3. Sinchronizavimo (2.1), balso įvedimo ir kitų nepriklausomų darbų nepradėti be atskiro suderinimo; išlaukų skydelis ir skaičiavimai sintetiškai patikrinti izoliuotoje aplinkoje. „readme.txt“ papildymai lieka kitam etapui.

Kas toliau

1. Likusi patikra po izoliuoto bandymo: kai bus tinkama galimybė, patikrinti faktinį „Išsaugoti PDF / Spausdinti“ rezultatą ir sąskaitos DI skaitymą su užtamsinta bandomąja sąskaita bei API raktu. Sintetinių duomenų bandymas atliktas 2026-12-20: gyvulių DOCX importas / pakartotinis importas, ūkių ir nustatymų laukai, vaistų likučiai ir filtrai, gydymų įrašymas, narkotinių patvirtinimas / atmetimas / korekcija, biocidų sunaudojimas, žurnalai, mėnesio ir ketvirčio ataskaitų turinys bei JSON atsarginės kopijos eksportas. Tikri duomenys nenaudoti; spausdinimo lango ir DI sąskaitos skaitymo patikra dar neatlikta.
2. **Įgyvendinta.** Skiltyje „Ūkiai ir nustatymai“ galima patikrinti JSON kopiją, peržiūrėti jos turinį, atsisiųsti dabartinės būsenos kopiją ir atkurti duomenis. Senesnė kopija be tiekėjų katalogo palieka dabartinius tiekėjus nepakeistus; atkūrimas bandytas izoliuotoje aplinkoje.
2.1. Automatinis telefono ir kompiuterio sinchronizavimas (sutartas reikalavimas, dar reikia įdiegti ir išbandyti).
• Ūkyje be interneto turi būti galima įvesti ir išsaugoti gydymą telefone. Įrašas ir jo siuntimo būsena turi išlikti užvėrus ir vėl atidarius programą. Tik sėkmingai išsaugojus vietoje rodyti „Išsaugota telefone – laukiama sinchronizavimo“.
• Grįžus ryšiui automatiškai perduoti laukiančius įrašus. Jei siuntimas nutrūko ar programa buvo užverta, automatiškai pratęsti kitą kartą ją atidarius. Gavus patvirtinimą rodyti „Sinchronizuota“. Prisijungusiame kompiuteryje gydymas turi atsirasti be rankinio failų perkėlimo. JSON kopijas palikti atkūrimui.
• Kartojant siuntimą išlaikyti tuos pačius įrašo ir nurašymo identifikatorius. Sinchronizavimas negali pakartoti nurašymo ar pakeisti narkotinio vaisto patvirtinimo būsenos be gydytojo veiksmo. Aptikus nesuderinamus pakeitimus išsaugoti abi versijas ir pažymėti peržiūrai.
• Bandymas su išgalvotais duomenimis. Be ryšio išsaugoti gydymą, užverti programą ir vėl atidarius patikrinti įrašą. Atkurti ryšį, nutraukti ir pakartoti siuntimą. Abiejuose įrenginiuose turi matytis tas pats vienas gydymas ir kiekvienas patvirtintas nurašymas tik vieną kartą.
3. Gydymų įvedimas balsu. DI ieško gyvulio pasirinkto ūkio sąraše pagal paskutinius 4–5 numerio skaitmenis arba vardą. Jei tame ūkyje tą patį vardą turi keli gyvuliai, balsu paprašyti paskutinių keturių numerio skaitmenų ir tikrinti juos tik tarp to vardo gyvulių. Jei sutampa ir šie skaitmenys, toliau tikslinti numerį toje pačioje grupėje. Jei pagal paskutinius 4–5 numerio skaitmenis vis dar tinka keli gyvuliai, balsu pasakyti atitikmenų skaičių ir paprašyti pakartoti vienu skaitmeniu ilgesnę numerio galūnę. Pavyzdžiui, išgirdus „2548“, atsakyti „Radau du gyvulius. Pasakyk paskutinius penkis numerio skaitmenis.“ Jei vis dar tinka keli, prašyti šešių ir taip tęsti, kol lieka vienas. Išsaugoti pradžioje ištartus nulius. Jeigu atitikmenų nėra arba patikslinti nepavyksta, nespėti ir leisti pakartoti numerį balsu. Kol gyvulys vienareikšmiškai nenustatytas, gydymo nepriskirti ir neleisti patvirtinti. Ekrane galima papildomai rodyti visus atitikmenis su pilnais numeriais. Balsu patikslinus numerį, rinktis ekrane nereikia. Nustačius vieną gyvulį, prieš tęsiant gydymo įvedimą balsu pakartoti visą jo numerį ir vardą, jei jis įrašytas. Papildomo patvirtinimo neprašyti. Leisti iškart balsu pataisyti pasirinkimą. Išgirdus pataisymą, iš naujo atlikti paiešką pasirinktame ūkyje ir pakartoti rasto gyvulio duomenis. DI užpildo diagnozę, vaistus ir dozes. Vytas peržiūri ir patvirtina gydymą.
4. **Įgyvendinta ir sintetiškai išbandyta izoliuotoje naršyklėje.** Gydymų skiltyje yra aktyvių ir preliminarių išlaukų sąrašas pagal gyvūną, preparatą ir produkciją. Nežinomi duomenys aiškiai pažymimi; skaičiavimas rodo, kad išlauka skaičiuojama nuo numatomos paskutinės dozės.
5. Atidaryto flakono kontrolė (užduotis programuojančiam DI): patikrink kodą ir, jei reikia, pataisyk arba įdiek apskaitą pagal readme.txt 2.1 ir 2.5 punktus. Atidarymo ar paruošimo datą ir laiką saugok kiekvienai pakuotei atskirai, ne visai partijai. Taikyk ankstyviausią iš gamintojo galiojimo ir konkrečiai pakuotei taikomų terminų. Patikrink, kad pradūrus vieną flakoną kitų tos partijos flakonų galiojimas nepasikeistų.
5.1. Vaistų filtrai ir preparatų aprašai (užduotis programuojančiam DI). Dokumentacijoje ir užduotyse šešis 3 skyriuje išvardytus filtrus vadink „vaistų filtrais“. Palik jų pavadinimus ir veikimą nepakeistus. Kai readme.txt minima „vaisto kortelė“ reiškia informaciją apie konkretų preparatą, vartok terminą „preparato aprašas“. Individualius preparatų aprašus planuok kaip atskirą funkciją.
5.2. Gydymo patvirtinimas ir nurašymas (užduotis programuojančiam DI, readme.txt 3 skyrius). Įprastam gydymui, įvestam balsu ar tekstu, taikyk tą pačią vieno patvirtinimo tvarką. Peržiūroje parodyk sandėlį, partiją ir vieną siūlomą nurašyti kiekį kiekvienam vaistui. Apskaičiuok jį pagal kursą, jei duomenų pakanka. Vienu mygtuku „Patvirtinti gydymą ir nurašyti“ gydytojas patvirtina, kad rodomas kiekis jau panaudotas arba faktiškai perduotas laikytojui. Papildomos varnelės ir pakartotinio kiekio įvedimo nereikia. Vien paskyrimas likučio nekeičia.
Prieš mygtuką palik suskleistą skiltį „Papildomos parinktys“. Siūlomos išimtys – koreguoti faktinį kiekį, išsaugoti tik receptą be nurašymo arba pasirinkti tinkamą ūkio sandėlį. Tikslų parinkčių sąrašą dar suderinti. Iš anksto nepriskirk perdavimo fakto. Perduoto kiekio vėliau nenurašyk antrą kartą. Narkotiniams vaistams išlaikyk atskirą patvirtinimo eilę. Bendras gydymo patvirtinimas narkotinių vaistų nenurašo. Juos nurašyk tik po atskiro papildomo patvirtinimo.
Kol sprendimas nepriimtas, nurašymas lieka eilėje. Narkotinių vaistų nurašymų lape mygtukas „Nepatvirtinti“ atveria susietą gydymą ir leidžia taisyti tik pasirinktą narkotinio vaisto eilutę; kiti gydymo duomenys ir vaistai lieka užrakinti. Išsaugojus pataisą ta pati eilutė grįžta į antrąjį patvirtinimą su perskaičiuota rezervacija. Atskiros atmetimų / taisymų istorijos sąsajoje nerodyti. Jei galutinai patvirtintą nurašymą reikia atšaukti, privaloma priežastis ir fiksuojamas laikas bei naudotojas. Pirminis įrašas lieka tame pačiame lape su būsena „Atšauktas“; likutis grąžinamas tik jei aiškiai nurodyta, kad vaistas faktiškai nepanaudotas.
Atskirk sandėlio pokytį nuo mėnesio žurnalo 6 skilties. Kol neaišku, kuriam mėnesiui priskirti perduotą, dar nesunaudotą kiekį, šio atvejo neautomatizuok pagal metinės ataskaitos taisyklę. Klausimas VMVT ir bandymų pavyzdžiai pateikti funkcijų aprašo 1 skyriuje.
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
• 2026-12-21. Suderinti kontekstas.md ir readme.txt su funkcijų aprašu. Vieno patvirtinimo eiga dokumentuota. Programos kodas šiame etape nekeistas.
• 2026-12-21. Abiejuose dokumentuose patikslintas gyvulio pasirinkimas sutapus numerių galūnėms. Tai planuojama funkcija.
• 2026-12-22: palygintas šiame darbo aplanke esantis `vetas3.html` su visu kontekstu; `readme.txt` ir `Funkciju_ir_teises_aktu_aprasymas.md` šiame aplanke nerasti, todėl jų turinys nebuvo spėjamas. Prieš atnaujinant kontrolinį sąrašą konteksto failui padaryta kopija sesijos aplanke. Patikrintas tiekėjų katalogo ir sąskaitų srautas ankstesniame izoliuotame bandyme; šios sesijos auditas patvirtino, kad atkūrimo funkcijos, sinchronizavimo, balso įvedimo, aktyvių išlaukų, pakuotės atidarymo kontrolės, individualių preparatų aprašų, vieno mygtuko gydymo patvirtinimo ir metinės antimikrobinių vaistų ataskaitos kode nėra. Kodo ir tikrų apskaitos duomenų šiame etape nekeičiau. Toliau tęsti pagal aukščiau pateiktą sąrašą nuo 2 punkto; README papildymai atidėti.
• 2026-12-22: gydymo peržiūroje pašalinta atskira patvirtinimo varnelė. Dabar įprastą gydymą galima išsaugoti vienu mygtuku; kai vaistų nepridėta, mygtuko tekstas yra „Patvirtinti gydymą“, o kai yra vaistų – „Patvirtinti gydymą ir nurašyti“. Sintetiniame naršyklės bandyme gydymas be vaistų išsaugotas vienu paspaudimu; bandymo gydymo įrašas ir „TEST ūkis“ pašalinti, likučių duomenys neliesti. Pakeistas `vetas3.html`; likęs sąrašas nepašalintas. Kitas žingsnis – 2 punkto JSON atsarginės kopijos atkūrimas, vėliau likusios 5.2 užduotys.
• 2026-12-22: sukurtas `Testiniai_priestaringi_veiksmai.txt` – paprastas sintetinių bandymų scenarijus atsargų perviršiui, dvigubam narkotinio nurašymo patvirtinimui ir atmestos narkotinės eilutės taisymui. Tai rankinio bandymo aprašas, ne apskaitos duomenų importo failas.
• 2026-12-22: į `vetas3.html` įdiegtas JSON kopijos atkūrimas: netinkamo JSON patikra, turinio peržiūra, dabartinės kopijos atsisiuntimas prieš atkūrimą, aiškus pakeitimo patvirtinimas ir kelių saugyklų įrašymas su ankstesnių duomenų grąžinimu klaidos atveju. Išbandyta atskiroje vietinėje naršyklės aplinkoje: netinkamas failas duomenų nepakeitė; senesnė kopija be tiekėjų atkurta, dabartiniai tiekėjai ir DI raktas liko nepakeisti.
• 2026-12-22: įgyvendinta suderinta narkotinių vaistų eiga: rezervacija, atskiras vienkartinis nurašymas su laiku ir gydytoju, vienos eilutės taisymas, būsenos „Laukia patvirtinimo“ / „Taisomas“ / „Nurašytas“ / „Atšauktas“ tame pačiame lape, ir galutinio nurašymo atšaukimas su priežastimi. Iš ankstesnės programos likęs atmestas įrašas sintetiniame bandyme perkeltas į „Taisomas“ ir susietas su redaguojama eilute. Išbandyta su sintetiniu gydymu, kuriame buvo du narkotiniai ir vienas įprastas vaistas: taisant nebuvo pakartotinai nurašytas įprastas vaistas; du narkotiniai įrašai veikė nepriklausomai; nepanaudoto vaisto likutis grąžintas, panaudoto – ne; pirminiai įrašai išliko. Dviejuose languose antras to paties nurašymo patvirtinimas sustabdytas, likutis sumažintas tik vieną kartą. Nurašymų istorijos neleidžiama pašalinti įprastu vaistų / gydymų ištrynimo mygtuku.
• 2026-12-22: atnaujintas `Testiniai_priestaringi_veiksmai.txt` pagal naują „Nepatvirtinti“ taisymo eigą ir pridėtas atšaukimo bandymas. Visi bandymai atlikti tik izoliuotoje aplinkoje su sintetiniais duomenimis; tikrų vaistų likučiai ir apskaitos įrašai neliesti.
• 2026-12-23: `vetas3.html` stiliai ir JavaScript iškelti į `css/` ir funkcinius `js/` failus. Pakeitimai perkelti be verslo logikos pertvarkymo; saugyklos raktai ir paleidimo būdas nepakito. Naršyklėje patikrintas įkėlimas, skirtukai ir sintetinis gydymas su įprastu bei narkotiniu vaistu: įprastas vaistas nurašytas vieną kartą, narkotinis iš pradžių rezervuotas, vėliau atskirai patvirtintas. Bandymo metu paaiškėjo, kad laikina `file://` kopija bendrina naršyklės saugyklą. Duomenys atkurti iš atskiro Chrome profilio kopijos ir programėlėje patikrinti: 1 ūkis, 1 gyvulys, 68 vaistų partijos, 121 judėjimas, 3 gydymai, 1 narkotinių vaistų nurašymo įrašas ir 2 tiekėjai; išliko gydytojo nustatymas ir DI raktas. Įrašų pavadinimai ir rakto turinys bandymo išvestyje nerodyti. Atsarginė JSON kopija `vet_kopija_2026-12-23.json` išsaugota `C:\Users\Vytautas\Downloads`; patikrintas jos formatas, apskaitos įrašų skaičiai ir tai, kad joje nėra DI rakto. Izoliuotame bandomajame Chrome profilyje patikrintas spausdinamo narkotinių vaistų žurnalo sugeneravimas bei vieno puslapio PDF kūrimas. Taip pat patikrinta išgalvotos PDF sąskaitos peržiūra, validacija ir įrašymas su pamėgdžiotu DI atsakymu; tikras API raktas ar sąskaitos duomenys nebuvo siunčiami.
• 2026-12-23: naudotojas patvirtino, kad tikras DI sąskaitos nuskaitymas jo programėlėje veikia. Asistentas API rakto nenaudojo ir realios užklausos nesiuntė.
• Išlaukų eiga įgyvendinta pagal naujausią nurodymą: preparato taisyklės saugomos atskirai pagal rūšį, naudojimo būdą ir produkciją; tuščia trukmė lieka nežinoma, o registrinės taisyklės užrakintos. Gydymo įraše fiksuojamas taisyklių momentinis vaizdas, kurso trukmė, dozavimo intervalas ir numatoma paskutinė dozė. Išlauka skaičiuojama nuo jos; rankinio pabaigos datos, kurso užbaigimo patvirtinimo ar papildomos paros lauko nėra.
• Išlaukų funkcija naršyklėje patikrinta izoliuotame `127.0.0.1` testavimo kilmės puslapyje su vien sintetiniais duomenimis: 1 ir 3 parų kursai, 12 / 24 val. intervalai, 108 val. ir 4,5 paros, žinoma nulinė ir nežinoma trukmė, gydymo metu pridėtos taisyklės išsaugojimas, aktyvių išlaukų rodymas ir kortelės pakeitimas nekeičiant ankstesnio gydymo kopijos. Testo vietinė naršyklės saugykla išvalyta; tikros apskaitos duomenys neliesti.

• 2026-12-23: patikrinta, kad GitHub projekte yra aktualus kontekstas ir modulinis vetas3.html; app-core.js naudoja vietinę naršyklės localStorage. Įrašyti nauji susitarimai dėl VMVT importo, oficialių aprašų, neprivalomos dozavimo skaičiuoklės ir modulių našumo; Supabase integracija atskirta kaip Antigravity užduotis. Šio įrašo metu programos kodas ir apskaita nekeisti; naujos funkcijos dar neišbandytos.

• 2026-12-23: 10 punkto našumo optimizavimo pirmas mažas žingsnis – `js/app-core.js` ūkių lentelės gyvulių skaičiai apskaičiuojami vienu perėjimu per sąrašą ir saugomi žemėlapyje, o ne pakartotinai filtruojami kiekvienam ūkiui. Patikrinta Node.js sintaksė ir keturi sintetiniai senos/naujos funkcijos lentelės išvesties palyginimai (tušti sąrašai, nepriskirti gyvuliai, 200 ūkių / 20 000 gyvulių); rezultatai identiški. Naršyklėje ir silpname telefone dar nebandyta; naudotojo duomenys ir saugyklos struktūra nekeisti. Kodo commit b8f46cefba48e8367a9dc85f65bc387c365c0d82. Toliau – mažais žingsniais preparatų registro importas (5.1), atskirai paliekant Supabase integraciją.

• 2026-12-23: patikrintas `vvv` kodas dėl VMVT veterinarinių vaistų registro (`data.gov.lt` / `get.data.gov.lt`) ir metinės antimikrobinių vaistų ataskaitos (VMVT B1-457, 6 priedas). Nustatyta: (1) registro API integracijos dar nėra, tik išlaukų taisyklės palaiko `source: "registry"` (`js/withdrawals.js`, `js/medicine-ledgers.js`, `js/treatments.js`); (2) „trečiojo“ failo `Funkciju_ir_teises_aktu_aprasymas.md` repozitorijoje nėra; (3) metinės 6 priedo ataskaitos generavimo kode dar nėra. Oficialūs reikalavimai (VMVT įsakymas Nr. B1-457 su 2024-06-10 Nr. B1-649 pakeitimu, teikiama kasmet iki vasario 1 d. Excel `.xlsx` formatu el. paštu `vaistuataskaitos@vmvt.lt`) ir trūkstamų laukų sąrašas (`5.1`, `5.2`, paslaugų teikėjo rekvizitai, oficialaus `.xlsx` šablono patikra) įrašyti tiesiai į `kontekstas.md` skyrių „Teisės aktų reikalavimai“ → `6 priedas`, nekuriant papildomų `.md` failų. Programos kodas ir apskaitos duomenys šio etapo metu nekeisti. Kitas žingsnis – pagal poreikį sukurti atskirą `js/annual-report.js` modulį ir (arba) pradėti VMVT registro importą (`5.1`).


• 2026-12-23: įdiegus metinės ataskaitos HTML pakeitimą pastebėta, kad prarastas preparatų registro HTML blokas ir dviejų modulių įkėlimo eilutės. Atkurti tik šie elementai, palikta metinė ataskaita. Prieš pataisą sukurta GitHub atsarginė šaka `backup-main-2026-12-23-pries-registro-lauku-atkurima` (84a2a82); statinė HTML ID ir modulių eiliškumo patikra sėkminga. Naudotojas pranešė įkėlęs `vmvt-registry` funkciją į Supabase; ryšys iš asistento aplinkos nepasiekiamas, dar reikia realaus bandymo programoje prisijungus. Apskaitos duomenys neliesti.

• 2026-12-23: pataisytas `js/annual-report.js` pagal tikrąją programos duomenų struktūrą (pradinis commit `fbe8f8f`): saugyklų raktai `vet_vaistai_v1` / `vet_gydymai_v1` / `vet_gyvuliai_v1` / `vet_doctor_name`; užpajamavimui naudojama `type === "užpajamavimas"`, data `received_at` (atsarginė `at`), partijos raktas `batch`; gydymams – `treatDb.treatments`, `animal_num`, `withdrawalSpecies` ir griežtas gyvūnų susiejimas pagal `farm_id::number` (nemaišant skirtingų ūkių gyvulių); preparato oficialūs laukai imami iš `medsDb.catalog[med_key].preparationDescription.record` (`id`, `name`, `code`, `packRange`, `extension`, `classif`, `ingredients`, `packs`). Failai `vetas3.html`, `js/supabase.js`, SQL ir preparatų registro moduliai nekeisti. Patikrinta `node --check js/annual-report.js` ir sintetinis Node.js regresinis testas (`ALL_ASSERTIONS_PASSED`: 2025/2026 metų filtravimas pagal `received_at`, `nurašymas` ir vakcinos atmetimas, skirtingų ūkių gyvulių su tuo pačiu numeriu atskyrimas, `ATCvet` / veikliosios medžiagos / reg. Nr. / pakuotės nuskaitymas). Naršyklėje ir su tikra oficialia `vmvt.lrv.lt` `.xlsx` forma dar nebandyta; modulis lieka juodraščiu.



• 2026-12-23: naudotojo SQL patikra parodė, kad nebuvo nei `app_state`, nei `vet_sync_snapshots`. Jis pranešė sėkmingai sukūręs `vet_sync_snapshots` su RLS pagal pateiktą SQL. Vietoje nesuderinamo `app_state` upsert `js/supabase.js` dabar įterpia append-only kopijas su UUID, user_id, store_key, payload JSONB ir queued_at; pakartotinė 23505 klaida laikoma sėkme tik sutikrinus to paties vartotojo įrašo raktą, laiką ir turinį. Senų savininkui priskirtų eilių metaduomenys sutvarkomi, be savininko – tik naudotojui patvirtinus. Kitų paskyrų, klaidos ir naujai pridėti įrašai lieka eilėje. Sintetinis `tests/supabase-snapshots.test.cjs` ir JS sintaksė praėjo; realus įkėlimas dar nepatikrintas, abipusio atsisiuntimo/konfliktų sprendimo nėra. Atsarginė šaka `backup-main-2026-12-23-pries-sync-snapshots` (f00b248f). VMVT ir metinės ataskaitos moduliai nekeisti. Kitas žingsnis – naudotojo JSON atsarginė kopija, puslapio atnaujinimas ir penkių eilės įrašų siuntimo patikra.


• 2026-12-23: realaus `vet_sync_snapshots` bandymo metu Vytas pateikė SQL rezultato ekrano kopiją: po vieną kopiją visiems penkiems raktams (vaistai, gydymai, tiekėjai, gyvuliai, narkotiniai). Įkėlimas patvirtintas; duomenų parsiuntimas ir RLS bandymas su antra paskyra neatlikti. VMVT paieška vis dar grąžino bendrą klaidą. `js/preparation-descriptions.js` išplėsta saugi ryšio diagnostika: tiesioginio VMVT ir Supabase klaidos atskirtos, rodomas HTTP kodas bei tik žinomos serverio klaidų žymos, neviešinamas užklausos turinys, raktai ar kiti duomenys. Sintetinis testas su 401, 502 ir sėkminga atsargine užklausa praėjo. Apskaitos duomenys, `js/supabase.js`, Edge Function šaltinis ir metinė ataskaita nekeisti. Atsarginė šaka `backup-main-2026-12-23-pries-registro-diagnostika`. Kitas žingsnis – atnaujinti programą ir gauti konkretų klaidos kodą realioje paieškoje.

• 2026-12-23: realioje paieškoje naudotojas gavo tiesioginio VMVT CORS klaidą ir Supabase HTTP 502 (`Registry unavailable`). Oficialus `vetvaistai.vmvt.lt` puslapis ir tas pats `/api/med?q=SHOTAPEN&page=1&limit=7&lang=lt` adresas naršyklėje patikrinti: paieška grąžino vieną JSON įrašą, preparato oficiali kortelė atsidarė. Tiksli Supabase → VMVT klaidos priežastis dar nenustatyta. Edge Function papildyta saugia VMVT HTTP kodo, tuščio atsakymo, netinkamo JSON, dydžio ir laiko diagnostika; UI rodo tik patvirtintas klaidų žymas ir skaitinį HTTP kodą. Autentifikavimo, leidžiamų adresų, apskaitos ir sinchronizacijos nekeista. Sintetiniai Edge Function ir UI regresiniai testai praėjo. Reikia perkelti atnaujintą `supabase/functions/vmvt-registry/index.ts` į Supabase ir pakartoti paiešką; jei VMVT grąžina 403, neapeidinėti prieigos ribojimų, svarstyti oficialių atvirų duomenų ir vietinės jungties alternatyvas.

• 2026-12-23: reali VMVT diagnostika patvirtino HTTP 403 iš VMVT į Supabase, tiesiogiai naršyklėje – CORS / ryšio klaida. Naudotojas nutarė rinktis oficialų data.gov.lt atvirą vaistų rinkinį ir lietuviškus PDF iš ES UPD, naudodamas atskirą Cloudflare R2 saugyklą. Sukurtos dvi ES (Standard, privačios) saugyklos pagal naudotojo pranešimą: vet-registry ir vet-backups. Pirmam ryšio bandymui naudotojas sakė išsaugojęs R2_REGISTRY_ACCESS_KEY_ID, R2_REGISTRY_SECRET_ACCESS_KEY, R2_ENDPOINT Supabase Secrets; reikšmės DI nepateiktos. Pridėta nepriklausoma autentifikuota Edge Function r2-registry-check ir vienas laikinas rankinis patikros mygtukas vaisto aprašo skiltyje: į atskirą, ribotos skaitymo ir rašymo prieigos vet-registry įkelia, perskaito bei pašalina tik savo sintetinį mažą failą. Registras, PDF ir apskaitos atsarginės kopijos dar neimportuojamos; sinchronizacija, DB struktūra, žurnalai bei esama VMVT funkcija nepakeisti. Sintetiniai UI ir Edge Function testai (rašymas, skaitymas, bandomojo failo šalinimas, leidimų/konfigūracijos klaidos) praėjo. Reikia diegti naują funkciją Supabase ir išbandyti gyvai, tuomet tęsti vienu mažu žingsniu. Privačių duomenų į R2 šiame etape nesiunčiama.
