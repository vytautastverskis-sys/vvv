## GitHub šalutinių šakų inventorizacija – 2026-12-24

Palyginta su main prieš šį dokumentacijos commit. Nepaleistos šakos (unikalūs commit, ne įrodymas, kad visos funkcijos naujos):
- preparatu-aprasai-2026-12-23: 11 pirmyn / 49 atgal. Python registro jungtis, BAT, preparatų aprašai, sąskaitos, gydymai, išlaukos, testai. Sena šaka; tikrinti funkcijų dubliavimą, nejungti aklai.
- work/vmvt-direct-probe-20261224: 3 pirmyn / 4 atgal. VMVT tiesioginio ryšio diagnostika, Supabase funkcija, katalogo JS, workflow ir testai. Nebūtina paleisti, nes pasirinktas vietinis JSON.
- work-offline-catalog-20261224: 3 pirmyn / 4 atgal. Prioritetas: vietinis JSON importas, IndexedDB, katalogo paieška, testai. Oficialus šaltinis https://data.gov.lt/datasets/5343/ ; failas Veterinariniai_vaistai_2026-12-24.json, 2361 įrašas. JSON neįtrauktas į commit. Ankstesni vietiniai testai pranešti kaip sėkmingi; reali naršyklė ir CI nepatvirtinti. Prieš perkeliant tikrinti skirtumus su main, išsaugoti naujausią dokumentaciją ir veikiančias funkcijas. Katalogas nėra automatiškai susietas su sandėlio kortelėmis.
- Jau main istorijoje (0 unikalių commit): preparatu-integracija-2026-12-23, registro-diagnostika-2026-12-23, registro-korteles-20261223, supabase-bandymas-2026-12-23, supabase-pataisymas-2026-12-23, sync-snapshots-2026-12-23, work/cloud-backup-schedule-2026-12-23, work/full-cloud-backup-first-2026-12-23, work/r2-live-verification-2026-12-23, work/r2-storage-checks-ui-2026-12-23. Tai nepatvirtina funkcijų veikimo ar diegimo.
- backup-* šakos yra ankstesnės būklės kopijos; jų netrinti ir nejungti kaip funkcijų.
Šakų sąrašo pirmame puslapyje 26 šakos, likusio puslapio patikra dar neatlikta. Šiame etape tik dokumentacija, jokio šakų sujungimo ar programos kodo pakeitimo.

# Naujausia darbo santrauka – 2026-12-24

Repozitorija: https://github.com/vytautastverskis-sys/vvv (main). Ankstesnis GitHub tekstas žemiau išsaugotas visas; senesnius teiginius apie įgyvendinimą tikrinti pagal naujausią kodą.

## Patikrinta skaitant kodą (ne vykdymo bandymas)
- js/annual-report.js: metinė antimikrobinių vaistų suvestinė yra paruošiamoji, atrenka tik kind=antibiotikas, skaito užpajamavimą ir gydymus, grupuoja pagal preparatą, sandėlį ir vienetą. Oficialios XLSX formos atitiktis nepatvirtinta; sunaudojimas ir perdavimas neatskirti. Registro duomenys imami iš preparationDescription.record.
- js/app-core.js: 19 rūšių klasifikacijoje sumaišyta farmakologinė grupė, receptinis statusas ir apskaitos kategorija. Vietiniai duomenys saugomi localStorage; persistMany turi vietinio atkūrimo mechanizmą, tačiau debesies sinchronizavimo atomiškumas nepatikrintas.
- js/treatments.js: diagnozė laisvu tekstu, išlaukų taisyklės kopijuojamos į gydymą; nežinoma atskiriama nuo nulio. Aktyvių išlaukų sąrašas remiasi planuojama paskutine doze, todėl gali per anksti nustoti rodyti nepatvirtintą kursą. Faktinio kurso užbaigimo mechanizmas šiame kode nepatvirtintas. Partijų pasirinkimas tikrina likutį ir savininką, tačiau nefiltruoja pagal galiojimo datą.
- js/preparation-open-registry.js: Supabase funkcija vmvt-open-registry, oficialios ES kortelės nuoroda, rankinis PDF įkėlimas po naudotojo patvirtinimo, privatus debesies archyvas pagal versiją, vietinė dokumentų kopija. Automatinis PDF gavimas ir realus R2 veikimas šiuo etapu nepatikrinti.

## Infrastruktūros perdavimas
Supabase ir Cloudflare R2 integracija pradėta. Ankstesnė R2 patikra rodė 403, VMVT tiesioginis ryšys CORS / serverio 403. Vėliau pranešta apie sėkmingą ribotų vet-registry raktų paruošimo workflow, bet realus naudotojo pakartotinis bandymas nepatvirtintas. Atsarginio kibiro jurisdikcijos patikros workflow 43b16cf nepavyko su HTTP 400 kuriant laikiną metaduomenų raktą; tai neįrodo kibiro nebuvimo. Patikrinti faktinius kibirus, jurisdikciją, endpoint ir atsarginių kopijų atkūrimą. Ankstesni pokalbyje atskleisti administravimo raktai turi būti atšaukti; jų neperkelti į dokumentus ar kodą. PDF laikyti atskirai nuo apskaitos duomenų. Sinchronizavimo ir atsarginių kopijų veikimo nelaikyti įrodytu be testų.

## Darbo žurnalas
2026-12-24: atlikta dalinė statinė kodo peržiūra. Faktinių Vytui priklausančių sandėlio ir gydymo įrašų neturėta, registro failo Veterinariniai_vaistai_2026-12-24.json pilnas sutikrinimas nepatikrintas. Konkrečių vaistų klaidų sąrašas dar nesudarytas. Programos kodas nekeistas. Nauji darbai aprašyti readme.txt; teisiniai klausimai atskirti funkcijų apraše. Tęsti nuo duomenų sutikrinimo, ne nuo aklo perrašymo.
2026-12-23 (šaka `work/bidirectional-sync-20261223`, pradinis commit `8ccd866`): `js/supabase.js` išplėstas į abipusį sinchronizavimą ant esamos `vet_sync_snapshots` lentelės (be SQL/RLS pakeitimų). Pridėtas automatinis naujesnių kopijų parsisiuntimas (prisijungus, grįžus ryšiui, grįžus į kortelę ir periodiškai kas 60 s), 3 krypčių saugus sujungimas nesikertantiems įrašams (gydymai, gyvuliai/ūkiai, tiekėjai), privaloma konfliktų apsauga ir peržiūros langas („Konfliktai“) lygiagrečiai pakeistiems vaistų likučiams (su judėjimų sujungimu ir rankiniu likučio koregavimu), narkotinių vaistų žurnalui ar tam pačiam įrašui, aiškus būsenos tekstas neprisijungus („Išsaugota įrenginyje – laukiama sinchronizavimo“) ir neeilinių vietinių duomenų įkėlimas. Prijungta prie `main` (`be4b66d`, `752c947`; atsarginė šaka `backup-main-2026-12-23-pries-abipusi-sinchronizavima`).
2026-12-24: naudotojo prašymu šaka `work-offline-catalog-20261224` (`11e7371`) sujungta į `main` (atsarginė šaka `backup-main-2026-12-24-pries-vietini-kataloga`). Prijungtas `js/registry-catalog.js`, katalogo skydelis `vetas3.html` ir abu katalogo testai (`tests/registry-catalog.test.cjs`, `tests/registry-catalog-import.test.cjs`). Visi 14 vietinių testų ir `node --check js/*.js` praėjo; gyvas `vmvt-open-registry-live.test.cjs` grąžino išorinio `data.gov.lt` serverio HTTP 502 (vietinis JSON failo importas nuo šio serverio nepriklauso). Gyvas JSON failo įkėlimo bandymas naršyklėje dar neatliktas.
2026-12-24 (šaka `work/vmvt-batch-downloader-20261224`): sukurtas savarankiškas paketinis VMVT vaistų kortelių ir oficialių PDF parsiuntėjas `vmvt_parsiuntejas.py` (be išorinių priklausomybių, tik Python 3) ir Windows paleidėjas `Paleisti_VMVT_parsiunteja.bat`. Nuskaito vaistus iš programos JSON kopijos (`vet_kopija_*.json`), `data.gov.lt` JSON arba `.txt` sąrašo, mandagiai (1,2 s pauzė) parsiunčia VMVT korteles bei lietuviškus PDF į `vmvt_duomenys/` (`korteles/`, `pdf/`, `suvestine.json`, `vmvt_paketas_YYYY-MM-DD.zip`) su pratęsimo (resume) apsauga ir dviprasmių/netinkamų failų atskyrimu. Pridėtas sintetinis testas `tests/vmvt-batch-downloader.test.cjs`; sujungta į `main` (`7a69612`).
2026-12-24 (šaka `work/vmvt-bundle-import-20261224`): pridėtas vieno paspaudimo VMVT `.zip` paketo įkėlimas į įrenginį ir privačią R2 `vet-registry` saugyklą (`js/vmvt-bundle.js`, mygtukai `vetas3.html` katalogo skiltyje ir `bundle-*` galiniai taškai `supabase/functions/vmvt-open-registry/index.ts`) bei „Atsisiųsti VMVT paketą iš debesies“ telefonui. Pridėtas testas `tests/vmvt-bundle.test.cjs`; visi 16 vietinių testų ir `node --check js/*.js` praėjo; sujungta į `main` (`8b62736`).
2026-12-24 (šaka `work/catalog-withdrawal-prefill-20261224`): „Preparato aprašas“ skiltyje pridėtas automatinis oficialaus teksto parodymas iš vietinio VMVT JSON katalogo ir mygtukas „Užpildyti išlaukų lentelę iš katalogo (peržiūrai)“ (`js/catalog-withdrawal-assist.js`, `js/medicine-ledgers.js`, `vetas3.html`). Užpildomas tik redaguojamas juodraštis (rūšis, būdas, produkcija, trukmė, val./par.), nežinomos reikšmės ir pieno draudimas niekada nepaverčiami nuliu; išsaugoma tik gydytojui patvirtinus. Pridėtas testas `tests/catalog-withdrawal-assist.test.cjs`; visi 17 vietinių testų praėjo (`fb26f43`).
2026-12-24 (šaka `work-fix-catalog-withdrawal-assist-20261224`, atsarginė šaka `backup-main-2026-12-24-pries-islauku-pataisyma`): sutvarkyta, kodėl išlaukų pagalbinis blokas nesirodė naršyklėje – pridėtas versijos žymeklis `?v=20261224b` (`vetas3.html`) prie `catalog-withdrawal-assist.js` ir `medicine-ledgers.js`, `js/catalog-withdrawal-assist.js` išplėstas skaityti ir kortelėje jau priskirtą `preparationDescription` (tiek `openData.raw`, tiek struktūrizuotą `routes`), pridėtas tiesioginis JSON katalogo įkėlimo mygtukas bei paieškos laukelis pačioje „Išlaukos“ skiltyje, automatinis persipiešimas įkėlus katalogą, galvijų išlaukų prioritetas kelių rūšių tekste, išmanus pavadinimo valymas ir brūkšnelių nepaisanti paieška `js/registry-catalog.js`. Nežinomos reikšmės ir draudimai toliau lieka `null` (niekada `0`), niekas neišsaugoma be gydytojo patvirtinimo. Išplėstas `tests/catalog-withdrawal-assist.test.cjs`; visi 17 vietinių testų ir `node --check js/*.js` praėjo (`e735b6e`).
2026-12-24 (šaka `work-eu-upd-withdrawals-20261224`, atsarginė šaka `backup-main-2026-12-24-pries-es-upd-islaukas`): naudotojo prašymu vietoj VMVT atvirų duomenų nepilno teksto pridėtas vieno mygtuko struktūrizuotų išlaukų paėmimas tiesiai iš oficialios Europos Sąjungos veterinarinių vaistų bazės EMA UPD (`https://medicines.health.europa.eu/veterinary/lt/<med_id>`): `type: "upd-card"` galinis taškas `supabase/functions/vmvt-open-registry/index.ts` (su atminties ir paskyros privačios R2 `accounts/<user>/upd/<id>.json` talpykla), vieno paspaudimo mygtukas „Paimti ir užpildyti išlaukas iš oficialios ES bazės“ ir varnelė „Tik galvijams“ `js/catalog-withdrawal-assist.js`, vienaskaitos/daugiskaitos rūšių suvienodinimas (`Galvijai` ↔ `Galvijas`) `js/withdrawals.js` ir `js/medicine-ledgers.js`, automatinis vienintelio naudojimo būdo parinkimas bei greiti būdo mygtukai gydymo formoje `js/treatments.js` (taip pat pataisyta `openData` kortelių rankinių išlaukų išsaugojimo patikra `saveTreatmentWithdrawalRules`), klaidos lietuvių kalba `js/preparation-open-registry.js`, versijos žymeklis `?v=20261224c` `vetas3.html`. Draudimai (`no withdrawal period`, `Do not use...`), dviprasmybės ir nežinomi vienetai lieka `null` (niekada `0`); niekas neišsaugoma be gydytojo patvirtinimo. Pridėtas `tests/upd-withdrawals.test.cjs`; visi 18 vietinių testų ir `node --check js/*.js` praėjo (`d2f6039`).
2026-12-24 (šaka `work-ai-withdrawal-reader-20261224`, atsarginė šaka `backup-main-2026-12-24-pries-di-islauku-skaitytuva`): naudotojo prašymu „Preparato aprašas → Išlaukos“ skiltyje (`js/catalog-withdrawal-assist.js`, `vetas3.html?v=20261224d`) įdiegta paprasta 2 mygtukų eiga be jokių valstybinių serverių blokavimo: (1) „Atidaryti vaistą VMVT registre“ (atidaro tiesiai VMVT kortelę arba registrą su švariu nukopijuotu pavadinimu, nuvalius `*` ir dozes), (2) „Įkelti parsisiųstą PDF (išsaugos ir užpildys išlaukas)“ – išsaugo originalų PDF lapelį vietinėje IndexedDB saugykloje (`prepCacheDocument`, kad veiktų be interneto su mygtuku „Atidaryti išsaugotą PDF“) ir per esamą DI raktą (`callClaude`) užpildo redaguojamą išlaukų lentelės juodraštį (draudimai ir nežinomos reikšmės visada lieka `null`, niekada `0`, niekas neišsaugoma be gydytojo patvirtinimo). Išplėstas `tests/catalog-withdrawal-assist.test.cjs`; visi 18 vietinių testų ir `node --check js/*.js` praėjo.


---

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
**Cloudflare R2 patikra (2.1 ir 5.1 papildymas) – įgyvendinta, sintetiškai išbandyta.** Nustatymuose vienu mygtuku tikrinamos abi privačios ES saugyklos (`vet-registry` ir `vet-backups`). Abi saugyklas naudotojas 2026-12-23 gyvai patikrino programėlėje: abiejose bandomasis failas įrašytas, nuskaitytas ir pašalintas. Patikra nekuria apskaitos kopijų. Duomenų atkūrimas iš debesies, kopijų tvarkaraštis ir registro/PDF importas į R2 dar neįgyvendinti.
**Pilnos atsarginės kopijos (2.1 papildymas) – sutarta, įgyvendinama dalimis.** Vytas 2026-12-23 patvirtino: Cloudflare R2 kasdienė viena atnaujinama kopija ir savaitinės kopijos, Supabase mėnesinės kopijos; savaitinių ir mėnesinių kopijų istorija iki 3 mėnesių. Jei turinys nesikeičia, be reikalo nekopijuoti (bet turi būti pirmoji patikrinta kopija kiekvienoje saugykloje). Skirtingų saugyklų kopijų neatnaujinti tą pačią dieną. Įtartinai sumažėjus duomenims – stabdyti automatiką, saugoti ankstesnę kopiją ir perspėti; naujos kopijos vientisumą patikrinti prieš leidžiant pakeisti seną. Apskaitos žurnalų netrinti. Pirmas žingsnis – viena nekintanti pilna R2 kopija ir atsisiuntimas iš privačios saugyklos. Grafikas, senų kopijų rotacija, mažėjimo slenkstis ir Supabase mėnesinė kopija dar neįgyvendinti.
**Automatinės debesies kopijos – įgyvendinta, sintetiškai išbandyta, reikia gyvo bandymo.** Patvirtinus pagrindinį įrenginį, programa tikrina visų penkių vietinių JSON dalių vieną pilną kopiją kartą per Vilniaus kalendorinę dieną, kai programėlė atidaryta ir prisijungusi prie interneto; neprisijungus atidedama. Mėnesinę kopiją kuria nuo pirmo mėnesio trečiadienio pirmą pasiekiamą dieną, kitomis dienomis Cloudflare kasdienę ir pirmą kartą per savaitę savaitinę; nekopijuoja nepasikeitus turiniui, saugyklų neatnaujina tą pačią dieną. Kasdienė kopija – nuoroda į patikrintą naują nekintamą objektą; savaitinės iki 13 ir mėnesinės iki 3 (senesnės šalinamos tik po naujos patikrintos kopijos, nekeičiant žurnalų; jei nėra pokyčių, išlaikoma paskutinė gera kopija). Pirmoji rankinė kopija papildomai išlieka. Mėnesiniai JSON saugomi privačiame Supabase Storage `vet-monthly-backups-v1`, ne Postgres lentelėje; DB tik nedideli kopijų metaduomenys. Įtartinas duomenų sumažėjimas (bet koks nuolatinių žurnalų/tiekėjų įrašų skaičiaus mažėjimas, bent 25 % ūkio/gyvulių/katalogo/partijų įrašų sumažėjimas) blokuoja automatiką be ankstesnių kopijų rotacijos. Ribinė vienos nekompresuotos kopijos apimtis kol kas 5 MiB; rodomas dydis ir perspėjama nuo 4 MiB. Nėra automatinio įrenginio pakeitimo ir užblokavimo nepaisymo – atskirai sutarti, jei prireiks. Neįgyvendinta pilna dvikryptė sinchronizacija; kopijuoti tik pagrindinį įrenginį.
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

• 2026-12-23: `r2-registry-check` įdiegta per oficialią Supabase Management API iš `.github/workflows/deploy-r2-registry-check.yml`; atsakymas HTTP 201, funkcija ACTIVE, JWT patikra įjungta. Pirmas naudotojo R2 testas grąžino PUT HTTP 403. Per vienkartinį GitHub Actions veiksmą `provision-r2-runtime.yml` sukurtas atskiras, tik ES `vet-registry` objektams skaityti ir rašyti skirtas nuolatinis raktas. Tikras AWS S3 API PUT/GET/DELETE bandymas praėjo; trys `R2_REGISTRY_ACCESS_KEY_ID`, `R2_REGISTRY_SECRET_ACCESS_KEY`, `R2_ENDPOINT` reikšmės išsaugotos Supabase (HTTP 201), reikšmės neįrašytos į repo ar žurnalus. Atskiras `vet-backups` ES testas nepavyko; ankstesni du nenaudoti bandomieji raktai atšaukti, atsarginių kopijų raktai dar neišsaugoti. Saugyklos vietos diagnostika dar nepatvirtinta. Reikia pakartoti R2 patikrą pačioje programoje ir nustatyti faktinį `vet-backups` pavadinimą/jurisdikciją. Laikini `SUPABASE_ACCESS_TOKEN` ir `CLOUDFLARE_SETUP_TOKEN` yra GitHub Actions Secrets; atšaukti po integracijos užbaigimo, nepainioti su veikiančiais R2 runtime raktais. VMVT duomenų importas, PDF ir atsarginių kopijų tvarkaraštis dar neįgyvendinti. Jokie apskaitos įrašai ar SQL nebuvo keičiami.

• 2026-12-23: naudotojas patvirtino sėkmingą gyvą `vet-registry` R2 bandymą ir pranešė sukūręs atskirą `vet-backups` prieigos raktą bei išsaugojęs `R2_BACKUPS_ACCESS_KEY_ID` ir `R2_BACKUPS_SECRET_ACCESS_KEY` Supabase Secrets (reikšmių į kodą nedėti). Atskira `r2-backups-check` funkcija (commit 5b5743c) ir rankinis diegimo veiksmas (a5d4576) įdiegti; GitHub Actions run 51429045189 baigtas sėkmingai. Kodo commit 3a91edf0a11a2f4eb83b11c9c22ca25df25e724b: `vetas3.html` nustatymuose pridėtas mygtukas „Patikrinti debesies saugyklas“, mažas nepriklausomas `js/r2-storage-checks.js` modulis ir `tests/r2-storage-checks.test.cjs`. Mygtukas veikia tik paspaudus ir prisijungus, atskirai tikrina abi saugyklas, klaidos neblokuoja kitos patikros, rodomi tik saugūs klaidų tipai ir HTTP kodai. Išsaugotas ankstesnis vaistų registro mygtukas. Node.js sintaksė ir šeši sintetiniai testai praėjo (abiejų patikrų sąsaja, vienos saugyklos klaida, neprisijungimas, neprisijungus prie interneto, pakartotinis paspaudimas, duomenų sinchronizavimo bei preparatų regresiniai testai). `js/supabase.js`, SQL, Edge Functions, gydymų ir atsargų apskaitos kodas nekeisti; tikri duomenys nenaudoti. Kitas žingsnis – atnaujinti GitHub Pages programėlę, prisijungti ir vienu mygtuku gyvai patikrinti abi saugyklas. Tik po sėkmingos patikros kurti registro importą bei atskirai suderinti ir testuoti automatines atsargines kopijas; šis mygtukas pats dar nekopijuoja duomenų.

• 2026-12-23: GitHub Pages diegimas 51430191338 baigėsi sėkmingai. Vytas pateikė tikros programėlės bendro R2 patikros mygtuko rezultatą: abu `vet-registry` ir `vet-backups` PUT/GET/DELETE bandymai pavyko. Apskaitos kopijų dar nekurta. Kitame etape prieš įjungiant automatiką reikia patvirtinti kopijų grafiką, vienos nuoseklios visų penkių saugyklų kopijos šaltinį, tikrinimą nuo staigaus duomenų sumažėjimo, kopijų atskyrimą pagal paskyrą, neperrašymą tą pačią dieną abiejose saugyklose ir atkūrimo bandymą. Ankstesnė `vet_sync_snapshots` sistema saugo atskirų saugyklų istoriją, ne vieną atomiškai išsaugotą visos apskaitos kopiją. Nenaudoti aklai penkių naujausių atskirų įrašų kaip patikrintos visos apskaitos būsenos. Dabartinio sinchronizavimo ar SQL nekeisti be atskiro bandymo.

• 2026-12-23: b06e23926c06dd0a8db17f22c80c8248a1075d04: įdiegiamas pirmosios pilnos debesies kopijos etapas: `js/cloud-backup.js`, `vetas3.html` mygtukai „Sukurti pirmą debesies kopiją“ ir „Atsisiųsti debesies kopiją“, `supabase/functions/vet-backup-first/index.ts`, atskiras diegimo veiksmas `.github/workflows/deploy-vet-backup-first.yml`, `tests/cloud-backup-first.test.cjs`. Vienu sinchroniniu skaitymu paimamos penkios vietinės JSON duomenų dalys tiesiogiai iš localStorage; netinkama ar trūkstama dalis nekeičiama tuščia. Prieš pirmą siuntimą patvirtinama paskyra; serveris tikrina JWT bei naudotojo ID, leidžia tik privačią `vet-backups/account-backups/v1/<user-id>/first.json` vietą, įrašo tik jei objektas dar neegzistuoja (If-None-Match: *), nuskaito ir sulygina SHA-256, patikrina JSON struktūrą. Nuorodos ir atsakymai neatskleidžia slaptų raktų, GET apsiriboja savo paskyra, nėra DELETE ir automatinio atkūrimo. Apimtis iki 5 MiB JSON vienam bandymui; oficialūs PDF ir API raktai neįtraukiami. Vietinis atsisiuntimas suderinamas su esamo JSON atkūrimo formatu. Patikrinta Node.js sintaksė ir 7 sintetiniai testų failai: naujos kopijos testas, neprisijungimas, kitos paskyros atskyrimas, dydis, korupcija, pakartotinas įrašymas, atsisiuntimas ir 6 ankstesni regresiniai testai. Atsarginė šaka `backup-main-2026-12-23-pries-pilna-debesies-kopija` (2c0cd4d). Supabase SQL, sinchronizavimo, registrų ir apskaitos logika nekeista. Reikia gyvai patikrinti funkcijos diegimą, pirmąją kopiją ir jos atsisiuntimą; atkurti tik bandomojoje izoliuotoje aplinkoje, ne realioje apskaitoje. Automatinio kopijavimo dar neįjungti, kol nėra patikrintas šis pagrindas.

• 2026-12-23: Vytas pranešė, kad pirmoji pilna debesies kopija veikia ir diegimas žalias; faktinio failo turinio asistentas nematė. Commit 11a7fc614afe8206b3221ed2d30684d25987e3f8 pridėtas `supabase/functions/vet-backup-auto/index.ts`, `supabase/backup_schedule.sql` (atskira `vet_backup_state_v1` metaduomenų lentelė, tiesioginė kliento prieiga uždrausta; atskira ribojanti RLS politika tik naujai mėnesinių kopijų saugyklai), `js/auto-backup.js`, atskiras nustatymų blokas `vetas3.html`, du sintetiniai testai ir vienkartinis diegimo veiksmas `.github/workflows/deploy-vet-backup-auto.yml`. Serverio JWT patikra, nuoseklios pilnos kopijos struktūros validacija, SHA-256, kopijų kalendorinis planas, vardai iš autentifikuoto naudotojo, CAS nuomos užraktas, saugus ankstesnių nekintamų objektų išlaikymas iki naujų patvirtinimo, kopijų atsisiuntimas ir atsargus rotavimas. Įdiegimo metu naujos automatikos nepradėti be naudotojo paspaudimo „Įjungti šiame įrenginyje“. Devyni sintetiniai testų failai praėjo (įskaitant pirmą kopiją, dienų atskyrimą, dublių/korupcijos ir sumažėjimo apsaugą, kitos paskyros atskyrimą, rotaciją ir UI patvirtinimą); SQL ir realios naujos Edge Function vykdymo rezultatus patikrinti diegimo metu. Atsarginė šaka `backup-main-2026-12-23-pries-automatines-kopijas` (49f315a). Esami sinchronizavimo, vaistų, gydymų ir registro kodai nepakeisti. Kitas žingsnis – patikrinti, ar diegimas sėkmingas, programa veikia pagrindiniame įrenginyje, galima įjungti kopijas, atsisiųsti patvirtintą kopiją bei patikrinti JSON peržiūrą neatkuriant tikros apskaitos. Vėliau atskirai tikrinti realų kasdienį ir savaitinį grafiko perėjimą, mėnesinės kopijos rotaciją ir `vet_sync_snapshots` kaupimosi dydį. Aktyvių žurnalų ir ankstesnių sinchronizacijos kopijų automatiškai netrinti.


• 2026-12-23: Pridėtas atskiras VMVT atvirų duomenų integracijos modulis `vmvt-open-registry` iš oficialios https://data.gov.lt/datasets/5343/ (CC BY 4.0), nes senoji tiesioginė VMVT sąsaja grąžina HTTP 403. Tik užpajamuotų / anksčiau užpajamuotų vaistų kortelės pasirenkamos rankiniu patvirtinimu, pilna pirminė eilutė saugoma paskyros privačioje R2 `vet-registry` saugykloje, pagal vaisto ID ir registro versiją, tik patvirtinus. Atvirų duomenų išlauka yra nestruktūrizuotas tekstas: automatiškai neperkelti į gydymo taisykles, išsaugoti ankstesnes taisykles, rankines taisykles įvesti tik patikrinus originalų dokumentą. Oficiali ES kortelė ir PDF nuoroda: https://medicines.health.europa.eu/veterinary/lt/<med_id>. Oficialus PDF atsisiunčiamas naudotojo (svetainė gali prašyti patvirtinti, kad žmogus), tada įkeliamas ir patvirtinamas; privatus R2 failas tikrinamas SHA-256 ir gali būti atsisiunčiamas į IndexedDB kitame įrenginyje, neįtraukiamas į apskaitos sinchronizaciją. Naujausia PDF versija siejama su konkrečia registro kortelės versija, ankstesnis failas netrinamas. Maks. 10 MiB PDF. Paskyra atskiriama autentifikuotu naudotojo ID, SQL ir sinchronizacijos bei kopijų logika nekeista. Sintetiniai naujos funkcijos ir UI testai bei ankstesni du preparatų testai praėjo. Reikia gyvai patikrinti Edge funkcijos diegimą, trijų žinomų vaistų paiešką ir PDF įkėlimą/skaitymą per naudotojo paskyrą. Atsarginė šaka backup-before-open-registry-20261223 (f680bff8e80e3378f41b4fff1b1f0a71bd6f0b08).
• Telefono ir kompiuterio pilna dvikryptė sinchronizacija dar neįgyvendinta: dabartinis js/supabase.js siunčia lokalius duomenis, bet nesujungia įrenginių būsenų. Projektuoti atskiru etapu, išsaugant autonominį darbą, konfliktų sprendimą ir atomines gydymo/atsargų operacijas; neperrašyti viso žurnalo kitu įrenginiu ir nedubliuoti nurašymų.

• 2026-12-23: Vytas pranešė, kad R2 ryšys veikia, bet atvirų VMVT duomenų paieška grąžina HTTP 400. Gyvai atkartota: nginx atmeta užkoduotą / (pvz. mg/ml), o registras skiria didžiąsias ir mažąsias raides bei pavadinimo skyrybą. Paieškos sprendimas pakeistas: užklausa į oficialų registrą yra fiksuotas viešų metaduomenų select (ID, versija, pavadinimas, registracijos numeris, registruotojas, būsena); gyvai 2361 eilučių, apie 805 kB. Tik laikina 10 min. Edge funkcijos atminties talpykla, jokios viso registro kopijos R2/Supabase DB/telefone; klientui grąžinama po 7 kandidatus. Paieška nepriklauso nuo raidžių dydžio, atpažįsta registracijos prefiksą, stiprumą ir skyrybą nepaiso tik kandidatų paieškoje; jei tikslaus pavadinimo nėra, ribotos taisybos atstumo paieška pateikia aiškiai pažymėtus panašius variantus, niekada automatiškai nesieja ir nekeičia išlaukų. Tiksliai kortelei taikomas med_id; HTTP 400 atveju oficialus objekto GET pagal _id, tikrinant tapatybę. Gyvi viešos sąsajos testai patvirtino SHOTAPEN/shotapen/sHoTaPeN (1), ENROTRON 100 mg/ml (3), PENSTREP 400 (2), LT/2/02/1393/001 (1), SHOTAPNE (panašus Shotapen) ir tikslų kortelės gavimą. Sintetiniai ankstesni testai taip pat praėjo. Paskyros R2, paskyrų, sinchronizacijos, atsargų ir žurnalų logika nepakeista; dar patikrinti realiai prisijungus prie pagrindinės programos, po sėkmingo diegimo. Atsarginė šaka backup-before-registry-search-fix-20261223.

• 2026-12-24: Pakeitimai iki pradarytų flakonų sekimo ir pats pradarytų flakonų sekimo modulis:
  - Dozavimo skaičiuoklė ir 11 skilties žurnalo formatas (`71e75c2`, `js/dosage-calculator.js`, `js/treatments.js`): skaičiuoja `ml/kg`, `mg/kg` (tik su žinomu stiprumu), kelių dienų kursą, grupinį kiekį ir įspėjimą dėl maks. tūrio į 1 vietą; neleidžia spėlioti trūkstamų duomenų.
  - Orientacinis galvijų svoris pagal amžių, veislę (pieninė / mėsinė) ir lytį, paslėpti pasikartojantys kurso/dozavimo laukai išskleidžiamoje eilutėje (`9f46a3f`), vienas bendras gyvulio (-ių) filtras su amžiaus intervalu 0,1 mėn. tikslumu (`2a35ef2`, `bb6b0a1`).
  - Sąskaitų automatinis pavertimas iš `vnt` į `ml/g` pagal `pack_size`/`pack_unit` (išlaikant sąskaitos sumą), esamų partijų konvertavimo mygtukas su peržiūra ir patvirtinimu, pilnų + praimtų pakuočių išskaidymas (`b7fde72`).
  - Atskirų pradarytų flakonų (`F1`, `F2`, …) ir termino po atidarymo sekimas (`js/opened-vials.js`, `vetas3.html`, `js/medicine-ledgers.js`, `js/treatments.js`, `js/narcotics.js`, `js/settings-backup.js`, `tests/opened-vials.test.cjs`): atidarymo laikas saugomas kiekvienam flakonui atskirai; gamintojo galiojimo data niekada nepratęsiama; pasibaigę flakonai nesiūlomi gydymui ir rodomi atskirai kaip tvarkytinas likutis; nurašymas atliekamas tik su patvirtinimu, priežastimi ir gydytojo vardu (`type: "nuostolis"`); rankinis flakono atidarymas prieš gydymą nekeičia partijos likučio; pataisyta klaida `saveM(mDb)` → `persist(STORE_M, mDb)`; gydymo patvirtinime pridėta apsauga nuo dvigubo paspaudimo (`tCommitBusy`) ir išankstinė visų eilučių patikra ant kopijos; narkotiniams vaistams atšaukus nepanaudotą kiekį flakonas atkuriamas kaip `open` (neužsandarinamas). Pridėtas `b.openedVials` tikrinimas atkuriant atsarginę kopiją. Atsarginė šaka `backup-main-2026-12-24-pries-praimtus-flakonus`. Patikrinta sintaksė (`node --check js/*.js`) ir 21 vietinis sintetinis testas (įskaitant naują `tests/opened-vials.test.cjs`).

• 2026-12-25: Pradarytų flakonų saugos pataisos po 5921506. Fizinis, tinkamas, pasibaigęs ir tikslintinas kiekiai atskirti; nežinomas terminas ar senas nepriskirtas dalinis likutis (išskyrus aiškiai patvirtintą papildomo termino netaikymą) nebesiūlomas pakartotinai naudoti. Pradėjus naują pakuotę faktiško panaudojimo metu, nežinomas likutis blokuojamas, kol patikslinama. Niekada nepratęsti jau fiksuotos ankstesnės galiojimo ribos, nespėti atidarymo laiko; patikra prieš gydymo peržiūrą ir įrašymą, apsauga nuo kito ūkio partijos, netinkamo laiko, pakeisto paskirstymo ir vėlesnių judėjimų. Neatitinkančių sumų partija blokuojama (jokių automatinių duomenų taisymų). Narkotinio vaisto antras tvirtinimas tikrina faktinį pirmos dozės laiką, kol jo nėra — taisyti tik tą eilutę; rezervuotiems kiekiams pakuočių korekcijos ir nurašymas blokuojami. Nurašyti nuostoliai įtraukti į narkotinių vaistų žurnalą, atšaukimo grąžinimai nebegali atkurti jau sunaikinto flakono ar viršyti talpos. Biocidų nurašymams tas pats pakuotės tikrinimas ir faktinis laikas. Atkūrimo JSON tikrinama flakonų ir partijos sumų bei būsenų atitiktis. Sinchronizavimo modulyje tik siaura apsauga: dviejų besiskiriančių flakonų istorijų negalima sujungti vien bendro kiekio korekcija; abi versijos paliekamos konfliktų peržiūroje, galima atsisiųsti JSON. SQL, Supabase/R2 nustatymai, debesies kopijų tvarkaraštis ir tikri apskaitos įrašai nekeisti.
  Patikra: 22 vietinių automatinių testų failai (be gyvo VMVT tinklo testo), įskaitant plėstus flakonų, dvikrypčio sinchronizavimo ir tikrų gydymo/narkotinio nurašymo mygtukų testus su imituotu DOM bei testiniais duomenimis. Sintaksės patikra visiems JS moduliams. Tikros naršyklės vykdomojo failo šioje aplinkoje nėra, todėl gyvas telefono/kompiuterio bandymas ir reali debesies sinchronizacija dar nepatikrinti. Likusios užduotys: mišrių pakuočių dydžių ir vienetų susiejimas sąskaitose, senų judėjimų migracija, dozavimo skaičiuoklės taisyklių patikra, atsekama inventorizacijos korekcija nesuderintai partijai bei flakonų konfliktų suderinimas. Teisės aktų naujos redakcijos šiame techniniame etape nevertintos.

• 2026-12-25: Atskirtas vaistų klasifikavimas (`js/app-core.js`, `vetas3.html`, `js/medicine-ledgers.js`, `js/invoices.js`, `js/annual-report.js`, `tests/drug-classification.test.cjs`):
  - Atskirti trys laukai preparato kortelėje: `pharmaGroup` (paskirties / farmakologinė grupė), `rxStatus` (receptinis / nereceptinis / tik vet. gydytojui / narkotinis / psichotropinis / netaikoma) ir `atcvet` (ATCvet kodas, automatiškai pildomas iš PDF lapelio ar registro).
  - Likučių lentelėje vietoj vieno `Rūšis` stulpelio rodomi du atskiri stulpeliai: `Paskirtis / rūšis` ir `Statusas`.
  - Išsaugoti visi 6 esami filtrai ir visi istoriniai įrašai (`syncLegacyKindFromClassification` palaiko suderinamumą).
  - Atnaujinta metinė antimikrobinių ataskaita (`js/annual-report.js`): atpažįsta antimikrobinius preparatus pagal `pharmaGroup === "antimikrobinis"`, `kind === "antibiotikas"` ir oficialius antimikrobinius ATCvet kodus (`QJ01`, `QJ51`, `QA07AA`, `QG01AA`, `QG51AA`, `QP51AG`), taip pat skaito `card.atcvet` ir `card.leafletData`. Atsarginė šaka `backup-main-2026-12-25-pries-klasifikacija`. Patikrinta sintaksė ir 23 vietiniai sintetiniai testai.

• 2026-12-25: Visų vaistų kortelių sutikrinimas su vietiniu oficialiu VMVT JSON katalogu (`js/registry-reconcile.js`, `js/registry-catalog.js`, `vetas3.html`, `tests/registry-reconcile.test.cjs`):
  - Skiltyje „Oficialus vaistų katalogas“ pridėtas mygtukas „Sutikrinti visus vaistus su VMVT katalogu“ ir filtras „Rodyti tik neatitikimus ir neaiškumus“.
  - Saugus siejimas: pirma pagal stabilų VMVT registro ID, tada pagal registracijos Nr., ir tik tada siūlomi kandidatai pagal pavadinimą + stiprumą / formą (keli stiprumai ar neaiškūs atitikmenys niekada nesiejami automatiškai).
  - Lentelėje rodoma: esama reikšmė vs oficiali VMVT reikšmė (registracijos būsena su ryškiu įspėjimu sustabdytoms/panaikintoms, registracijos Nr., teisinis statusas, ATCvet kodas, paskirties grupė, forma ir pastabos dėl pakuotės).
  - Biocidai ir ūkio/darbo priemonės atskiriami pagal kategoriją (ne pagal ATCvet trūkumą — vaistai be ATCvet lieka tikrinami).
  - Nieko automatiškai nekeičia; paspaudus „Pritaikyti kortelei“ atnaujinama tik konkreti kortelė (neliečiant likučių, išlaukų ar gydymų istorijos). Atsarginė šaka `backup-main-2026-12-25-pries-vmvt-sutikrinima`. Patikrinta sintaksė ir 24 vietiniai sintetiniai testai.

• 2026-12-25 (užrašyta ateičiai): **Biocidų registras ir tikrinimas (NVSC)** — ateityje sutvarkyti atskirą biocidinių produktų (dezinfekantų, rodenticidų, aplinkos insekticidų) autorizacijos liudijimų ir registracijos būsenos tikrinimą pagal NVSC biocidinių produktų registrą (atskirai nuo VMVT veterinarinių vaistų registro).

• 2026-12-25: Vieno paspaudimo oficialaus VMVT vaistų katalogo atnaujinimas internetu tiesiai į vietinę IndexedDB (`js/registry-catalog.js`, `vetas3.html`, `supabase/functions/vmvt-open-registry/index.ts`, `tests/registry-catalog-online.test.cjs`):
  - Skiltyje „Vaistai → Oficialus vaistų katalogas“ pridėtas mygtukas „Atnaujinti katalogą internetu“, o rankinis JSON failo įkėlimas („Įkelti JSON failą rankiniu būdu“) paliktas kaip atsarginis variantas.
  - Dviejų lygių saugus parsiuntimas (`refreshOnline`): pirmiausia bandoma tiesiogiai iš `data.gov.lt` JSON; jei naršyklę riboja CORS ar tinklas, automatiškai persijungiama į Supabase Edge funkciją `vmvt-open-registry` (`catalog-page`), kuri išplėsta perduoti ir `atcvet`, `ingredients`, `registrationDate`, `holder`.
  - Nepavykus ryšiui, nutrūkus siuntimui ar katalogui netikėtai sumažėjus (>25 %), ankstesnė IndexedDB kopija niekada neliečiama ir programa toliau sklandžiai naudoja turimą katalogą. Atsarginė šaka `backup-main-2026-12-25-pries-katalogo-atnaujinima`. Patikrinta sintaksė (`node --check js/*.js`) ir visi 25 vietiniai sintetiniai testai.


• 2026-12-26 (šaka `work/auto-vmvt-catalog-20261226`): tęsiamas `feat/online-catalog-refresh` (bazė 8216b93). Automatinis viešo JSON katalogo atnaujinimas atidarytoje, matomoje programoje: po 15 s nuo paleidimo, pasenus 24 val., patikra kas valandą, atsinaujinus ryšiui ar grįžus į kortelę; po nesėkmės naujas automatinis bandymas ne anksčiau kaip po valandos. Rankinis atnaujinimas ir importas lieka. Edge katalogo atsakyme pridėti visi trūkstami atvirų duomenų laukai, nepilni ar susidubliavę atsakymai neperrašo katalogo. PDF, apskaita, gydymų istorija ir vaistų kortelės automatiškai nekeičiamos. Pakeisti js/registry-catalog.js, vetas3.html, supabase/functions/vmvt-open-registry/index.ts, tests/registry-catalog-online.test.cjs ir tests/registry-catalog.test.cjs. Trys vietiniai katalogo testai ir JS sintaksė praėjo, tikras tinklo / naršyklės bei Supabase diegimas dar nepatvirtinti (vietinė HTTP užklausa negavo atsakymo per 10 s). Periodinis foninis darbas uždarius programą šiame etape nenumatytas; istorinių registro versijų palyginimas ir PDF pokyčių nustatymas paliekami atskiram etapui.

• 2026-12-26: Vyto prašymu `work/auto-vmvt-catalog-20261226` perkeltas į `main` (7c24e819; atsarginė šaka `backup-main-2026-12-26-pries-auto-vmvt`). GitHub Actions „Deploy VMVT open registry“ 51922267017, „Test public registry catalogue“ 51922267019 ir Pages 51922265384 sėkmingi. Gyva viešos programos patikra izoliuotoje neprisijungusioje naršyklėje (`vetas3.html?v=20261226a`): naujas mygtukas rodomas, be paspaudimo parodyta „Siunčiamas naujausias VMVT katalogas internetu…“, paskui „Nepavyko atsiųsti katalogo internetu. Galite įkelti oficialų JSON failą rankiniu būdu.“ Tiesioginio siuntimo nesėkmės tikslus HTTP/CORS kodas nenustatytas; atsarginė Supabase funkcija reikalauja autentifikuoto naudotojo, todėl šiame bandyme nepatvirtinta. Reikia gyvo bandymo prisijungus, atskirai stebėti abiejų kelių klaidas. Privati apskaita ir PDF nepaliesti.


2026-12-26 – VMVT originalaus JSON atsisiuntimo patikra
- Oficialaus failo ir portalo atsisiuntimo adresai iš GitHub Actions serverio grąžino HTTP 500 (run 51924235590). Tai nėra importo ar apskaitos klaida.
- Dabar prisijungus prie Supabase `catalog-full` užklausa siunčia tą patį originalų JSON vienu kartu (iki 8 MiB), ne katalogo puslapius. Naršyklė tikrina visus laukus, dublikatus bei įrašų sumažėjimą. Nepavykus išsaugoma ankstesnė kopija, rankinis importas išlieka. PDF ir apskaita nepakeisti.
- Vietiniai septyni testai praėjo. Tikras atsisiuntimas iš Supabase dar turi būti patikrintas prisijungus; jo sėkmė nepatvirtinta.

### 2026-12-26 – VMVT DCAT-AP metaduomenys ir tolesnis bandymas
- Naudotojo atsisiųstas `dcat-ap.rdf` (apie 16 KB) yra oficialus rinkinio 5343 aprašas, ne vaistų įrašai. Licencija CC BY 4.0, vieša prieiga, deklaruotas kasdienis atnaujinimas. Šaltinis https://data.gov.lt/datasets/5343/.
- Dcat `downloadURL`: visas JSON https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/:all/:format/json ; visas JSONL https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/:all/:format/jsonl ; RDF https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/:all/:format/rdf ; CSV https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas/:format/csv . Tai metaduomenyse pateikti adresai, jų atsisiuntimo sėkmė nepatvirtinta.
- 2026-12-24 rankiniu būdu atsisiųstas JSON turėjo 2361 įrašą (3 518 151 baitas). 2026-12-26 oficialus ankstesnis failo URL ir portalo nuoroda per GitHub grąžino HTTP 500; naudotojui rankiniu būdu nepavyko atidaryti ir naujo `:all` JSON adreso. Galimas laikinas šaltinio sutrikimas, priežastis nepatvirtinta.
- Susitarta kol kas programos nekeisti ir vėliau pirmiausia išbandyti visą `:all/:format/json` rankiniu būdu, tada patikrinti schemą ir, tik jeigu tinka, automatinį viso katalogo gavimą tiesiogiai bei per Supabase. Nepilno katalogo nepriimti; jei nepavyksta, išsaugoti ankstesnį. PDF lieka rankinio importo būdu, apskaita neliečiama. Techniniai kontaktai iš RDF: atviriduomenys@vssa.lt, atverimas@stat.gov.lt.


2026-12-26 – Pradinė viešo VMVT katalogo kopija
- Įtraukta turėta 2026-12-24 oficialaus viešo katalogo kopija `data/vmvt-catalog-2026-12-24.json.gz` (2361 įrašas, 3 518 151 baitas išskleidus, 568 789 baitai suspaudus; SHA-256 nesuspausto JSON caed479757e11877caf78965259e866c73a1248c2a11de169c193aecd054c092). Šaltinis VMVT, https://data.gov.lt/datasets/5343/, CC BY 4.0; duomenys nekeisti, tik gzip.
- Programa vieną kartą parsisiunčia šią kopiją iš savo GitHub Pages tik jei nėra vietinio katalogo. Tikrinamas išskleistas dydis, SHA-256, schema ir įrašų skaičius. Atominis IndexedDB add neperrašo esamo katalogo net tuo pat metu importuojant kitame skirtuke. Rodoma originali kopijos data, ne šiandienos atnaujinimas. Internetinė pilno katalogo atnaujinimo ir rankinio importo funkcijos išlieka. Senesnėse naršyklėse be gzip išskleidimo palaikymo lieka rankinis importas.
- Apskaitos, preparatų kortelių ir PDF duomenys nepakeisti; šaltinio sutrikimo sprendimo dar laukiama.


2026-12-26 – EMA UPD ryšio diagnostika (atskiras modulis)
- EMA UPD Public API dokumentų gavimas prieinamas nuo 2026-03-16. Šaltinis: https://ec.europa.eu/newsroom/ema/items/932853/en ; techninė specifikacija: https://www.ema.europa.eu/en/documents/regulatory-procedural-guideline/eu-implementation-guide-ig-veterinary-medicines-product-data-union-product-database-chapter-5-technical-specifications_en.pdf .
- Paruoštas izoliuotas `upd-api-probe` Supabase Edge Function su JWT ir savininko UUID patikra; raktai tik Supabase Secrets: UPD_CLIENT_ID, UPD_CLIENT_SECRET, UPD_TOKEN_ENDPOINT, UPD_SCOPE, UPD_ALLOWED_USER_ID. Pastarasis – savininko Supabase Authentication Users UUID. Nerašyti raktų į GitHub ar naršyklę. Jeigu raktas atskleistas, pakeisti per EMA.
- Vaistai → Oficialus vaistų katalogas → Patikrinti EMA UPD API: vieno viešo produkto MULTIVIT–MINERAL (UPD ID 600000100467) OAuth, preparato, dokumentų sąrašo ir vieno galiojančio LT PDF bandymas. PDF tik atmintyje, neperduodamas naršyklei ir neišsaugomas. Nekeičiami likučiai, kortelės, R2, VMVT jungtis. Jokios automatinės užklausos. Aštuoni vietiniai imituoti testai praėjo; tikras EMA atsakymas ir dokumentų viešo endpointo kelias dar nepatvirtinti. Diegimas per atskirą GitHub Actions workflow.


2026-12-26 – Tikras EMA UPD bandymas patvirtintas
- Savininkas nustatė UPD_ALLOWED_USER_ID Supabase Secrets ir prisijungęs programoje paleido diagnostiką. Jo pateiktas rezultatas: OAuth: veikia • MULTIVIT–MINERAL: gautas • Dokumentai šiame atsakyme: 1 • Lietuviškas PDF gautas (249 KB). Apskaitos duomenys nepakeisti.
- Patvirtintas realus viešo UPD API v4 OAuth, produkto, dokumentų sąrašo ir lietuviško PDF gavimas (ID 600000100467). Tai vieno produkto bandymas; kitų preparatų dokumentų prieinamumas ir automatinis importas dar nepatikrinti. PDF neišsaugotas. Toliau planuoti tikslią LT registracijos numerio paiešką, dokumentų pasirinkimą, peržiūrą ir patvirtintą importą tik užpajamuotų preparatų kortelėms. VMVT lieka atskiras šaltinis.


2026-12-26 – EMA vieno preparato dokumento importas (pirmas etapas)
- Įtraukta atskira savininko JWT apsaugota `upd-api-documents` funkcija. Esamai naudotojo patvirtintai užpajamuoto preparato kortelei tikrinamas UPD ID ir registracijos numeris iš $everything RegulatedAuthorization. LT pakuočių intervalas normalizuojamas iki leidimo numerio; neaiškus atitikmuo stabdomas. Dokumentų sąraše rodomi tik galiojantys LT dokumentai, PDF tikrinamas pagal dokumento ID, versiją, datą, kalbą ir formatą. Vieno PDF riba 10 MB.
- Vaistai → Preparato aprašas → VMVT lapelis ir kortelės užpildymas → EMA UPD – oficialūs lietuviški PDF. Peržiūrėjus ir patvirtinus PDF naudojama esama privati R2 turinio kontrolinės sumos saugykla ir vietinis PDF kaupiklis; saugomos EMA šaltinio, produkto, dokumento, registracijos, datos, versijos žymos. Kortelei galutinai priskiriama tik įprastu kortelės išsaugojimo mygtuku. DI užpildymas lieka atskiras pasirinkimas. Senų likučių, gydymų, VMVT integracijos nekeisti.
- Vietiniai 8 imituoti bandymai praėjo. Reikalingas realus $everything registracijos numerio ir dokumento importo bandymas (ankstesnis fiksuotas PDF ryšio bandymas buvo sėkmingas). Automatinis masinis atsisiuntimas dar neįgyvendintas.

2026-12-26 – EMA susiejimo pataisa pagal jau išsaugotą vaisto registraciją: SHOTAPEN kortelėje buvo `LT/2/02/1393/001-003`, VMVT vietinio katalogo įrašas `LT/2/02/1393 001-003` (ID 600000096472). Naudojamas vienareikšmis registracijos numerio sutapimas visame vietiniame kataloge, ne pirmas panašaus pavadinimo rezultatas. Pripažįstama pakuočių intervalo forma su tarpu ar pasviruoju brūkšniu; išlieka EMA tikrinimas ir naudotojo patvirtinimas. 9 imituoti testai praėjo; realų SHOTAPEN importą dar patikrinti.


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


2026-12-27 – Teisinė bazė 2027 m. ir PR #10 sujungimas
PR #10 (narkotikų apskaitinio ir faktinio likučio atskyrimas, grupavimas pagal pakuotę, partijos tapatybė) sujungtas į main. Sukurtas [2027_atitikties_registras.md](2027_atitikties_registras.md) (aktų ir pataisų sąrašas, visi punktai pažymėti pagal patikros būseną). Perskaityta B1-457 suvestinė nuo 2024-11-14 (failas teisine_baze/B1-457_suvestine_2024-11-14.docx); išvados įrašytos į Funkciju_ir_teises_aktu_aprasymas.md. Svarbiausia: metinė antimikrobinių ataskaita (6 priedas, xlsx) teikiama iki kiekvienų metų vasario 1 d.; už 2026–2028 m. privalomos papildomos rūšys (avys, ožkos, arkliai, antys/žąsys, žuvys, triušiai), eilutės pagal preparatą, pakuotę, rūšį, kategoriją ir vystymosi etapą – dabartinis js/annual-report.js to neatitinka. Kompiuteriniai mėnesio žurnalai saugomi PDF byloje (vaistų – ≥5 m., kiti – ≥3 m.). Psichotropikai – vaistų žurnale, narkotikai – atskirame pagal V-753. Dar neturime V-753/V-1099 ir B1-119 tekstų (e-tar.lt ir vmvt.lrv.lt iš kūrimo aplinkos grąžina 403). Kodo šiame žingsnyje nekeista.


2026-12-27 – V-1099 (V-753 pakeitimas) projekto failas perskaitytas
Naudotojas pateikė V_753_proj_2026_11_19_RED.docx (išsaugota teisine_baze/). Tekste įsigaliojimas **2027-03-01** (anksčiau užrašyta 2027-01-01 pagal TAR nuorodą; patikrinti). Naujas 1 priedas (narkotinių žurnalas: 11 skilčių, žyma „VET“, dozuotė, atskiras lapas pagal pavadinimą + formą + stiprumą) ir 2 priedas (ketvirčio apyvarta VVKT: likutis, gauta iš vaistinių / didmenininkų, išduota gydyti, nurašyta, likutis; išorinės pakuotės). Dabartinis js/narcotics.js jau turi tas 11 skilčių; trūksta VET žymos antraštėje, dozuočių vieneto ir 2 priedo stulpelių. Veterinariniuose receptuose draudžiama išrašyti narkotinių vaistinių preparatų. Smulkiau – Funkciju_ir_teises_aktu_aprasymas.md.


2026-12-27 – Perskaityti papildomi teisės aktų failai (kodas nekeistas)
- Naudotojas pateikė B1-200 (B1-119 suvestinė 2024-02-15), B1-201 (B1-35, 2025-01-23), B1-562 (vet. medicininės atliekos), V-854 (V-753 pakeitimas); visi išsaugoti teisine_baze/ (B1-457 failas taip pat perkeltas į teisine_baze/B1-457_suvestine_2024-11-14.docx).
- Svarbiausia: V-854 17 p. – narkotikų ketvirčio ataskaita iki kito mėnesio 15 d.; 14 p. – psichotropikai pagal paraišką į žurnalą tą pačią dieną; B1-562 – pasibaigę vaistai atliekos 18 02 07/08, atskirti nurašymą, perdavimą, sunaikinimą; paraiškos tik to laikytojo, kurio darbuotojas gydytojas ją išrašė.
- Nepatikrinta: kada receptas/paraiška galioja 5 ar 10 d.; galutinis V-1099 TAR tekstas ir įsigaliojimo data; V-753 suvestinė; 6 priedo XLSX šablonas.
- Detalės: Funkciju_ir_teises_aktu_aprasymas.md, 2027_atitikties_registras.md.

2026-12-27 – Naudotojo sprendimas: paraiškos galiojimas kol kas 10 kalendorinių dienų; 5 d. sąlyga nepatikrinta, neįgyvendinta.

2026-12-27 – Patikslinimas: paraiškos galiojimas (5 ar 10 d.) surašytas pačioje įkeliamoje paraiškoje – importuojant imti iš dokumento, nespėti; dienų skaičiavimas nepatikrintas.

2026-12-27 – Metinės antimikrobinių ataskaitos 1 etapas (sujungta į `main`, kopija `backup-before-annual-report-stage1-20261227`)
- Pakeisti: `js/annual-report.js`, `vetas3.html`, pridėtas `tests/annual-report.test.cjs`.
- Įgyvendinta pagal B1-457 46–48 p. ir 6 priedą: eilučių skaidymas pagal preparatą/reg. Nr., pakuotę, rūšį/kategoriją/etapą (48.1, 48.2 2026–2028 m., 48.3 nuo 2029 m.), 3 st. („paskirta“) ir 4 st. („sunaudota“, įsk. tęstinį perdavimą) atskyrimas, 6 st. nesutrumpintas veikliosios medžiagos pavadinimas iš lapelio, sandėlio filtras ir vietinis `.xlsx` eksportas be išorinių bibliotekų.
- Testai: `annual-report.test.cjs` PASS, `drug-classification.test.cjs` PASS, `.xlsx` ZIP/CRC/XML patikra OK, bendra rinktinė 32/37 PASS (tie patys 5 ankstesni gedimai).
- Liko 2 etape: gyvūno kategorijos / recepto-perdavimo laukai gydymo formoje, teikėjo rekvizitai nustatymuose, sutikrinimas su oficialiu VMVT `.xlsx` šablonu (nepatikrinta).

2026-12-27 – Metinės antimikrobinių ataskaitos 2 etapas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-metines-ataskaitos-2-etapa`)
- Pakeisti: `js/app-core.js`, `js/settings-backup.js`, `js/treatments.js`, `js/annual-report.js`, `vetas3.html`, `tests/annual-report.test.cjs`.
- Įgyvendinta: paslaugų teikėjo rekvizitai nustatymuose (įtraukti į kopijas ir 6 priedo `.xlsx`/PDF antraštę); gyvūno kategorijos / etapo pasirinkimas ir tęstinio perdavimo laikytojui žyma gydymuose su B1-457 43.9 p. draudimu narkotikams ir „tik vet. gydytojui“; receptinių paskyrimų (6 priedo 3 st.) įvedimas ir šalinimas be sandėlio likučių mažinimo.
- Testai: `annual-report.test.cjs`, `drug-classification.test.cjs`, `vial-treatment-integration.test.cjs`, `auto-backup.test.cjs`, `cloud-backup-first.test.cjs` PASS; bendra rinktinė 32/37 PASS.
- Nepatikrinta: oficiali VMVT `.xlsx` forma.

2026-12-27 – Klasifikavimo pertvarkymo 2B etapas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-klasifikavimo-2b`)
- Pakeisti: `js/app-core.js`, `js/medicine-ledgers.js`, `vetas3.html`, `tests/control-classification.test.cjs`.
- Įgyvendinta: kortelėje atskirti 3 receptiškumo statusai (`receptinis`, `nereceptinis`, `netaikoma` + nenustatyta) ir 3 atskirai redaguojami trijų būsenų požymiai (`tik veterinarijos gydytojui`, `narkotinis`, `psichotropinis`), jų išsaugojimas (`prescriptionStatus`, `controlFlags`, `registryLegal`), prieštarų blokavimas, gyva peržiūra ir atvaizdavimas likučių lentelėje. Išlaikyti 6 filtrai, `legacy kind` / `rxStatus`, seni judėjimai ir papildų atskyrimas nuo biocidų.
- Testai: `node --check js/*.js` OK; `control-classification.test.cjs`, `drug-classification.test.cjs`, `annual-report.test.cjs` PASS; visa rinktinė 32/37 PASS.
- Toliau: sujungus 2B etapą – sąskaitų importo peržiūra arba narkotikų / psichotropikų žurnalo (V-854 / V-1099) pataisos.

2026-12-27 – Biocidų nuostolio ir vaistų žurnalų mėnesio sumų pataisos (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-zurnalu-pataisas`)
- Pakeisti: `js/medicine-ledgers.js`, `vetas3.html`, pridėtas `tests/medicine-ledgers-integrity.test.cjs`.
- Įgyvendinta: biocidų žurnale ir PDF rodomos atskiros `nuostolis` ir `korekcija` eilutės (likutis sutampa su matomais įrašais); vaistų žurnaluose (`#journal`, `#jdtable`, `#uzprint`, `#jprint`) per `buildReceiptLedgerMetrics` nebedubliuojama mėnesio / laikotarpio sunaudojimo suma esant keliems tos pačios partijos gavimams; kelių mėn. spausdinime perkeltoms partijoms naudojama `usedBatchInPeriod`.
- Testai: `node --check js/*.js` OK, `tests/medicine-ledgers-integrity.test.cjs` PASS, visa rinktinė 33/38 PASS.

2026-12-27 – Narkotikų ir psichotropikų 1 etapas pagal V-854 / V-1099 (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-narkotiku-v1099`)
- Pakeisti: `js/narcotics.js`, `vetas3.html`, pridėtas `tests/narc-v854-v1099.test.cjs`.
- Įgyvendinta: V-854 17 p. ketvirčio ataskaitos terminas (iki kito mėn. 15 d., VVKT ir VMVT), 13/14 p. tos pačios dienos priminimai; V-1099 1 priedo lapo antraštė su `VET` žyma, forma, stiprumu, dozuotės pastaba ir PDF spausdinimu (`#narc-journal-print`); 2 priedo ketvirčio suvestinės stulpeliai (gauta iš vaistinių / didmenininkų, išduota gydyti, nurašyta, likutis, faktinis likutis) ir paslaugų teikėjo antraštė.
- Testai: `node --check js/*.js` OK; `narc-v854-v1099`, `narc-accounting-groups`, `narc-report-factual` PASS; visa rinktinė 34/39 PASS.
- Nepatikrinta: galutinė V-1099 TAR redakcija ir įsigaliojimo data, V-753 III–IV skyriai, ml → dozuočių / išorinių pakuočių konversija.

2026-12-27 – Klasifikavimo pertvarkymo 3 etapas: sąskaitų importo peržiūra (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-klasifikavimo-3`)
- Pakeisti: `js/invoices.js`, `vetas3.html`, pridėtas `tests/invoice-classification-stage3.test.cjs`.
- Įgyvendinta: sąskaitų importo VMVT peržiūroje, „Patikslinti kontrolės požymius“ skydelyje, rankinėje klasifikacijoje („Klasifikuoti ranka“) ir užpajamavime įdiegti 3 receptiškumo statusai (`receptinis`, `nereceptinis`, `netaikoma`) ir 3 atskiri trijų būsenų kontrolės požymiai (`tik veterinarijos gydytojui`, `narkotinis II sąr.`, `psichotropinis III sąr.`). Saugomas nepakeistas oficialus VMVT tekstas (`registryLegal`), esami patvirtinti kortelių požymiai, prieštarų blokavimas ir vieno žingsnio patvirtinimas; istoriniai judėjimai, 6 filtrai ir papildų atskyrimas nuo biocidų nepakeisti.
- Testai: `node --check js/*.js` OK; `tests/invoice-classification-stage3.test.cjs` PASS; visa rinktinė 35/40 PASS (tie patys 5 ankstesni nesusiję gedimai).
- Toliau: pasibaigę vaistai ir veterinarinės medicininės atliekos (VMVT B1-562, #9).

2026-12-27 – Pasibaigę vaistai ir veterinarinės medicininės atliekos pagal VMVT B1-562 (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-b1562-atliekas`)
- Pakeisti: `js/medical-waste.js` (naujas), `js/opened-vials.js`, `js/medicine-ledgers.js`, `js/app-core.js`, `js/settings-backup.js`, `vetas3.html`, pridėtas `tests/medical-waste-b1562.test.cjs`.
- Įgyvendinta: griežtas 3 žingsnių atskyrimas (1. nurašymas sandėlyje → `laukiama_perdavimo`, 2. perdavimas tvarkytojui su B1-562 kodu `18 02 07`/`18 02 08` ir kt., svoriu kg ir perdavimo dok. Nr./data → `perduota`, 3. sunaikinimas su akto Nr./data → `sunaikinta`); atskiras pasibaigusių partijų nurašymas biocidams, psichotropikams (III sąr.) ir narkotikams (II sąr., blokuojant jei yra rezervacijų ir išsaugant `accountingProduct`); 6 mėn. / 1 m. laikino laikymo priminimai; spausdinamas B1-562 42 p. žurnalas; `wasteLog` įtrauktas į `STORE_M` ir atsarginių kopijų patikrą.
- Testai: `node --check js/*.js` OK; `tests/medical-waste-b1562.test.cjs` PASS; visa rinktinė 36/41 PASS (tie patys 5 ankstesni nesusiję gedimai).
- Toliau: VVAIS paraiškų importas (#8) ir mėnesinis PDF archyvas (#7).

2026-12-27 – VVAIS paraiškų importas ir sutikrinimas su sąskaitomis (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-vvais-paraiskas`)
- Pakeisti: `js/paraiskos.js` (naujas), `invoice-reader.html`, `js/invoices.js`, `js/app-core.js`, `js/settings-backup.js`, `vetas3.html`, pridėtas sintetinis `tests/vvais-paraiska.test.cjs`.
- Įgyvendinta: vietinis PDF/OCR skaitymas be DI (su automatiniu VVAIS paslinkto šrifto atpažinimu), galiojimo trukmės (5 ar 10 d.) skaitymas tik iš dokumento (nespėjant), atskira `db.paraiskos` saugykla be dvigubo užpajamavimo, 1:N ir N:1 sąskaitų–paraiškų sutikrinimas pagal pirmines pakuotes (faktiškai išduotas / norėtas kiekis, galiojimo langas, B1-200 23 p. laikytojo priminimas) ir atominis susiejimas užpajamuojant sąskaitą. Realus naudotojo PDF į GitHub neįkeltas.
- Testai: `node --check js/*.js` OK; `tests/vvais-paraiska.test.cjs` PASS; visa rinktinė 37/42 PASS (tie patys 5 ankstesni nesusiję gedimai).
- Toliau: mėnesinis PDF žurnalų archyvas ir saugojimo kontrolė (B1-457, #7).

2026-12-27 – Mėnesinių PDF žurnalų archyvo ir saugojimo kontrolė + testų sutvarkymas (sujungta į `main`, atsarginė šaka `backup-main-2026-12-27-pries-menesini-archyva`)
- Pakeisti: `js/monthly-archive.js` (naujas), `js/app-core.js`, `js/medicine-ledgers.js`, `js/settings-backup.js`, `vetas3.html`, `tests/monthly-archive-b1457.test.cjs`, `tests/catalog-withdrawal-assist.test.cjs`, `tests/r2-storage-checks.test.cjs`, `tests/vmvt-open-registry-live.test.cjs`.
- Įgyvendinta: 5 žurnalų (gydomų gyvūnų 3 m., vaistų 5 m., biocidų 3 m., atliekų 5 m., narkotikų 5 m.) mėnesinio PDF archyvo kontrolė su deterministiniu duomenų kontroliniu kodu (`fingerprint`), pakeitimų po archyvavimo aptikimu („PASIKEITĖ po PDF – perspausdinti!“), revizijų istorija, praėjusio mėnesio priminimo juosta, vieno paspaudimo perėjimu į žurnalą, spausdinamu bylos aprašu ir atsarginių kopijų patikra. Taip pat pataisyti 2 pasenę testai ir gyvas `data.gov.lt` testas pažymėtas kaip rankinis (`LIVE_VMVT_TEST=1` / `workflow_dispatch`).
- Testai: `node --check js/*.js` OK; **42/43 PASS**. `invoice-vmvt-browser.test.cjs` praėjo įdiegus Chromium. `invoice-reader-browser.test.cjs` lieka neįvykdytas dėl išorinio `pdfjs-dist@4.10.38` modulio iš jsDelivr nepasiekiamumo. Tai testinės aplinkos/CDN priklausomybė, programos kodo klaida nenustatyta.
- Liko: gyvi naršyklės bandymai ir nepatikrintų oficialių teisės aktų / šablonų (galutinis V-1099 TAR tekstas, V-753 III–IV skyriai, oficialus VMVT 6 priedo `.xlsx`) sutikrinimas. Visi 9 2027 m. registro kodo punktai sujungti į `main`.




2026-12-27 – VVAIS PDF teksto atpažinimo pataisa
- Tikras naudotojo PDF išbandytas lokaliai, jo kopija į repozitoriją neįtraukta. PDF turi tekstinį sluoksnį su paslinktu šrifto kodavimu. Priverstinis OCR iškraipė lentelės registracijos numerius.
- `invoice-reader.html` tokiam PDF naudoja tekstinio sluoksnio elementų tvarką. `js/paraiskos.js` ištaiso paslinktas raides bei skaitmenis. Pagal lokaliai ištrauktą tekstą atpažintos abi eilutės, kiekiai, serijos, galiojimo datos ir 10 d. paraiškos galiojimas. Pridėtas sintetinis regresijos bandymas. Chromium bandymas su tikru PDF praėjo: 2 eilutės, kiekiai 1 ir 20, galiojimas 10 d. Bandymo naršyklei PDF.js 4.10.38 modulis pateiktas iš lokalaus laikino failo, nes šioje aplinkoje jsDelivr naršyklės užklausa nepavyko. Pats naudotojo PDF ir laikini testavimo failai į repozitoriją neįtraukti.
2026-12-27 – VVAIS paraiškos originalo peržiūra
- Įkėlus PDF arba nuotrauką, originalas iškart rodomas paraiškos skiltyje, su nuoroda atidaryti atskirame lange. Peržiūrai naudojamas laikinas vietinis `blob:` adresas, kuris panaikinamas pakeitus failą, atšaukus arba išsaugojus paraišką. Failas vien dėl peržiūros į debesį nesiunčiamas. `tests/vvais-paraiska.test.cjs` PASS, `node --check js/paraiskos.js` OK.
2026-12-27 – Naudotojo sprendimu paraiškų originalų saugojimas atšauktas.
- Atšauktas ankstesnis vietinis `IndexedDB` kaupimas ir datos intervalo ZIP eksportas. Pradėta R2 integracija taip pat atmesta iki diegimo. Įkeltas PDF ar nuotrauka lieka tik laikinoje peržiūroje ir OCR metu; paraiškos tekstiniai laukai toliau saugomi apskaitoje. Seniau naršyklėje jau sukaupti originalai automatiškai netrinami, tačiau programa jų daugiau neskaito.
2026-12-27 – EMA PDF peržiūros eilė po sąskaitos (įgyvendinimo patikra).
- Užpajamavus sąskaitą, naujiems ar pasikeitusiems patvirtintiems VMVT preparatams mygtukas „Papildyti EMA PDF“ atidaro pirmą laukiančią kortelę. EMA sąrašas ir pirmasis galiojantis lietuviškas PDF gaunami automatiškai, bet PDF kortelei nepriskiriamas be naudotojo tapatybės patvirtinimo. PDF matomas įterptoje peržiūroje. Naudotojas pasirenka vietinį skaitytuvą arba DI, peržiūri pasiūlymus ir išsaugo kortelę; tik sėkmingai išsaugojus pereinama prie kito vaisto. Galima grįžti į eilę, praleisti ar sustabdyti. Atskiru mygtuku bandoma atnaujinti VMVT katalogą, rodomi pasikeitę laukai; nebegaliojančios registracijos žymimos atskirai. Klinikiniai išlaukų duomenys automatiškai neperrašomi. Sintetiniai EMA PDF peržiūros, tikro Chromium ir sąskaitos importo testai praėjo; tikras prisijungusios naršyklės bei EMA ryšio bandymas dar neatliktas.

### Ranka įkelto preparato PDF peržiūra

Naudotojas programoje patikrino ranka įkelto preparato PDF peržiūrą ir patvirtino, kad ji veikia. Pasirinktas dokumentas atsidaro kortelėje iškart. Nuoroda „Atidaryti PDF atskirame lange“ pasiekiama po peržiūra. Pakeitimas paskelbtas pagrindinėje versijoje (`7dfae4b`). Atsisiuntimas iš R2 kitame įrenginyje šiame bandyme nebuvo patvirtintas.


### Darbo perdavimas po EMA peržiūros ir galvijų filtro

**Įdiegta ir paskelbta.** Aktualus programos pakeitimas `38eb7c3` pakeičia „Lentelėje rodyti tik galvijų išlaukas“ į rodymo filtrą. `js/catalog-withdrawal-assist.js` DI analizatoriui perduoda `cattleOnly: false`, o `js/medicine-ledgers.js` filtruoja tik atvaizduojamas grupes. Išjungus varnelę iškart matomos kitos rūšys. Išsaugant naudojamos visos lentelės eilutės. Anksčiau dėl filtro nepaimtos eilutės savaime neatsiranda. Patikrinta su bandomaisiais galvijų ir kiaulių įrašais.

**Sąskaitos ir paraiškos.** Sąskaitų PDF ir nuotraukų įkėlimas į privatų R2 `invoices/` kelią (`50c193a`), atidarymas iš likučių ir ZIP pagal datą (`2af4e15`). Sąskaitos PDF nekeičiamas, nuotrauka sumažinama. VVAIS originalai palikti laikinai peržiūrai, o tekstiniai laukai išsaugomi (`3f5a162`). VVAIS rekvizitų pildymas iš ūkio, tiekėjo ir veterinaro nustatymų bei nuskaityto dokumento (`7537a0d`). Užpajamavimo žurnale sąskaitos būsena ir nesusietų paraiškų filtras (`5161d63`). Nepasirinkta paraiška neužblokuoja sąskaitos. Viena sąskaita gali būti siejama su keliomis paraiškomis ir atvirkščiai. Atskiras vėlesnio susiejimo kelias su jau užpajamuota sąskaita šioje sesijoje nepatvirtintas.

**VMVT ir EMA eiga.** „Pritaikyti kortelei“ vaistų sutikrinime ištaisyta, kad rašytų į tikrąją vaistų bazę, ir rodo nuorodą į atnaujintą kortelę (`92de830`). EMA eilė atidaro po vieną vaistą. Pirmą kartą pildant kortelę ar peržiūrint pakeistą VMVT informaciją pirmiausia išsaugomi VMVT rekvizitai ir atveriamas to paties preparato EMA PDF (`7e08363`). Tame pačiame puslapyje paskutinė patikrinta ta pati PDF versija gali būti panaudota dar kartą (`3b15f5b`). DI arba vietinis skaitytuvas paruošia juodraštį. Paspaudus kortelės išsaugojimą EMA PDF įkeliamas į R2 ir po sėkmingo išsaugojimo atveriamas kitas vaistas. Vienas paspaudimas pradeda DI veiksmą (`8478ea7`). Jei nustatytas „Gemini“ raktas, EMA PDF nuskaito „Gemini“; kitu atveju gali būti naudojamas „Claude“. DI instrukcijų derinimas pagal tiekėją atidėtas. Ranka įkeltas vaisto PDF rodomas kortelėje iškart (`7dfae4b`); jo vietinis ir R2 saugojimas vyksta rankinio įkėlimo metu, o nuoroda kortelei priskiriama ją išsaugojus. „Albiotic“ automatinis EMA importas naudotojui sustojo ties tikslaus registracijos numerio patikra; rankinis kelias veikė. Senas VMVT paketo ZIP skydelis išjungtas programoje (`b882aff`), o EMA ryšio diagnostikos mygtukas pašalintas (`6354f43`). EMA PDF ir visi išsaugoti preparatų PDF turi atskirus atidarymo / atsisiuntimo kelius.

**Patikros ribos.** Naudotojas bandė EMA eigą ir patvirtino, kad ranka įkelto preparato PDF peržiūra veikia. „Albiotic“ atvejis patvirtina tik rankinį kelią; peržiūra kitame įrenginyje iš R2 ir visų senų atvejų migracija šioje sesijoje nepatikrinta. Naujausiam galvijų filtrui patikrintas rūšių išlaikymas ir atvaizdavimas su bandomaisiais įrašais bei Pages paskelbimas. Ankstesnis bendras testų rezultatas 42/43 yra istorinis; pilna rinktinė po naujausių pakeitimų nekartota.

**Kitas darbas (dar nepradėtas).**
1. Išplėsti DI instrukciją ir išlaukų struktūrą: po vieną įrašą rūšies, vartojimo būdo ir produkcijos kombinacijai, atskirai nurodyti matavimo vienetą, draudimą, sąlygas ir dokumento citatą; puslapį pateikti, jei žinomas. Trumpa citata iš konkretaus PDF skirta žmogaus patikrai. Tik aiški, besąlyginė arba konkrečiam atvejui žmogaus patvirtinta išlauka gali būti taikoma gydyme. Nežinoma trukmė nėra 0.
2. Sėkmingi DI pasiūlymai turi pakeisti vietinio skaitytuvo eilutes juodraštyje, įskaitant neaiškias ir nereikalingas tuščias eilutes. Esami ranka patvirtinti ir oficialūs įrašai paliekami, jei jų nepakeičia aiškus naudotojo patvirtinimas. Jei reikšmės nesutampa, peržiūroje parodyti abi. Jei DI užklausa nepavyko, lentelės nekeisti. Vietinio skaitytuvo neaiškius radinius rodyti peržiūrai prie PDF.
3. Po to susieti patvirtintas 3 skyriaus dozavimo taisykles su gydymo žurnalo juodraščiu: naudotojas jau renkasi konkrečius vienos rūšies gyvulius, skaičius imamas iš pasirinkimo. Rodyti tik rūšiai tinkamus vartojimo variantus, pasiūlyti dozę, dažnį ir kurso trukmę. Išlaukas imti iš patvirtintos išlaukų lentelės pagal pasirinktą rūšį, faktišką vartojimo būdą ir produkciją. Faktiniai duomenys peržiūrimi prieš patvirtinant gydymą; sandėlis keičiamas tik gydymą patvirtinus. Pagrindiniai failai: `js/catalog-withdrawal-assist.js`, `js/medicine-ledgers.js`, `js/withdrawals.js`, `js/treatments.js` ir `js/dosage-calculator.js`.

2026-12-27 – DI išlaukų struktūra, A etapas (šaka `work/di-islauku-struktura-20261227`, atsarginė šaka `backup-main-2026-12-27-pries-di-islauku-struktura`, bazė `7ecbe82`; į `main` nesujungta)
- Pakeisti: `js/catalog-withdrawal-assist.js`, `tests/catalog-withdrawal-assist.test.cjs`.
- DI instrukcija ir `parseAiFullLeafletJson`: kiekviena eilutė (rūšis + būdas + produkcija) gauna aiškų `registryStatus` (`known` / `prohibited` / `unknown`), pasirenkamus `condition` (su `needsConfirmation`), `quote` (iki 400 simb.) ir `page`. Skaičius be aiškaus vieneto nebetaikomas (lieka nežinoma, ne „paros“). Draudimas ir nežinoma reikšmė niekada nėra 0; aiškus 0 su vienetu lieka 0.
- Saugojimo formatas ir gydymo logika (`withdrawals.js`, `medicine-ledgers.js`, `treatments.js`) nekeisti: nauji laukai kol kas tik juodraštyje, išsaugant kortelę dar nepersikelia.
- Testai: `node --check js/*.js` OK; 41/41 vietinių `.cjs` testų PASS (be gyvų ir naršyklės testų).
- Toliau: B etapas – rodyti būseną / sąlygą / citatą peržiūros lentelėje, išsaugoti juos kortelėje ir leisti patvirtinti; tik tada gydymas gali naudoti `condition` turinčias taisykles.

## 2026-12-27 – DI išlaukų struktūra, B etapas (šaka work/di-islauku-struktura-20261227)
- Pakeista: js/withdrawals.js, js/treatments.js (perduodami condition/quote/page/needsConfirmation/conditionConfirmed; draudžiama arba nepatvirtinta sąlyginė išlauka niekada netaikoma gydyme), js/medicine-ledgers.js (DI eilutės į kortelę su šiais laukais; kortelėje rodoma „DRAUDŽIAMA“, sąlyga, citata su puslapiu, žymimasis langelis „Sąlyga patikrinta“), nauja tests/withdrawal-conditions.test.cjs.
- Testai: node --check OK; visi vietiniai .cjs testai PASS (42).
- Nepatikrinta: tikras DI skaitymas su PDF, naršyklės vaizdas, CI.
- Kitas žingsnis: 2 (DI pasiūlymai pakeičia vietinio skaitytuvo eilutes) ir 3 (dozavimo taisyklės į gydymo juodraštį). Į main nesujungta.

## 2026-12-27 – 2 punktas: DI pakeičia vietinio skaitytuvo juodraštį, nesutapimų peržiūra ir neaiškūs radiniai prie PDF (šaka work/di-pakeicia-vietini-20261227, bazė main d99a220)
- Pakeista:
  - js/catalog-withdrawal-assist.js: parseLocalLeafletText grąžina unclearFindings (neaiškūs radiniai su PDF ištrauka) ir pažymi vietines eilutes _draftOrigin="local-pdf"; pridėtas localFindingsBox šalia PDF peržiūros; sėkmingas DI kviečia applyCatalogWithdrawalDraft su { replaceLocalDraft: true, draftOrigin: "ai" } ir išvalo neaiškius vietinius radinius; nepavykus DI lentelė neliečiama.
  - js/medicine-ledgers.js: applyCatalogWithdrawalDraft su replaceLocalDraft pašalina neišsaugotas/neredaguotas vietinio skaitytuvo eilutes (įskaitant tuščias/neaiškias), palieka ranka patvirtintas ir oficialias eilutes; jei reikšmės skiriasi, ant esamos eilutės parodo abi reikšmes (_aiProposal) su mygtukais „Pritaikyti naują reikšmę“ / „Palikti esamą“ (oficialioms be perrašymo); ranka redaguojant nuimamas _draftOrigin; išsaugojant kortelę laikini laukai (_draftOrigin, _aiProposal) nuvalomi.
  - tests/ai-replaces-local-draft.test.cjs: pridėti testai visai 2 punkto eigai.
- Testai: node --check js/*.js OK; 43/43 vietiniai .cjs testai PASS (be *live* ir *browser*).
- Nepatikrinta: tikras DI skaitymas su PDF, naršyklės vaizdas, CI.
- Kitas žingsnis: 3 punktas (dozavimo taisyklių susiejimas su gydymo žurnalo juodraščiu). Į main nesujungta.

## 2026-12-27 – Pataisymas: DI išlaukos naudojimo būdas (šaka work/di-pakeicia-vietini-20261227)
- Pakeista: js/catalog-withdrawal-assist.js (AI_FULL_LEAFLET_PROMPT 7 taisyklėje nurodyta, kad rules[].route negali būti tuščias – jei išlaukų skyriuje neminimas, imti iš tos pačios rūšies dosing_rules/routes; parseAiFullLeafletJson pridėtas atsarginis būdo paėmimas tik kai tai rūšiai yra vienas vienareikšmis būdas; jei keli būdai – nespėliojama), tests/ai-replaces-local-draft.test.cjs (pridėtas testas).
- Testai: node --check OK; 43/43 vietiniai .cjs testai PASS.
- Nepatikrinta: tikras DI skaitymas su PDF po šio pataisymo, naršyklė, CI.

## 2026-12-27 – Kelių leidimo būdų išskleidimas + patvirtintų išlaukų 4-as kompaktiškas sąrašas ir kompaktiškesnės redagavimo lentelės (šaka work/di-pakeicia-vietini-20261227)
- Pakeista:
  - js/catalog-withdrawal-assist.js: AI_FULL_LEAFLET_PROMPT 7 taisyklė ir parseAiFullLeafletJson dabar priskiria bendrą rūšies išlauką (kai būdas išlaukų skyriuje neatskirtas) visiems tos rūšies leidimo būdams iš dosing_rules / routes kaip atskiras eilutes; jei išlauka skiriasi pagal būdą, kiekvienas būdas gauna tik savo išlauką.
  - js/medicine-ledgers.js: išsaugotos išlaukos rodomos kaip kompaktiškas 4-as suvestinės blokas (stiliaus kaip 3 lygis: „Patvirtintos išlaukos (N)“, eilutės „Rūšis • Būdas • Mėsa: X • Pienas: Y“) su mygtuku „Keisti išlaukas“, kuris vėl atidaro redagavimo lenteles; po išsaugojimo vėl susiskleidžia. Pačios redagavimo lentelės padarytos daug kompaktiškesnės (trumpesnės antraštės, skaičius ir vienetas vienoje eilutėje, mažesni tarpai).
  - tests/ai-replaces-local-draft.test.cjs: atnaujintas testas kelių leidimo būdų išskleidimui.
- Testai: node --check js/*.js OK; 43/43 vietiniai .cjs testai PASS.
- Nepatikrinta: tikras DI skaitymas su PDF, naršyklės vaizdas, CI.

## 2026-12-27 – Saugiklis: draudimas maistiniams gyvūnams (pvz. arkliams) nėra patvirtinama sąlyga (šaka work/di-pakeicia-vietini-20261227)
- Pakeista:
  - js/catalog-withdrawal-assist.js: AI_FULL_LEAFLET_PROMPT 5 taisyklė patikslinta – draudimas maistiniams gyvūnams (pvz. „Negalima naudoti arkliams, kurių mėsa ir pienas skirtas žmonių maistui“) kuria atskiras prohibited=true, duration=null eilutes kiekvienai paminėtai produkcijai (Mėsa, Pienas) su paaiškinimu note lauke, be patvirtinamos sąlygos; parseAiFullLeafletJson draudžiamoms eilutėms nebeuždeda needsConfirmation.
  - js/medicine-ledgers.js: draudžiamai taisyklei neberodoma varnelė „Sąlyga patikrinta – galima taikyti gydyme“, aiškiai rašoma „DRAUDŽIAMA maistiniams gyvūnams (ne 0!) – šiai produkcijai naudoti negalima“.
  - tests/ai-replaces-local-draft.test.cjs: patikrinta, kad draudžiama taisyklė negauna needsConfirmation.
- Testai: node --check js/*.js OK; 43/43 vietiniai .cjs testai PASS.

## 2026-12-27 – Pakartotinis DI nuskaitymas išvalo senas ne-oficialias išlaukų eilutes juodraštyje (šaka work/di-pakeicia-vietini-20261227)
- Pakeista:
  - js/catalog-withdrawal-assist.js: runAiExtraction perduoda { replaceLocalDraft: true, replaceManualDraft: true, draftOrigin: "ai" }.
  - js/medicine-ledgers.js: applyCatalogWithdrawalDraft su replaceManualDraft pašalina senas ne-oficialias (rankines/senas DI/vietinio skaitytuvo) eilutes ir parodo tik naujai DI nuskaitytas eilutes (oficialios registro eilutės lieka); jei naujas skaičius skiriasi nuo buvusio, parodomas pranešimas „buvo X → nauja Y“; kol nepaspausta „Išsaugoti preparato kortelę“, DB nekeičiama; jei DI nepavyksta, lentelė neliečiama.
  - tests/ai-replaces-local-draft.test.cjs: pridėtas testas (4 dalis).
- Testai: node --check js/*.js OK; 43/43 vietiniai .cjs testai PASS.

## 2026-12-27 – 3 punktas: dozavimo taisyklių susiejimas su gydymo juodraščiu + vnt./kg ir vnt./gyv. skaičiuoklėje (šaka work/dozavimas-gydymo-juodrastyje-20261227, bazė main efa6609)
- Pakeista:
  - js/dosage-calculator.js: pridėtas getMatchingDosingRules (rodomos tik pasirinktai gyvūno rūšiai tinkamos dozavimo taisyklės, pirmenybė atitinkančiam leidimo būdui); pridėtas inferDoseUnit ir palaikymas vnt/kg (tabletėms, pvz. Trimerazin), vnt/gyv (švirkštams/boliusams be svorio, pvz. 1 arba 4 speniams), g/kg (milteliams); rezultatai rodo tikslų vienetą (ml / vnt. / g); onApply grąžina ir pasirinktos taisyklės leidimo būdą (route).
  - js/treatments.js: pasirinkus vaistą ir rūšį, jei yra viena aiški rūšies dozavimo taisyklė – automatiškai užpildomas juodraštis (būdas, dozė, dažnis, kurso trukmė); jei keli variantai – rodomi tik tai rūšiai tinkami pasirinkimo mygtukai; į leidimo būdų sąrašą įtraukti ir dozavimo taisyklių būdai; į skaičiuoklę perduodamas partijos vienetas (batchUnit); išlaukų peržiūroje gydyme rodomas raudonas perspėjimas ir užrakintas laukas DRAUDŽIAMA maistiniams gyvūnams taisyklėms, geltonas perspėjimas nepatvirtintoms sąlygoms; sandėlis keičiamas tik gydymą patvirtinus.
  - tests/treatment-dosing-link.test.cjs: pridėti testai rūšies/būdo filtravimui ir vnt/kg, vnt/gyv, g/kg skaičiavimams.
- Ateities darbas (dar nepradėta): pasirinkus diagnozę „Mastitas“ – pridėti spenių pasirinkimą (1–4) intramaniniams švirkštams.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS (be *live* ir *browser*).
- Nepatikrinta: naršyklės vaizdas su tikru vaistu/kortele, CI.
- Į main nesujungta.

## 2026-12-27 – Gydymo žurnalo spausdinimas A4 gulščiam lapui + be gyvūno svorio + Trimerazin vnt./kg pataisymas (šaka work/dozavimas-gydymo-juodrastyje-20261227)
- Pakeista:
  - js/dosage-calculator.js: inferDoseUnit pirmenybė tabletėms/švirkštams/vnt prieš seną ml/kg; doApply nebeįrašo gyvūno svorio į dozės aprašą.
  - js/treatments.js: spausdinant gydymo žurnalą (11 stulpelis) nuvalomas gyvūno svoris ir iš senesnių įrašų; pridėta p-treat-journal klasė ir 14 stulpelių proporciniai pločiai (colgroup, 100%).
  - css/app.css: @page { size: A4 landscape; margin: 8mm }, tr { break-inside: avoid }, kompaktiškas 14 stulpelių išdėstymas (.p-treat-journal), kad tilptų ant gulščio A4 lapo be nukirpimo ir eilučių lūžio.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS.
- Nepatikrinta: tikras spausdinimas naršyklėje, CI.

## 2026-12-28 – Skaičiuoklės suapvalinimas + gydymo žurnalo „per kartą“ ir spausdinimo 14 stulpelio pataisymas (šaka work/skaiciuokle-apvalinimas-zurnalas-20261228, bazė main 6169c61)
- Pakeista:
  - js/dosage-calculator.js: pridėtas „Suapvalinimas“ pasirinkimas (Tiksliai / Iki 0,5 / Iki sveiko 1), apvalinantis vienkartinę dozę 1 gyvūnui ir perskaičiuojantis visą kursą; perkeliant į gydymą rašoma „per kartą“.
  - js/treatments.js: formatTreatmentMeds neberašo „kas ? val.“ kai intervalas nenurodytas; kai nurodytas daugiadozis kursas ir bendras kiekis (arba dozė lygi bendram kiekiui), aiškiai rodo „X vnt per kartą, 3 d., kas 24 val. (iš viso Y vnt)“; paplatintas 14 stulpelis (Gydytojas, parašas) iki 8%.
  - css/app.css: @page paraštė 6mm, kad tilptų visas 14 stulpelis.
  - vetas3.html: atnaujinti ?v=20261228-islaukos2 versijų parametrai.
  - tests/treatment-dosing-link.test.cjs: pridėti testai suapvalinimui (0,5 ir 1) ir žurnalo tekstui („per kartą“, be „kas ? val.“).
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS.
- Nepatikrinta: naršyklės vaizdas, spausdinimas, CI. Į main nesujungta.

## 2026-12-28 – Saugiklis karvei, kai vaistui nenurodyta išlauka pienui (šaka work/karves-pieno-ispejimas-20261228, bazė main f3c0ee6)
- Pakeista:
  - js/treatments.js: pridėta needsCowMilkWithdrawalWarning – kai gydoma karvė, o pasirinktam vaistui yra mėsos/kitų išlaukų, bet nėra jokios pieno eilutės, gydymo juodraštyje rodomas geltonas įspėjimas pasitikrinti, ar vaistas nėra skirtas tik prieauglui arba draudžiamas melžiamoms karvėms. Prieaugliui / buliukams / telyčaitėms įspėjimas nerodomas.
  - vetas3.html: atnaujintas js/treatments.js?v=20261228-islaukos3.
  - tests/treatment-dosing-link.test.cjs: pridėtas 7 testas.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS.
- Nepatikrinta: naršyklės vaizdas, CI. Į main nesujungta.

## 2026-12-28 – Bendra „0 parų“ išlauka (be mėsos/pieno išskyrimo ir be draudimo) taikoma viskam (šaka work/nulis-paru-viskam-20261228, bazė main 566c53d)
- Pakeista:
  - js/catalog-withdrawal-assist.js: AI_FULL_LEAFLET_PROMPT 4 taisyklė, parseWithdrawalText ir parseAiFullLeafletJson dabar bendrą aiškią „0 parų / 0 dienų / 0 val.“ išlauką (be draudimo) išskleidžia į atskiras 0 eilutes tiek Mėsai, tiek Pienui. Draudimas ir nežinoma reikšmė niekada nevirsta 0.
  - vetas3.html: atnaujintas js/catalog-withdrawal-assist.js?v=20261228-islaukos4.
  - tests/ai-replaces-local-draft.test.cjs: pridėtas 5 testas.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS.
- Nepatikrinta: tikras DI skaitymas su PDF, CI. Į main nesujungta.

## 2026-12-28 – Pieno išlaukos trūkumo įspėjimas praplėstas visiems pieniniams gyvūnams (šaka work/pieniniai-gyvunai-ispejimas-20261228, bazė main 245cb0b)
- Pakeista: js/treatments.js (needsCowMilkWithdrawalWarning dabar apima karvę, ožką, avį/ėriavedę ir kumelę, išskyrus patinus ir prieauglį), vetas3.html (?v=20261228-islaukos5), tests/treatment-dosing-link.test.cjs (pridėti ožkos, avies, kumelės, avino ir ožiuko testai).
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Pataisymas: „Pasiimti iš VMVT katalogo“ kortelėje išsaugo ir VMVT ID bei registracijos numerį (šaka work/vmvt-tapatybe-korteleje-20261228, bazė main f70ee94)
- Pakeista:
  - js/medicine-ledgers.js: applyVmvtCatalogRowToClassification dabar paruošia medicineCardVmvtIdentityDraft (id, code, name, form, status, legal, atcvet, revision), o išsaugojant preparato kortelę įrašomi registryId, regNumber ir kt., taip pat pašalinamas senas nesutampantis preparationDescription / leafletData.registration_number konfliktas.
  - vetas3.html: atnaujintas js/medicine-ledgers.js?v=20261228-islaukos6.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS.
- Nepatikrinta: gyvas NAXCEL atvejis naršyklėje, CI. Į main nesujungta.

## 2026-12-28 – Pataisymas: EU/ registracijos numerių (pvz. NAXCEL EU/2/05/053/001-003) atpažinimas (šaka work/eu-reg-tapatybe-20261228, bazė main 09d51c6)
- Pakeista:
  - js/upd-api-documents.js: reg() dabar vienodai normalizuoja tiek LT/, tiek EU/ registracijos numerius su pakuočių numeriais ir intervalais (EU/2/05/053/001-003, EU/2/05/053/003 -> EU/2/05/053), todėl centralizuotai registruotiems ES vaistams nebekyla klaidingo tapatybės konflikto.
  - js/medicine-ledgers.js: leidžiama išsaugoti naujai parinktą VMVT tapatybę net jei kortelė turėjo seną ne-openData aprašo įrašą.
  - vetas3.html: atnaujinti ?v=20261228-islaukos7.
  - tests/ai-replaces-local-draft.test.cjs: pridėtas 6 testas EU/ registracijos numeriams.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Abipusis ryšys gydyme tarp Sunaudoto kiekio, Dozavimo, Kurso dienų ir Valandų (šaka work/abipusis-dozes-kiekio-rysys-20261228, bazė main 8c2f981)
- Pakeista:
  - js/treatments.js: pridėtos funkcijos calcTreatmentDosesCount, parseSingleDoseFromText, formatSingleDoseText ir syncTreatmentDoseAndQty. Pakeitus „Sunaudotas kiekis“ automatiškai perskaičiuojamas „Dozavimas (aprašas)“ (per kartą pagal dienas, valandas ir gyvulių skaičių); pakeitus „Dozavimas“, „Kurso trukmė (paromis)“ arba „Tarpas tarp dozių (val.)“ automatiškai perskaičiuojamas „Sunaudotas kiekis“ (bei flakono/savikainos peržiūra). Apsauga: normos pagal svorį tekstas („… kg“) neperrašo kiekio.
  - vetas3.html: atnaujintas js/treatments.js?v=20261228-islaukos8.
  - tests/treatment-dosing-link.test.cjs: pridėtas 8 testas visoms kryptims ir apsaugai.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Vienkartinė dozė (kurso trukmė 0 arba 1): be valandų, užsibaigia „vieną kartą“ (šaka work/vienkartine-doze-be-valandu-20261228, bazė main 8b5b28c)
- Pakeista:
  - js/dosage-calculator.js: perkeliant vienkartinę dozę (kurso trukmė 0, 1 arba tuščia) nebeperkeliamos valandos, rašoma „vieną kartą“.
  - js/treatments.js: kurso trukmė leidžia 0 arba 1 (išvalo tarpą valandomis, atnaujina aprašą į „vieną kartą“), gydymo žurnale ir suvestinėje neberašomos valandos nei „1 d.“.
  - vetas3.html: atnaujinti ?v=20261228-islaukos9.
  - tests/treatment-dosing-link.test.cjs: atnaujinti testai 0/1 kurso trukmei.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Kurso vienetas „kartai (dozės)“ ir automatinis numatytas dozės/kiekio užpildymas gydyme (šaka work/kartai-ir-numatytas-dozavimas-20261228, bazė main 0f7f732)
- Pakeista:
  - js/dosage-calculator.js: pridėti parseCourseSpec (atpažįsta „iš viso 3 kartus“ -> 3 doses vietoj 3 dienų), inferPerAnimalDose (pvz., „vienas švirkštas“ -> 1 vnt./gyv.), courseMode ('days' | 'doses') palaikymas calculateDosage ir UI pasirinkimas „paros / kartai (dozės)“.
  - js/withdrawals.js: plannedLastDoseAt palaiko courseMode='doses' (pvz., 3 kartai kas 12 val. = +24 val.).
  - js/treatments.js: šalia kurso trukmės pridėtas pasirinkimas „paros / kartai“; gydymo žurnale rašoma „3 kartus, kas 12 val.“ vietoj „d.“; kai rūšiai yra 1 aiški taisyklė ir žinomas svoris arba vnt./gyv. (ir nėra draudimo), automatiškai paskaičiuojamas ir užpildomas numatytas kiekis, dozė ir kursas (gydytojas peržiūri ir gali pataisyti; sandėlis keičiamas tik patvirtinus).
  - vetas3.html: atnaujinti ?v=20261228-islaukos10.
  - tests/treatment-dosing-link.test.cjs: pridėtas 9 testas intramaminės suspensijos atvejui (3 kartai kas 12 val.).
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Numatytas automatinių dozių apvalinimas iki sveiko skaičiaus (šaka work/numatytas-apvalinimas-20261228, bazė main b987640)
- Pakeista:
  - js/treatments.js: automatiškai užpildomos dozės (kai vienkartinė dozė >= 1) pagal nutylėjimą suapvalinamos iki sveiko skaičiaus (roundStep: 1); mažoms < 1 dozėms paliekama tiksli reikšmė; skaičiuoklėje numatytasis režimas lieka tikslus, kad prireikus būtų galima persiskaičiuoti tiksliai.
  - vetas3.html: atnaujintas js/treatments.js?v=20261228-islaukos11.
- Testai: node --check js/*.js OK; 44/44 vietiniai .cjs testai PASS. Į main nesujungta.

## 2026-12-28 – Individuali gyvulio kortelė ir gydymų baigčių valdymas (šaka work/gyvulio-kortele-baigtys-20261228, bazė main c8045e7)
- Pakeista:
  - vetas3.html: skiltyje „Gyvuliai“ pridėtas individualios gyvulio kortelės skydelis (`#animal-card-section`) ir po VIC sąrašo importo rodoma gydymų baigčių patikros juosta (`#animal-outcome-review`); atnaujinti `?v=20261228-card1` failams `js/animals.js` ir `js/treatments.js`.
  - js/animals.js: paspaudus gyvulio numerį atidaroma kortelė su laikytojo/gyvulio duomenimis, aktyvių išlaukų juosta, lanksčiu `cardMeta` (svoris kg skaičiuoklei, žymos, būsena bandoje, gydytojo pastabos – be primilžio ir laktacijos numerio, pagal naudotojo sprendimą), pilna gydymų istorija su greitais baigties mygtukais, „+ Naujas gydymas šiam gyvuliui“ ir kortelės spausdinimu; `cardMeta` išsaugomas pakartotinai importuojant VIC Word sąrašą; pridėta po-importinė baigčių patikra (`evaluateFarmTreatmentOutcomesAfterImport`): esantiems gyvuliams su pasibaigusiomis išlaukomis siūlo patvirtinti „Pasveiko“, o dingusiems iš naujo sąrašo blokuoja automatinį „Pasveiko“ ir reikalauja rankinio pasirinkimo (`Išvežtas į skerdyklą`, `Nugaišo`, `Parduotas / išvyko`, `Pasveiko (patvirtinta ranka)`).
  - js/treatments.js: pridėta `window.selectAnimalForNewTreatment`, `getTreatmentAnimalContext()` pirmiausia naudoja kortelėje išsaugotą svorį (`cardMeta.weightKg`), išsaugant naują gydymą ankstesnis atviras to paties gyvulio gydymas (iki 7 d.) automatiškai pažymimas kaip „Gydoma“ (`markPriorRecentOpenTreatmentsAsOngoing`), o gydymų žurnale ekrane (ne spausdinime) prie atvirų įrašų pridėti greiti baigties mygtukai (`Pasveiko`, `Nugaišo`, `Skerdykla`) ir paspaudžiamas gyvulio numeris kortelei atidaryti. Baigties keitimas neliečia sandėlio (`STORE_M`).
  - tests/animal-card.test.cjs: pridėti regresijos testai gyvulio istorijai, išlaukos pabaigos skaičiavimui (įskaitant `plannedLastDoseAt` ir `unknown`), po-importinei VIC baigčių patikrai ir tęstinio gydymo „Gydoma“ žymėjimui.
- Testai: `node --check js/*.js` OK; **45/45** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, realus VIC Word failo įkėlimas, CI. Į `main` nesujungta.

## 2026-12-28 – Kelių gyvulių amžius gydymo žurnale: „virš 2 metų“ nuo 24 mėn. (šaka work/grupes-amzius-virs-2m-20261228, bazė main 3f414f6)
- Pakeista:
  - js/treatments.js: pridėta `formatSelectedAnimalsAge(ages)` – pasirinkus daugiau nei 1 gyvulį ir visų amžiui esant >= 24 mėn., lauke „Amžius“ rašoma „virš 2 metų“ vietoj mėnesių intervalo (vienam gyvuliui ir grupėms su jaunesniais nei 24 mėn. lieka tikslus amžius / intervalas mėnesiais); rankinio amžiaus skaityme (`getTreatmentAnimalContext`) tekstas su „met…“ / „m.“ verčiamas į mėnesius (×12).
  - vetas3.html: atnaujintas `js/treatments.js?v=20261228-age1`.
  - tests/animal-card.test.cjs: pridėti regresijos testai `formatSelectedAnimalsAge`.
- Testai: `node --check js/*.js` OK; **45/45** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Automatinis „8. Sveikatos būklė“ parinkimas ir neprivalomas „Temp. (°C)“ laukelis (šaka work/gyvuno-bukle-auto-20261228, bazė work/grupes-amzius-virs-2m-20261228 f9e06f0)
- Pakeista:
  - vetas3.html: 8 skiltyje pridėtas išskleidžiamas būklės pasirinkimas (`#t-condition`: `Patenkinama`, `Kliniškai sveikas`, `Vidutinė`, `Sunki`), komentaro laukelis šalia (`#t-state`), automatinio parinkimo užuomina (`#t-condition-hint`) ir atskiras neprivalomas `Temp. (°C)` laukelis (`#t-temp`) su galvijų grupės orientacinės normos užuomina (`#t-temp-norm`); atnaujintas `js/treatments.js?v=20261228-cond1`.
  - js/treatments.js: įdiegti `parseBodyTemperature`, `getNormalTemperatureRange` (pieninė karvė 38,0–39,3 °C, mėsinė karvė 36,7–39,1 °C, bulius 38,0–39,0 °C, telyčia 38,0–39,3 °C, veršelis 38,5–39,5 °C), `suggestAnimalCondition` (prioritetas: `Sunki` ≥40,5 / ≤37,5 °C ar kritiniai požymiai → `Vidutinė` 39,5–40,4 °C ar ūmi eiga → `Kliniškai sveikas` profilaktikai / parazitų kontrolei, išskyrus niežus/demodekozę → `Patenkinama`), `composeTreatmentStateText` (neįvedus temperatūros joks išgalvotas skaičius negeneruojamas). Ranka pakeitus būklę automatika sustabdoma iki įrašo išsaugojimo.
  - tests/animal-condition.test.cjs ir tests/animal-card.test.cjs: pridėti regresijos testai visoms 4 taisyklėms, išimtims, temperatūros skaitymui, normoms ir būklės tekstui.
- Testai: `node --check js/*.js` OK; **46/46** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Automatinis „9. Tyrimai ir rezultatai“ pildymas, Quick Chips ir bendras Temp. (°C) apjungimas (šaka work/tyrimai-ir-temp-apjungimas-20261228, bazė main 484a6e0)
- Pakeista:
  - vetas3.html: po 9 skiltimi „Tyrimai ir rezultatai“ pridėta 8 greito pridėjimo mygtukų (Quick Chips) eilutė (`#t-tests-chips`) ir peržiūros užuomina (`#t-tests-hint`); atnaujintas `js/treatments.js?v=20261228-tests1`.
  - js/treatments.js: sujungta bendra profilaktikos taisyklė (`isProphylaxisContext`), pridėtas automatinis tyrimų parinkimas pagal diagnozę ir preparatą (`suggestPerformedTests`: profilaktika → `Klinikinė apžiūra prieš procedūrą`, mastitas → `Bendras klinikinis tyrimas, tešmens palpacija, pieno apžiūra`, reprodukcija/gimda → `... rektinis tyrimas`, medžiagų apykaita → `... ekspres tyrimas`, kvėpavimo ligos → `... plaučių auskultacija`, kiti → `Bendras klinikinis tyrimas`), Quick Chips pridėjimas be dubliavimo (`appendTestChipText`), ir temperatūros perkėlimas iš 8 į 9 skiltį formatu `(t° 39,8 °C)` (`composePerformedTestsText`, kad PDF žurnale nesidubliuotų). Ranka redaguojant ar spaudžiant Quick Chips diagnozės perrašymas sustabdomas, o temperatūra vis tiek pridedama gale.
  - tests/animal-condition.test.cjs ir tests/animal-card.test.cjs: išplėsti testai 9 skilties taisyklėms, Quick Chips ir temperatūros formatavimui.
- Testai: `node --check js/*.js` OK; **46/46** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Grupinio gydymo režimas, skaidymas į atskirus įrašus ir individualios baigtys bendrame įraše (šaka work/grupinis-gydymas-ir-baigtys-20261228, bazė main 3424dc5)
- Pakeista:
  - vetas3.html: po gyvulių pasirinkimo sąrašu pridėtas grupinio režimo blokas (`#t-group-mode-box`) su ženkliuku „Grupinis įrašas (pasirinkta: X gyv.)“ ir pasirinkimu „Sukurti vieną bendrą įrašą visai grupei“ (numatytasis) / „Sukurti po atskirą įrašą kiekvienam gyvuliui“; pridėtas `id="t-temp-wrap"` temperatūros paslėpimui, parinktis `Įvairi` ir daugiskaitos `Kliniškai sveiki`; atnaujinti `?v=20261228-group1` failams `js/animals.js` ir `js/treatments.js`.
  - js/treatments.js: kai pasirinkta ≥ 2 gyvulių, paslepiamas ir išvalomas `Temp. (°C)`, profilaktikai automatiškai parenkama `Kliniškai sveiki` + `Klinikinė grupės apžiūra prieš procedūrą`, grupiniam gydymui `Patenkinama` + `Bendras klinikinis grupės tyrimas`, prie Quick Chips pridėtas `+ Išmatų koprologinis tyrimas` (iš viso 9); pasirinkus „Po atskirą įrašą kiekvienam gyvuliui“, vaistų kiekis tiksliai padalinamas per `splitQtyAcrossAnimals` (išsaugant tikslią sumą sandėlyje) ir sukuriami nuoseklūs atskiri įrašai su kiekvieno gyvulio amžiumi bei lytimi.
  - js/animals.js: pridėtos individualios baigtys bendruose įrašuose (`t.animalOutcomes`, `getTreatmentOutcomeForAnimal`, `isTreatmentOutcomeOpenForAnimal`, `summarizeGroupOutcomes`, `setTreatmentAnimalOutcome`), todėl gyvulio kortelėje arba po VIC sąrašo importo galima vienai iš grupės karvių pažymėti pvz. `Išvežtas į skerdyklą`, o likusioms — `Pasveiko` (žurnale ir PDF rodoma pvz. `Pasveiko (LT0004: Išvežtas į skerdyklą)`), neliečiant eilės numerių ir sandėlio.
  - tests/animal-condition.test.cjs ir tests/animal-card.test.cjs: pridėti regresijos testai grupiniam režimui, `splitQtyAcrossAnimals` ir dalinėms grupinių įrašų baigtims.
- Testai: `node --check js/*.js` OK; **46/46** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – v3.0 I etapas: „Aktyvūs gydymai“, grandininiai tęsiniai, atskiros pieno/mėsos išlaukos ir idempotentiškumas (šaka work/v3-etapas1-aktyvus-tesiniai-20261228, bazė main dbdcc72)
- Pakeista:
  - vetas3.html: skiltyje „Gydymas“ pridėta kortelė „Aktyvūs gydymai“ (`#t-active-card`, `#t-active-table`), tęsinio juosta (`#t-continue-banner`, `#t-continue-cancel`), 13 skilties pradinės būsenos pasirinkimas (`<select id="t-outcome">`: `Gydoma`, `Atlikta`, `Pasveiko`, `Nugaišo`, `Išvežtas į skerdyklą`) su užuomina (`#t-outcome-hint`); atnaujinti `?v=20261228-v3e1` failams `js/animals.js` ir `js/treatments.js`.
  - js/treatments.js: įdiegti I etapo laukai (`parent_treatment_id`, `idempotency_key`, `outcome_date`, `planned_doses_count`, `course_end_at`, `milk_withdrawal_until`, `milk_withdrawal_status`, `meat_withdrawal_until`, `meat_withdrawal_status` įskaitant `'prohibited'`); automatinis `Atlikta` (tik vienkartinei profilaktikai) vs `Gydoma` (kursui / gydymui / tęsiniui); „Aktyvūs gydymai“ lentelė su žyma `⏳ Reikia įvertinti baigtį` (`NOW() > course_end_at`), `[✓ Pasveiko]`/`[✓ Atlikta]` ir `[↻ Tęsti gydymą]`; atominis tęsimo išsaugojimas per vieną `persistMany` su mygtuko blokavimu (`disabled`), `idempotency_key` apsauga nuo dubliavimo ir tėvinio etapo statuso patikra prieš pakeičiant jį į `Gydymas tęsiamas` (palaikant ir 1 karvės tęsimą iš grupinio įrašo); panaikintas automatinis nesusijusių 7 d. įrašų perrašymas.
  - js/animals.js: `Gydymas tęsiamas` laikoma užbaigta tarpine būsena (nebe atviras), įrašant baigtį fiksuojama `outcome_date`, o gyvulio kortelėje rodomos atskiros pieno ir mėsos `MAX` išlaukos kartu su neišspręstomis `⚠️`/`🚫` būsenomis bei greitas mygtukas `[↻ Tęsti]`.
  - tests/treatment-stage1.test.cjs (naujas), tests/animal-card.test.cjs, tests/animal-condition.test.cjs: pridėti regresijos testai visai I etapo logikai.
- Testai: `node --check js/*.js` OK; **47/47** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta. Kitas darbas: II etapas (antibiotikų saugiklis, tyrimai tik paspaudus, grupinis režimas su atskirais įrašais gydymui, 90 d. recidyvų grandinės ir 60 d. recidyvo įspėjimas).

## 2026-12-28 – v3.0 II etapas: antibiotikų saugiklis, pasirenkami tyrimų Quick Chips, grupinio režimo numatytasis skaidymas ir 90 d./60 d. recidyvų grandinės (šaka work/v3-etapas2-automatizavimas-recidyvai-20261228, bazė main 3c78baf)
- Pakeista:
  - vetas3.html: po gyvulių sąrašu pridėtas 90 d. gydymų grandinių ir 60 d. recidyvo įspėjimo blokas (`#t-relapse-box`, `#t-relapse-warning`, `#t-relapse-history`); atnaujintas `js/treatments.js?v=20261228-v3e2`.
  - js/treatments.js:
    1. Pridėtas antibiotikų saugiklis (`isAntimicrobialTextOrCard`, naudojantis `isAntimicrobialCard` ir antimikrobinių medžiagų sąrašą): kai pasirinktas antimikrobinis vaistas, `suggestAnimalCondition` niekada automatiškai neparenka `Kliniškai sveikas`/`Kliniškai sveiki` (siūlo `Patenkinama`, paliekant galimybę keisti ranka; kritiniai požymiai vis tiek turi 1 prioritetą → `Sunki`).
    2. 9 skiltis („Tyrimai ir rezultatai“) nebeužpildoma automatiškai — į žurnalą patenka tik aiškiai pažymėti (Quick Chips) arba ranka įrašyti tyrimai; pagal diagnozę mėlynai paryškinami rekomenduojami Quick Chips (`getRecommendedQuickChips`), o jau pasirinkti — žaliai; įvesta temperatūra išsaugant toliau pridedama `(t° X °C)`.
    3. Grupiniame režime (`≥ 2` gyvuliai) paslepiama temperatūra ir recidyvų blokas; profilaktikai (be antibiotikų ir ne tęsiniui) automatiškai parenkamas vienas bendras įrašas, o gydymui ir grupiniam tęsimui — po atskirą įrašą kiekvienam gyvuliui (kol vartotojas ranka neperjungia).
    4. Pasirinkus 1 gyvulį rodomos paskutinių 90 d. neprofilaktinės gydymų grandinės (`buildAnimalTreatmentChains`, `getRecentTreatmentChains`: pradinė data, etapai, diagnozė, visi grandinės vaistai, galutinė baigtis) ir `⚠️ Galimas recidyvas` (`detectRelapseWarning`), tik jei nauja diagnozė sutampa su jau užbaigta grandine per 60 d. (aktyviai `Gydoma` grandinei rodoma neutrali nuoroda be recidyvo įspėjimo).
  - tests/treatment-stage2.test.cjs (naujas), tests/animal-card.test.cjs, tests/animal-condition.test.cjs, tests/treatment-stage1.test.cjs: pridėti regresijos testai visai II etapo logikai.
- Testai: `node --check js/*.js` OK; **48/48** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Visiško švaraus starto mygtukas bandomajai aplinkai (šaka work/visiskas-svarus-startas-20261228, bazė main c4e436c)
- Pakeista:
  - vetas3.html: skiltyje „Nustatymai ir kopijos“ pridėtas raudonas mygtukas `#wipe-clean-start` („Visiškas švarus startas (ištrinti visus asmeninius duomenis)“) ir būsenos eilutė `#wipe-clean-start-msg`; atnaujintas `js/settings-backup.js?v=20261228-clean1`.
  - js/settings-backup.js: pridėta `buildCleanStartPayload(currentM)` ir `#wipe-clean-start` eiga — prieš valymą automatiškai atsisiunčia JSON atsarginę kopiją, reikalauja patvirtinimui įrašyti `ŠVARUS STARTAS`, atomiškai per `persistMany` išvalo ūkius, gyvulius, veterinaro ir paslaugų teikėjo rekvizitus, tiekėjus, vaistų partijas, likučius, judėjimus, sąskaitas, paraiškas, atliekas, mėnesinius archyvus, gydymų ir narkotikų žurnalus, **palikdamas** neutralų vaistų katalogą (kortelių išlaukų/dozavimo taisykles ir PDF nuorodas, nuvalant savikainos laukus), R2 PDF failus bei DI API raktus, ir sinchronizuoja tuščią būseną debesyje.
  - tests/clean-start.test.cjs (naujas): regresijos testai `buildCleanStartPayload` ir `vetas3.html` susiejimui.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, gyvas debesies valymas, CI. Į `main` nesujungta.

## 2026-12-28 – Trumpi ūkių pavadinimai ekrane (`farm.shortName`) (šaka work/ukiu-trumpi-pavadinimai-20261228, bazė main 8672663)
- Pakeista:
  - js/app-core.js: pridėta `farmDisplayName(f)` (`f.shortName || f.holder + (valda)`), atnaujinti `ownerLabel` ir visi ūkių pasirinkimai (`syncFarmSelectors`), o ūkių lentelėje (`renderFarmsTable`) pridėtas stulpelis „Trumpas pavadinimas (ekrane)“ su įvedimo laukeliu ir mygtuku „Išsaugoti“; oficialus `f.holder` (PDF žurnalams, sąskaitoms, VVAIS) neliečiamas.
  - js/animals.js: pakartotinai įkeliant VIC Word gyvulių sąrašą išsaugomas esamas `farm.shortName`.
  - vetas3.html: atnaujinti `?v=20261228-short1` failams `js/app-core.js` ir `js/animals.js`.
  - tests/clean-start.test.cjs, tests/animal-card.test.cjs, tests/animal-condition.test.cjs, tests/treatment-stage1.test.cjs: pridėtas `farmDisplayName` regresijos testas ir atnaujintos `?v=` patikros.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Gyvulių veislių trumpinimas sąrašuose (pirmosios žodžių raidės + užvedimo/paspaudimo išskleidimas) (šaka work/veisliu-trumpinimas-20261228, bazė main 1dceed2)
- Pakeista:
  - js/app-core.js: pridėta `abbreviateBreed(breed)` (pvz., `Lietuvos juodmargiai` → `LJ`, `Lietuvos žalieji` → `LŽ`, `Lietuvos juodmargiai x Holšteinai` → `LJH`).
  - js/animals.js: gyvulių lentelėje (`fillTable`) veislė rodoma sutrumpintai su `title` užuomina užvedus pelę ir galimybe paspaudus/bakstelėjus išskleisti pilną pavadinimą (neatidarant kortelės); gyvulio kortelėje ir spausdinime lieka pilnas veislės pavadinimas.
  - js/treatments.js: gydymo formos gyvulių pasirinkime (`renderMultiAnimalPicker`) veislė rodoma sutrumpintai su `title` užuomina pilnam pavadinimui.
  - vetas3.html: atnaujinti `?v=20261228-breed1` failams `js/app-core.js`, `js/animals.js`, `js/treatments.js`.
  - tests/clean-start.test.cjs ir kiti testai: pridėti `abbreviateBreed` testai ir atnaujintos `?v=` patikros.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Kompaktiškesnis gydymo skilties vaizdas ir trumpi ūkių pavadinimai išlaukose bei žurnale ekrane (šaka work/kompaktiskesnis-gydymo-vaizdas-20261228, bazė main 6e0f8d4)
- Pakeista:
  - js/treatments.js: „Aktyvios ir preliminarios išlaukos“ (`renderActiveWithholds`) ir gydymų žurnalo lentelėje ekrane (`renderT`) rodomas trumpas ūkio pavadinimas (`farm.shortName` su pilnu oficialiu `holder_info` užvedus pelę); iš „Aktyvių išlaukų“ kiekvienos eilutės pašalinta pasikartojanti teksto uodega; oficialus PDF spausdinimas (`#tprint`) lieka su pilnais oficialiais duomenimis.
  - vetas3.html: kortelės „Aktyvios ir preliminarios išlaukos“ ir „Aktyvūs gydymai“ padarytos suskleidžiamos (`<details open>`), atnaujintas `js/treatments.js?v=20261228-compact1`.
  - Testai: atnaujintos `?v=` patikros; `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Gyvulio kortelėje privati informacinė vaistų savikaina (šaka work/korteles-vaistu-savikaina-20261228, bazė main 0fe33fb)
- Pakeista:
  - js/animals.js: pridėta ir eksportuota `calculateAnimalMedicineSpend(history, mDb)`, kuri suskaičiuoja bendrą gyvuliui sunaudotų vaistų savikainą (be PVM) ir kiekvieno gydymo savikainą (grupinių gydymų vaistų savikainą padalija iš gydytų gyvulių skaičiaus; nežinomos partijų kainos pažymimos atskirai); `renderAnimalCard` sujungtas su `#animal-card-cost-toggle` (`◉ Rodyti kainas`) ir `#animal-card-cost-summary` bei prideda `private-cost` stulpelį „Savikaina (be PVM)“ tik ekrane, niekada `#animal-card-print` spausdinime.
  - js/app-core.js: `wirePrivateCostToggle` perjungus kainų matomumą atnaujina ir atidarytą gyvulio kortelę (`renderAnimalCard(activeAnimalCardKey)`).
  - vetas3.html: gyvulio kortelėje pridėti `#animal-card-cost-toggle` ir `#animal-card-cost-summary`, atnaujinti `?v=20261228-cost1` failams `js/app-core.js` ir `js/animals.js`.
  - tests/animal-card.test.cjs ir kiti testai: pridėti `calculateAnimalMedicineSpend` vienetiniai testai (vienas gyvulys, grupinio gydymo padalinimas, nežinoma partijos kaina) ir atnaujintos `?v=` patikros.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Kompaktiška „Vaistai“ skiltis: suskleidžiami įkėlimo blokai ir paaiškinimai po „?“ ženkliuku (šaka work/vaistu-skilties-kompaktiskumas-20261228, bazė main 01e749d)
- Pakeista:
  - css/app.css: pridėti `.card-details` (suskleidžiamos kortelės su `▸`/`▾` rodykle) ir `.info-tip` (mažas apvalus `?` paaiškinimo mygtukas su išskleidžiamu tekstu) stiliai.
  - vetas3.html: „Vaistai“ skiltyje virš „Likučių“ esantys blokai (`1. Nauja tiekėjo sąskaita`, `VVAIS paraiškos`, `Oficialus vaistų katalogas`, `Preparato aprašas ir išlaukos`) pagal nutylėjimą suskleisti į `.card-details`, o ilgi paaiškinimų tekstai paslėpti po mažais `?` mygtukais; atnaujinti `?v=20261228-medui1` failams `css/app.css`, `js/invoices.js`, `js/medicine-ledgers.js`, `js/registry-reconcile.js`.
  - js/medicine-ledgers.js, js/invoices.js, js/registry-reconcile.js: paspaudus „Aprašas“, „Papildyti EMA PDF“, „Papildyti trūkstamus vaistų aprašus“ ar atidarant kortelę iš VMVT sutikrinimo, `#medicine-card-details` automatiškai išsiskleidžia.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – „Likučių“ lentelėje siauras „Laisva“ stulpelis su vienetais prieš „Vaistas“ (šaka work/likuciu-laisvas-stulpelis-20261228, bazė main 84132d9)
- Pakeista:
  - js/medicine-ledgers.js: `#stock` lentelėje stulpelis „Laisva“ (laisvas naudoti kiekis su matavimo vienetu iškart šalia skaičiaus, pvz. `100 ml`, siauras, `nowrap`, paryškintas) perkeltas iškart po „Sandėlis“ ir prieš pat „Vaistas“; pašalintas perteklinis atskiras „Vnt.“ stulpelis; atitinkamai pakoreguoti mygtukų („Aprašas“, „Sąskaita“, „Flakonai“) ir galiojimo įspėjimo stulpelių indeksai.
  - vetas3.html: atnaujintas `js/medicine-ledgers.js?v=20261228-stockcol1`.
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – Bendras sąsajos vaizdo tvarkymas: suskleidžiami blokai, vienodi stiliai, kompaktiški tarpai ir tamsios temos `?` (šaka work/bendras-vaizdo-tvarkymas-20261228, bazė main ba3b410)
- Pakeista:
  - vetas3.html: „Gyvuliai“ skiltyje VIC Word importas suskleistas į `#animal-upload-details` (`.card-details`) su `?` paaiškinimu; „Vaistai“ skilties apačioje esantys „Užpajamavimo žurnalas“, „Žurnalas pagal vaistą“ ir „Medicininių atliekų žurnalas (B1-562)“ suskleisti į `.card-details` su `?` paaiškinimais; „Gydymai“ skiltyje „Aktyvios ir preliminarios išlaukos“ ir „Aktyvūs gydymai“ suvienodinti su `.card-details` stiliumi; atnaujinti `?v=20261228-ui2` failams `css/app.css` ir `js/medicine-ledgers.js`.
  - js/medicine-ledgers.js: paspaudus „Atidaryti atliekų žurnalą“ įspėjimo juostoje automatiškai išskleidžiamas `#medical-waste-details`.
  - css/app.css: sumažinti kortelių ir antraščių tarpai, pridėtas švelnus lentelių eilučių paryškinimas užvedus pelę (`tbody tr:hover td`), `.info-tip` spalvos perkeltos į CSS kintamuosius (veikia ir tamsioje temoje).
- Testai: `node --check js/*.js` OK; **49/49** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – v3.0 III etapas: Adaptyvus galvijų diagnozių katalogas ir 4 dalių tešmens ketvirčių SVG valdiklis (šaka work/v3-etapas3-diagnozes-tesmuo-20261228, bazė main bc39041)
- Pakeista:
  - js/diagnoses-udder.js: sukurtas adaptyvus galvijų diagnozių katalogas (`cow`, `calf`, `heifer`, `bull`; kitoms rūšims nei galvijai slepiamas), TOP dažniausių ir kategorizuoto pilno katalogo / autocomplete filtravimas (fiziologiškai netinkančios, pvz., mastitas buliui ar veršeliui, paslepiamos), 4 dalių tešmens ketvirčių SVG generatorius (96×96 px interaktyvus su `KP`/`DP`/`KU`/`DU` ir 22×22 px miniatiūra be raidžių), diagnozės teksto prierašo formatavimas (`(kairysis užpakalinis ketvirtis)` / `(… ketvirčiai)` neliečiant nesusijusių skliaustelių), intramaminių vaistų atpažinimas (`QJ51`/`QJ54`, `švirkšt.`, intramaminis būdas) ir proporcingas švirkštukų paskirstymas kelioms karvėms (`splitQtyByWeights`).
  - vetas3.html: po `10. Diagnozė *` pridėti `#t-diag-catalog-wrap` (grupės filtrai, TOP greitieji mygtukai, `+ Kitos diagnozės…`, kategorizuotas katalogas / autocomplete) ir `#t-udder-wrap`; prijungtas `js/diagnoses-udder.js?v=20261228-stage3-1` ir atnaujintas `js/treatments.js?v=20261228-stage3-1`.
  - js/treatments.js: integruotas katalogas (su II etapo būklės ir rekomenduojamų tyrimų paryškinimu), interaktyvi tešmens ketvirčių schema (1 karvei ir kelioms karvėms su `[Visi 4]` mygtuku prie kiekvienos karvės įsago), automatinis intramaminių švirkštukų dozavimas su rankinio perrašymo apsauga, proporcingas nurašymas ir per-karvę `udder_quarters` / diagnozės saugojimas skaidant į atskirus įrašus, bei 22×22 px miniatiūrinė ketvirčių ikona „Aktyviuose gydymuose“ ir „Recidyvų istorijoje“.
  - tests/diagnoses-udder-stage3.test.cjs ir esami `?v=` testai: pridėti išsamūs III etapo vienetiniai testai.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS (be `*live*` ir `*browser*`).
- Nepatikrinta: tikras naršyklės vaizdas, CI. Į `main` nesujungta.

## 2026-12-28 – v3.0 III etapo patikslinimai: antimikrobiniai vaistai niekada nelaikomi profilaktika, kurso perskaičiavimas ir tęsinių ketvirčiai (šaka work/v3-etapas3-diagnozes-tesmuo-20261228)
- Pakeista:
  - js/treatments.js: `suggestInitialOutcome` ir `renderActiveTreatments` papildyti antibiotikų saugikliu — intramaminiai antibiotikai (pvz., užtrūkinimui) visada traktuojami kaip gydymas (`Gydoma` / `✓ Pasveiko`), o neantibiotiniai intramaminiai kamščiai lieka profilaktika (`Atlikta`); pataisytas `onCourseChange`, kad keičiant kurso trukmę intramaminiams švirkštukams perskaičiuotų pagal pažymėtų ketvirčių sumą; `startTreatmentContinuation` ir `cancelTreatmentContinuation` išvalo senus ir perima tęsiamo įrašo `udder_quarters`; kelioms karvėms su skirtingais ketvirčiais automatiškai parenkamas skaidymas į atskirus įrašus.
  - tests/treatment-stage1.test.cjs: pridėti užtrūkinimo su kamščiu (`Atlikta`) vs intramaminiu antibiotiku (`Gydoma`) testai.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Grafinė tešmens ketvirčių ikona vietoj ilgo ketvirčių teksto gydymo žurnale, kortelėje ir PDF (šaka work/zurnalo-tesmens-ikona-20261228, bazė main 83222c2)
- Pakeista:
  - js/diagnoses-udder.js: pridėta `createUdderMiniSvgHtml(selectedQuarters, size)` PDF spausdinimui; `createUdderMiniSvg` perkelta su `marginLeft: 5px`, kad būtų rodoma iškart po diagnozės teksto.
  - js/treatments.js: gydymo žurnale ekrane (`renderT`), oficialiame PDF spausdinime (`#tprint`), „Aktyviuose gydymuose“ ir „Recidyvų istorijoje“ vietoj ilgo prierašo `(kairysis … ketvirtis/ketvirčiai)` iškart po diagnozės rodoma grafinė 4 ketvirčių SVG ikona (užvedus pelę rodomas pilnas tekstinis paaiškinimas).
  - js/animals.js: tas pats pritaikyta gyvulio kortelės gydymų istorijoje ir jos spausdinime.
  - vetas3.html, tests/*.test.cjs: atnaujinti `?v=20261228-stage3-2` ir pridėtas `createUdderMiniSvgHtml` testas.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Trumpinti gyvulių numeriai ekrane (be `LT0000` priešdėlio), išlaikant pilnus numerius spausdinime ir DB (šaka work/trumpi-gyvuliu-numeriai-20261228, bazė main 488fa2a)
- Pakeista:
  - js/app-core.js: pridėta `shortAnimalNumber(raw)` (`LT000012345678` → `12345678`, veikia ir kelių numerių sąrašams, neliečia ne `LT0000` formatų).
  - js/animals.js, js/treatments.js, js/narcotics.js: visose ekrano lentelėse, gyvulių pasirinkime, kortelės antraštėje, aktyviose išlaukose, aktyviuose gydymuose, tęsinio juostoje, kelių karvių tešmens kortelėse, po-importo peržiūroje ir narkotinių nurašymų lentelėje numeriai rodomi be `LT0000` (su pilnu oficialiu numeriu užvedus pelę `title`); duomenų bazėje ir visose spausdinamose PDF / VMVT / SAM ataskaitose išlieka pilni oficialūs numeriai.
  - vetas3.html, tests/clean-start.test.cjs ir kiti testai: pridėti `shortAnimalNumber` vienetiniai testai ir atnaujinti `?v=20261228-shortnum1`.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Kompaktiškas „Aktyvūs gydymai“ lentelės išdėstymas (šaka work/aktyviu-gydymu-isdestymas-20261228, bazė main 81b4bc3)
- Pakeista:
  - js/treatments.js: `renderActiveTreatments` stulpeliai pertvarkyti į `Data / Nr.` (sumažinta data ir po ja mažesnis `Nr.`) → `Veiksmai` (`✓ Pasveiko`/`✓ Atlikta`, `↻ Tęsti`) → `Gyvulys` (trumpas numeris ir po juo kompaktiškas geltonas ženkliukas `⏳ Reikia įvertinti baigtį`, pašalinant perteklinį `Būsena` stulpelį) → `Diagnozė` → `Vaistai` → `Išlaukos`; sumažinti tarpai ir šriftai, kad eilutės neišsiplėstų.
  - vetas3.html, tests/*.test.cjs: atnaujintas `js/treatments.js?v=20261228-active1`.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Į `main` nesujungta.

## 2026-12-28 – Padidinti šriftai „Aktyviuose gydymuose“ nedidinant eilučių aukščio (šaka work/aktyviu-gydymu-sriftai-20261228, bazė main 81a742e)
- Pakeista:
  - js/treatments.js: `renderActiveTreatments` padidinti tekstų ir mygtukų šriftai (data `.86rem`, Nr. `.78rem`, veiksmai `.84rem`, gyvulio numeris `.96rem`, geltonas ženkliukas `.75rem`, diagnozė/vaistai/išlaukos `.94rem`), kartu sumažinant vertikalų `padding` (`2px`) ir `line-height` (`1.08–1.15`), kad eilutės liktų tokios pat siauros.
  - vetas3.html, tests/*.test.cjs: atnaujintas `js/treatments.js?v=20261228-active2`.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-28 – Ūkio ir darbo priemonių nepajamavimas į likučius + privačių išlaidų kaupimas prie ūkio (šaka work/ukio-priemoniu-islaidos-20261228, bazė main 896a930)
- Pakeista:
  - js/app-core.js: pridėti `isSupplyKind(kind, pharmaGroup)` ir `summarizeSupplyExpensesByOwner(mDb)`; `wirePrivateCostToggle` atnaujina ir `renderFarmsTable()`; ūkių lentelėje (`#farmtable`) įjungus „◉ Rodyti kainas“ atsiranda privatus stulpelis „Ūkio priemonės (be PVM)“ (su išskleidžiama išlaidų lentele `#farms-supply-expenses-panel` ir galimybe pašalinti klaidingą įrašą; niekada nespausdinama oficialiose ataskaitose).
  - js/invoices.js: sąskaitos peržiūroje pridėtas redaguojamas laukelis „Nepajamuoti (tik į išlaidas)“ (automatiškai pažymimas ūkio/darbo priemonėms); tokios eilutės nepatenka į `batches`/`movements`, bet jų suma vis tiek tikrinama su sąskaitos suma ir išsaugoma `db.supplyExpenses` prie pasirinkto ūkio (taip pat saugoma dublikatų patikra).
  - vetas3.html, tests/clean-start.test.cjs, tests/animal-card.test.cjs: pridėti `#farms-cost-toggle`, `#farms-supply-expenses-panel`, atnaujinti `?v=20261228-supplies1` ir pridėti vienetiniai testai.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-28 – Vienkartinis mygtukas perkelti senas ūkio priemones iš likučių į ūkio išlaidas (šaka work/perkelti-senas-priemones-20261228, bazė main cf8959d)
- Pakeista:
  - js/app-core.js: pridėta `migrateStockSuppliesToExpenses(mDb)` (saugi migracija: perkelia nenurašytas ūkio/darbo priemonių partijas ir jų užpajamavimus į `mDb.supplyExpenses` su pirkimo sumomis be PVM, pašalina jas iš `batches`/`movements`, o vaistus, biocidus ir jau nurašytas partijas palieka nepaliestas); `renderFarmsTable()` rodo mygtuką `#farms-migrate-supplies` tik kai likučiuose yra bent viena sena ūkio priemonė.
  - vetas3.html, tests/clean-start.test.cjs, tests/animal-card.test.cjs: pridėtas mygtukas `#farms-migrate-supplies`, atnaujintas `js/app-core.js?v=20261228-supplies2` ir pridėtas migracijos vienetinis testas.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-28 – Biocidų atskyrimas nuo vaistų likučių ir žurnalų + „Biocidų likučiai“ virš Biocidų žurnalo (šaka work/biocidu-atskyrimas-nuo-vaistu-20261228, bazė main 71142ba)
- Pakeista:
  - js/medicine-ledgers.js: `renderM()` išfiltruoja biocidus (`!isBiocideKind(...)`) iš vaistų likučių (`allBatches`), užpajamavimo žurnalo (`jMovs`) ir žurnalo pagal vaistą (`jdInMovs`), nieko neištrinant iš bendros duomenų saugyklos (`STORE_M`); `renderBio()` užpildo naują „Biocidų likučiai“ lentelę (`#bio-stock-table`) su kompaktišku „Laisva“ stulpeliu ir varnele „rodyti ir tuščias partijas“ (`#bio-stock-zero`).
  - js/app-core.js: `renderPills()` neberodo `Biocidai` filtro mygtuko vaistų skiltyje, paliekant `GROUPS` ir `matchGroup(..., "biocides")` klasifikacijai ir testams.
  - vetas3.html, tests/clean-start.test.cjs, tests/animal-card.test.cjs: pridėta kortelė `#bio-stock-card` virš biocidų panaudojimo formos `#tab-biocides` skiltyje, atnaujinti `?v=20261228-biosep1` ir pridėtos sąsajos patikros.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-28 – Narkotinių vaistų atšaukimo (grąžinimo) korekcijų įskaitymas sandėlio žurnaluose ir išrašuose (šaka work/narkotiniu-grazinimas-likuciuose-20261228, bazė main 3563f27)
- Pakeista:
  - js/medicine-ledgers.js: `usedBatchInMonth`, `usedBatchInPeriod`, `batchBalanceUpToMonth`, `usedInMonth` ir `balanceUpToMonth` dabar įskaito `loadN().corrections` (grąžintus nepanaudotų narkotinių nurašymų korekcinius įrašus bei likučio tikslinimus), todėl po narkotinio nurašymo atšaukimo sandėlio išrašuose ir žurnaluose likutis bei sunaudotas kiekis sutampa su realiu partijos likučiu, išlaikant pirminių įrašų atsekamumą.
  - vetas3.html, tests/clean-start.test.cjs, tests/medicine-ledgers-integrity.test.cjs: atnaujintas `js/medicine-ledgers.js?v=20261228-narcbal1` ir pridėtas vienetinis testas atšaukto narkotinio nurašymo grąžinimui (20 ml − 13 ml + 13 ml = 20 ml, sunaudota 0 ml).
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-28 – Pataisyta PDF išsaugojimo patvirtinimo klaida dėl gydytojo vardo (`root.VETSTORE` / `root.STORE_M`) (šaka work/pdf-patvirtinimo-vardo-pataisa-20261228, bazė main b5dab74)
- Pakeista:
  - js/app-core.js: konstantos `STORE_A`, `STORE_M`, `STORE_T`, `STORE_N`, `STORE_SUP`, `KEYSTORE`, `VETSTORE`, `PROVIDER_STORE` papildomai priskirtos `window`, nes `const` nėra pasiekiamos per `window.*` / `root.*` IIFE moduliuose (`monthly-archive.js`, `medical-waste.js`, `paraiskos.js`).
  - js/monthly-archive.js: `buildMonthlyArchiveCoverHtml` ir „Patvirtinti PDF išsaugojimą“ (`confBtn.onclick`) dabar saugiai skaito `VETSTORE` (`"vet_doctor_name"`) ir saugo į `STORE_M` (`"vet_vaistai_v1"`), todėl paspaudus mygtuką nebepraneša apie neįrašytą gydytojo vardą.
  - vetas3.html, tests/clean-start.test.cjs, tests/animal-card.test.cjs: atnaujinti `?v=20261228-pdfname1` žymekliai.
- Testai: `node --check js/*.js` OK; **50/50** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo patvirtinimą.

## 2026-12-29 – NVSC biocidų katalogas, kortelės ir žurnalo skaičiuoklė (I etapas)
- Darbo šaka: `work/biocidu-katalogas-skaiciuokle-20261229`, pradinė `main` versija `8a3be900103ecf7397716ab93bd294bf971ff465`. Prieš darbą perskaitytos bendro darbo taisyklės ir biocidų apskaitos kontekstas. Į main nejungti, kol nepatikrinta naršyklėje ir su Vytu.
- Sutarta: tik esamų trijų laukų (paskirtis ir faktinė vieta; neprivaloma faktinė darbų apimtis; faktinis sunaudotas produkto kiekis) pasiūlymai. Papildomos žinios apie tirpalą, koncentraciją, sąlygas, saugą ir ekspoziciją lieka kortelėje / skaičiuoklėje, ne oficialiame žurnale. Esamas patvirtinimas, nurašymas, likučių ir PDF logika nepakeista; rankinis pildymas išliko.
- `js/biocide-assist.js`: atskira NVSC XML katalogo paieška, tiesioginio atnaujinimo bandymas, rankinis XML failo įkėlimas, atskira IndexedDB saugykla su paskutinio importo laiku, paieška pagal paskirtį, pavadinimą, liudijimą, identifikatorių. Netinkamas XML nekeičia ankstesnės kopijos. Vartotojas aiškiai susieja konkretų produktą ir liudijimą su savo kortele. Tikro pateikto XML patikra Python: 1 709 unikalūs ID, XML 1.0 netinkamas valdymo simbolis pareiškėjo tekste pakeistas tarpu; visas failas perskaitomas. Šaltinio XML neturi tiesioginių PDF adresų. Per nuorodą galima atidaryti NVSC paiešką ir parsisiųsti konkretų oficialų dokumentą.
- PDF per esamus Gemini / Claude API raktus ištraukiamas redaguojamas, NIEKADA automatiškai nepatvirtinamas juodraštis. Žmogus sutikrina produkto tapatybę, šaltinį, redakciją, galiojimo datą, puslapį, citatą, kiekvieną scenarijų bei sąlygas. Patvirtintos taisyklės ir ankstesni jų variantai saugomi esamoje `STORE_M.catalog[med_key]` kortelėje kaip `biocideProfile`, `biocideProfileHistory`, susiejimas kaip `biocideRegistry`; esamas persist/sync kelias, SQL/RLS nekeisti. Originalūs PDF saugomi įrenginio IndexedDB (atskiri nuo apskaitos). Katalogo ir PDF debesies kopijavimas / tarpusavio įrenginių sinchronizavimas šiame etape neįgyvendintas.
- Skaičiuoklė: atskirai vandens ir galutinio tirpalo pagrindai, tiesioginis produktas, normos pagal plotą, tūrį, gyvūnus, objektus, svorį arba ruošiamą tirpalą, patvirtintos normų ribos bei pasirenkama numatytoji norma, išeiga tik kai oficialiai nurodyta, vnt. nedalomumo apsauga (neapvalinama tyliai), suderinamų matavimo vienetų konvertavimas, 0,001 žurnalo tikslumo apsauga. Neaiškiai normai - rankinis režimas. Galiojanti patvirtinta kortelė ir atitinkantis susietas registro liudijimas būtini skaičiuojant; pasiūlymas nėra panaudojimo patvirtinimas. Dabartinių registracijos duomenų nepavykus gauti, tai nėra teisinio galiojimo garantija.
- `vetas3.html`: biocidų katalogo blokas, kortelių instrukcijų būsenos, produkto kartelės redaguojami laukai, oficialaus PDF įkėlimas ir pasirinktos partijos skaičiuoklė; `js/medicine-ledgers.js` tik papildomas refresh iškvietimas, nekeičiant nurašymo ir spausdinimo.
- Testai: visi JS sintaksės patikrinimai ir 50 vietinių CJS testų praėjo (įskaitant naują `tests/biocide-assist.test.cjs` ir esamą biocidų žurnalo regresiją). 6 testai neįtraukti (gyvo ryšio, naršyklės bei vietoje neturimo suspausto VMVT katalogo testas). Paruoštas papildomas `tests/biocide-assist-browser.test.cjs` sintetinėms kortelėms, nurašymui, XML importui ir duomenų išlikimui, bet Chromium vykdomojo failo šioje aplinkoje nėra, todėl browser testo rezultatas NEPATVIRTINTAS. Realus DI nuskaitymas API raktu, NVSC fetch per naršyklę/CORS, PDF debesies kopija, mobilus vaizdas ir faktinė Supabase sinchronizacija netikrinti. Tikrų apskaitos įrašų nelieta.
- Kitas žingsnis: bandymas su Vytu (Farm Extra oficialus PNO4600 PDF, iš pradžių tik juodraštis), tikrinant 3 žurnalo laukus, faktinį nurašymą ir esamą PDF. Po to katalogo/PDF centralizuotos debesies kopijos, pagal poreikį išplėsti normų formatą. 

## 2026-12-29 – Biocidų P0 užbaigimas ir realios „Chromium“ naršyklės patikra (šaka work/biocidu-katalogas-skaiciuokle-20261229, PR #11)
- Pakeista:
  - `js/biocide-assist.js`: atskirtas 0-likučio kortelių redagavimas (`manualCardKey` + „Redaguoti kortelę“ `#bio-card-list` sąraše, slepiant tik skaičiuoklę `#bio-calc-section`); pridėta `evaluateRegistryStatus` (aiški nežinoma / pasenusi >30 d. / nerasta / pasibaigusi NVSC būsena); pridėta `formatScenarioInfo` (normos vienetas, vandens vs. galutinio tirpalo pagrindas, išeiga, sąlygos, PDF puslapis ir citata); perjungiant sandėlį, partiją, datą ar scenarijų išvalomi seni automatiniai pasiūlymai; pakeitus kiekį ranka rodomas pranešimas, kad tai rankinis kiekis; PDF DI nesėkmė nebeperrašo redaguojamo/patvirtinto profilio ir filtruoja API raktus klaidos tekste; tikrinamas normalizuotas liudijimo Nr. ir NVSC galiojimas prieš patvirtinimą.
  - `vetas3.html`, `css/app.css`: pridėtas `#bio-calc-section` apvalkalas, mobilus 375 px teksto/laukų laužymas (`overflow-wrap:anywhere`, `min-width:0`, `max-width:100%`), atnaujinti `?v=20261229-bio2`.
  - `tests/biocide-assist.test.cjs`, `tests/biocide-assist-browser.test.cjs`, `BIOCIDU_DARBU_PERDAVIMAS.md`: išplėsti vienetiniai ir naršyklės testai, pažymėti atlikti P0 punktai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS; realios „Chromium“ naršyklės Playwright P0 patikra (10/10 scenarijų PASS, 0 JS klaidų, 0 px mobilus išlipimas 375×812). Į `main` dar NEsujungta (laukia realaus PDF juodraščio peržiūros ir Vyto patvirtinimo).
- Sujungta į `main` pagal Vyto patvirtinimą (2026-12-29); prieš jungimą sukurta atsarginė šaka `backup/main-before-biocidu-katalogas-pr11-20261229`. Liko gyvas patikrinimas su tikru PDF (pvz. Farm Extra PNO4600) bei P1–P3 etapai (NVSC tiesioginis fetch/CORS, centralizuota DB/R2 saugykla telefonui, papildomi normų tipai).

## 2026-12-29 – 1 paspaudimo biocido paieška NVSC kataloge (šaka work/biocidu-greita-nvsc-paieska-20261229, bazė main d146a85)
- Pakeista:
  - `js/biocide-assist.js`, `vetas3.html`: pridėtas `cleanSearchName()` (nuima pakuotės dydį pavadinimo gale, pvz., „Farm Extra 20 l“ → „Farm Extra“), mygtukas **„Ieškoti NVSC“** prie kiekvienos kortelės `#bio-card-list` sąraše ir **„Ieškoti NVSC kataloge“** (`#bio-find-in-reg`) biocido kortelėje `#bio-assist` — 1 paspaudimu atidaro NVSC katalogą, įrašo pavadinimą į paiešką ir iškart parodo atitikmenis susiejimui; atnaujintas `?v=20261229-bio3`.
  - `tests/biocide-assist.test.cjs`, `tests/biocide-assist-browser.test.cjs`: pridėti `cleanSearchName` testai ir atnaujintas mygtuko selektorius.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main` pagal vartotojo prašymą.

## 2026-12-29 – Išmanusis sąskaitų biocidų pavadinimų valymas NVSC paieškoje (šaka work/biocidu-ismanioji-paieska-20261229, bazė main 1a4787b)
- Pakeista:
  - `js/biocide-assist.js`, `vetas3.html`: `cleanSearchName()` dabar nuima pakuotės dydžius ir be tarpo (`28kg`) bei tipinius sąskaitų aprašomuosius žodžius (`šarminis`, `ploviklis`, `dezinfekantas` ir t. t.), tad pvz. „Farm Extra šarminis ploviklis 28kg“ tampa „Farm Extra“; pridėta `bestRegistryQuery()` (jei tiksli frazė nieko neranda, automatiškai patrumpina nuo galo iki randamo pavadinimo NVSC kataloge); atnaujintas `?v=20261229-bio4`.
  - `tests/biocide-assist.test.cjs`: pridėti „Farm Extra šarminis ploviklis 28kg“ ir `bestRegistryQuery` vienetiniai testai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Aiškus PDF įkėlimo mygtukas biocido kortelėje ir tuščio „Atidaryti išsaugotą PDF“ paslėpimas (šaka work/biocidu-pdf-mygtukas-20261229, bazė main dfffbc0)
- Pakeista:
  - `vetas3.html`, `js/biocide-assist.js`: vietoje paprasto failo įvesties laukelio pridėtas aiškus mygtukas **„📄 Įkelti oficialų PDF (DI)“** (`#bio-pdf-btn`, su būsena „⏳ Nuskaitomas PDF…“ vykdymo metu), o mygtukas **„Atidaryti išsaugotą PDF“** (`#bio-pdf-open`) rodomas tik tada, kai kortelėje jau yra išsaugotas PDF (`p?.pdfKey`); atnaujintas `?v=20261229-bio5`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Abu PDF mygtukai biocido kortelėje visada matomi (šaka work/biocidu-rodyti-pdf-mygtuka-20261229, bazė main eb3d801)
- Pakeista:
  - `vetas3.html`, `js/biocide-assist.js`: nuimtas `#bio-pdf-open` paslėpimas, kad abu mygtukai (**„📄 Įkelti oficialų PDF (DI)“** ir **„Atidaryti išsaugotą PDF“**) būtų visada matomi; atnaujintas `?v=20261229-bio6`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Biocido kortelės atidarymo, PDF peržiūros ir aiškios redaguojamos kortelės juostos pataisa (šaka work/biocidu-korteles-atidarymas-20261229, bazė main 3821b7c)
- Pakeista:
  - `js/biocide-assist.js`, `vetas3.html`:
    - Paspaudus **„Atidaryti“** arba **„Redaguoti kortelę“** sąraše `#bio-card-list`, kortelės `<details>` dabar visada išskleidžiamas (`details.open = true`).
    - Kortelės redaktoriaus viršuje pridėta ryški juosta `#bio-card-banner` (*„Redaguojama kortelė: [pavadinimas] · NVSC liudijimas: ...“*) ir naujoms/tuščioms kortelėms iškart užpildomas `productName` bei `registration` juodraštyje, kad nebūtų galima supainioti, kuriam biocidui keliamas PDF.
    - **„Atidaryti išsaugotą PDF“** (`#bio-pdf-open`) dabar patikimai atidaro PDF naujame naršyklės skirtuke (prisegant `<a>` prie `document.body` prieš `click()`).
    - Atnaujintas `?v=20261229-bio7`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Tiesioginė PDF peržiūra biocido kortelėje, sustiprintas DI promptas (`per`) ir aiškesnis redaktorius (šaka work/biocidu-pdf-perziura-juodrastyje-20261229, bazė main f4c1547)
- Pakeista:
  - `vetas3.html`, `js/biocide-assist.js`:
    - Įkėlus PDF failą, kortelės viduje iškart parodomas įterptas PDF peržiūros skydelis (`#bio-pdf-preview` su `<iframe>` ir mygtuku „Slėpti peržiūrą“), o mygtukas **„Atidaryti PDF naujame lange“** (`#bio-pdf-open`) dabar veikia tiek nepatvirtintam juodraščio PDF (`draftFile`), tiek jau išsaugotam PDF (`p.pdfKey`).
    - Sustiprintas DI promptas, kad `direct`/`dilution`/`coverage` režimuose visada užpildytų privalomą `per` (pvz., `50–100 ml / 10 l vandens → per: 10`).
    - `drawEditor()` dabar rodo lietuviškus skaičiavimo būdų pavadinimus, slepia konkrečiam režimui nereikalingus laukus (pvz. `Išeiga` ir `Apimties vienetas` rodomi tik `coverage` režime), raudonai paryškina trūkstamus privalomus laukus (pvz. `per`) ir padidina teksto laukus (`Leidžiama paskirtis`, `Tiksli PDF ištrauka`).
    - Atnaujintas `?v=20261229-bio8`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Biocidų pašalinimas iš gydymo žurnalo vaistų pasirinkimo (šaka work/gydymuose-be-biocidu-20261229, bazė main a9dd29e)
- Pakeista:
  - `js/treatments.js`: `availableBatchesForFarm()` dabar išfiltruoja biocidus (`!isBiocideKind(b.kind)`), todėl registruojant gydymą biocidai neberodomi vaistų pasirinkimo sąraše (jie nurašomi tik atskirai Biocidų žurnale).
  - `vetas3.html`, `tests/*.test.cjs`: atnaujintas `js/treatments.js?v=20261229-nobio1`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Biocido kortelės patvirtinimo klaidų rodymas ir pilno NVSC liudijimo Nr. atpažinimas (šaka work/biocidu-patvirtinimo-klaida-20261229, bazė main fc353d2)
- Pakeista:
  - `vetas3.html`, `js/biocide-assist.js`:
    - Prie pat mygtuko **„Patvirtinti ir išsaugoti kortelę“** pridėtas ryškus raudonas klaidos blokas `#bio-profile-err` (`role="alert"`), o jei klaida yra konkrečiame scenarijuje – nurodomas jo numeris/pavadinimas ir jis automatiškai išskleidžiamas.
    - Pridėta `regMatches(a, b)`: atpažįsta atvejus, kai NVSC turi pilną ilgą liudijimo numerį (pvz. `(10-14 17.5Mr)BPR-...(A-04PNO4600-...)`), o PDF – trumpąjį kodą (`PNO4600`), kartu vis tiek griežtai blokuojant skirtingus liudijimus.
    - Atnaujintas `?v=20261229-bio9`.
  - `tests/biocide-assist.test.cjs`: pridėti `regMatches` vienetiniai testai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Kompaktiška biocido kortelė paspaudus ant eilutės „Biocidų likučiuose“ (šaka work/biocidu-likuciu-kompaktiska-lentele-20261229, bazė main b2d8532)
- Pakeista:
  - `vetas3.html`, `css/app.css`, `js/medicine-ledgers.js`, `js/biocide-assist.js`:
    - Kiekviena `#bio-stock-table` („Biocidų likučiai“) eilutė tapo paspaudžiama (`data-batch-id`, `cursor: pointer`).
    - Paspaudus ant bet kurio biocido (pvz., *Farm Extra*), po lentele iškart atsiveria kompaktiška kortelė (`#bio-stock-detail`) su liudijimu, galiojimu, trumpu NVSC aprašymu ir paskirčių / koncentracijų / sąlygų / PDF puslapių lentele bei greitais mygtukais (*Naudoti / skaičiuoti*, *Redaguoti kortelę*, *Atidaryti PDF*, *✕*).
    - Paspaudus ant kito biocido — iškart perjungiama į jo kortelę; paspaudus ant to paties dar kartą — kortelė uždaroma.
    - Atnaujinti `?v=20261229-bio10` ir `tests/clean-start.test.cjs`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Dokumentuoto tankio (g/ml arba kg/l) tūrio↔masės konversija biocidų skaičiuoklėje (šaka work/biocidu-tankio-konversija-20261229, bazė main 7f72f2e)
- Pakeista:
  - `js/biocide-assist.js`, `vetas3.html`:
    - Biocido kortelėje pridėti neprivalomi laukai **`Tankis (g/ml arba kg/l)`** (`densityGPerMl`, patikra `0.3–5.0`) ir **`Tankio šaltinis`** (`densitySource`, pvz. SDL 9 sk.); DI promptas papildytas ištraukti `densityGPerMl` tik jei aiškiai nurodytas PDF (niekada nespėjant).
    - `convert()` ir `calculate()` dabar leidžia perskaičiuoti `ml`/`l` ↔ `g`/`kg` **tik** tada, kai kortelėje įvestas ir patvirtintas dokumentuotas tankis (pvz., *Farm Extra* `500 ml × 1,2 g/ml = 0,6 kg`), o skaičiuoklės rezultatas aiškiai parodo abu dydžius ir pritaikytą tankį. Jei tankis neįvestas – konversija lieka užblokuota su aiškia nuoroda į kortelės tankio lauką.
    - Tankis taip pat rodomas kompaktiškoje biocido kortelėje po „Biocidų likučiais“; atnaujintas `?v=20261229-bio11`.
  - `tests/biocide-assist.test.cjs`: pridėti `ml→kg` ir `g→l` konversijos bei blokuojamo trūkstamo tankio vienetiniai testai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Nurašomo biocido matavimo vienetas prie laukelio „Sunaudotas kiekis“ (šaka work/biocidu-kiekio-vienetas-20261229, bazė main e3faefd)
- Pakeista:
  - `vetas3.html`, `js/biocide-assist.js`: pasirinkus biocido partiją formoje „Biocidinio produkto panaudojimo įrašas“, prie laukelio `#bio-qty` dabar aiškiai rodomas būtent tos partijos sandėlio matavimo vienetas (`Sunaudotas kiekis (kg) *` ir paryškintas `kg` / `l` / `ml` / `vnt.` šalia skaičiaus); atnaujintas `?v=20261229-bio12`.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Narkotinių vaistų atskyrimas nuo „Vaistai“ skirtuko + „Narkotinių vaistų likučiai“ skirtuke „Narkotiniai“ (šaka work/narkotiniu-atskyrimas-nuo-vaistu-20261229, bazė main e7a6dc6)
- Pakeista:
  - `js/medicine-ledgers.js`: `renderM()` išfiltruoja narkotinius (`kind !== "narkotinis"`) iš vaistų likučių (`allBatches`), užpajamavimo žurnalo (`jMovs`) ir žurnalo pagal vaistą (`jdInMovs`), nieko neištrinant iš bendros saugyklos (`STORE_M`).
  - `js/app-core.js`: `renderPills()` neberodo `Narkotiniai` filtro mygtuko vaistų skiltyje, paliekant `GROUPS` ir `matchGroup(..., "narc")` klasifikacijai bei testams.
  - `vetas3.html`, `js/narcotics.js`: skirtuko **„Narkotiniai“** viršuje pridėta kortelė **„Narkotinių vaistų likučiai“** (`#narc-stock-card`, `#narc-stock-table`, `#narc-stock-zero`) su stulpeliais `Sandėlis`, `Laisva`, `Fizinis`, `Rezervuota`, `Narkotinis vaistas`, `Serija`, `Galioja iki`, `Pakuotė`; atnaujinti `?v=20261229-narcsep1`.
  - `tests/clean-start.test.cjs`, `tests/animal-card.test.cjs`: atnaujinti versijos žymekliai ir pridėtos `#narc-stock-card`/`#narc-stock-table` patikros.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.
## 2026-12-29 – Atšaukto (nesuleisto) narkotinio vaisto gydymo atšaukimas, išbraukimas žurnale ir nulinė išlauka (šaka work/narkotinio-atsaukimo-isbraukimas-20261229, bazė main 100ea73)
- Pakeista:
  - `js/narcotics.js`: atšaukus narkotinio vaisto nurašymą kaip nesuleistą (`usage.value === "unused"`, grąžinant į likutį), ant susieto gydymo vaisto įrašoma `narcoticActualUse` ir `narcoticCancelReason`; jei visi to gydymo vaistai atšaukti-nesuleisti, pats gydymas pažymimas `outcome = "Atšaukta"`, `outcome_date = todayStr()`, ir išvalomi pieno/mėsos išlaukos laukai (`null` / `"none"`).
  - `js/treatments.js`, `css/app.css`: pridėti pagalbiniai `isCancelledUnusedMed()` ir `isCancelledTreatment()` (galioja ir anksčiau atšauktiems įrašams be `outcome = "Atšaukta"`). Atšaukti gydymai neberodomi „Aktyviuose gydymuose“ ir „Aktyviose išlaukose“, nebeskaičiuojami grandinės išlaukose (`aggregateChainWithdrawals`), išlaukos stulpelyje rodo `Netaikoma (atšaukta)`, o gydymo žurnale (`#ttable`) ir spausdinamame VMVT PDF (`tprint`) visa eilutė perbraukta per vidurį (`tr.cancelled-row`, `text-decoration: line-through`) su aiškiu vaisto prierašu `[ATŠAUKTAS — nesuleistas, grąžintas į likutį]`, išsaugant VMVT eilės numerį audito atsekamumui.
  - `js/animals.js`: `isTreatmentWithdrawalFinished()` iškart grąžina `true` atšauktiems gydymams ir atšauktiems-nesuleistiems vaistams; `calculateAnimalMedicineSpend()` nebeįtraukia atšauktų-nesuleistų narkotinių vaistų į gyvulio vaistų savikainą.
  - `vetas3.html` (`?v=20261229-cancel1`) ir testai (`tests/animal-card.test.cjs`, `tests/treatment-stage1.test.cjs`, `tests/animal-condition.test.cjs`, `tests/clean-start.test.cjs`, `tests/diagnoses-udder-stage3.test.cjs`, `tests/treatment-stage2.test.cjs`): pridėti atšaukto narkotinio gydymo vienetiniai testai ir atnaujinti versijos žymekliai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Ryškus įspėjimas gydymo formoje, kai vaistui nenurodyta išlauka pasirinktai rūšiai ar būdui (šaka work/islaukos-ispejimas-neaisku-20261229, bazė main 179a86a)
- Pakeista:
  - `js/treatments.js`: `renderTreatmentWithdrawalRules()` vietoje blankaus pilko teksto dabar rodo ryškų raudoną arba geltoną įspėjimą, kai pasirinktam vaistui kortelėje nėra išlaukos pasirinktai gyvūno rūšiai (nurodant, kokioms kitoms rūšims kortelėje yra išlaukos), nėra išlaukų išvis arba nenurodyta pasirinktam naudojimo būdui – aiškiai įspėjant, kad neaišku, ar vaistas skirtas šiam gyvuliui. Patikslintas ir peržiūros įspėjimas.
  - `vetas3.html` (`?v=20261229-warn1`) ir 6 testų versijų patikros.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Gydymų juodraščiai (be VMVT numerio iki patvirtinimo žurnalui), švarus taisymas/trynimas ir chronologinis numeravimas (šaka work/gydymu-juodrasciai-ir-patvirtinimas-20261229, bazė main 0d6441a)
- Pakeista:
  - `js/treatments.js`, `vetas3.html`:
    - Nauji gydymo įrašai dabar išsaugomi kaip **juodraščiai** (`journal_status: "draft"`, `seq_no: null`). Vaistai nurašomi, aktyvios išlaukos, aktyvūs gydymai, gyvulio kortelė ir recidyvai veikia iškart, bet įrašas nepatenka į oficialų sunumeruotą VMVT Gydymų žurnalą (`getFilteredTreatments` / PDF) iki galutinio patvirtinimo.
    - Pridėta kortelė **„Gydymų juodraščiai (be VMVT numerio)“** (`#t-drafts-card`) su mygtukais **„Patvirtinti žurnalui iki datos“** (chronologiškai surikiuoja juodraščius pagal gydymo datą, kiekvienam ūkiui/metams iš eilės suteikia oficialius VMVT eilės numerius ir atnaujina `seq_no` vaistų judėjimuose bei narkotinių įrašuose), **„Patvirtinti pažymėtus“**, **„Taisyti“** (įkelia juodraštį atgal į formą su `#t-draft-edit-banner` ir išsaugojant atomiškai perskaičiuoja vaistų likučius) ir **„Ištrinti“** (visiškai pašalina juodraštį be pėdsako iš visų sąrašų ir ataskaitų, grąžindamas vaistus bei praimtus flakonus į sandėlį).
    - Esami seni įrašai su numeriais lieka nepaliesti (laikomi patvirtintais).
  - `js/narcotics.js`, `js/animals.js`, `js/medicine-ledgers.js`: kol gydymas yra juodraštis, vietoj `Nr. ?` rodoma `Juodraštis` / `Juodr.`, o patvirtinus žurnalui automatiškai atsiranda oficialus `Nr. X`.
  - `js/monthly-archive.js`: bandant užfiksuoti mėnesio PDF archyvą (`animals_treat`, `medicines`, `narcotics`), sistema neleidžia užrakinti mėnesio, kol dar yra nepatvirtintų gydymų juodraščių iki to mėnesio pabaigos.
  - `tests/treatment-stage1.test.cjs` ir versijų žymekliai (`?v=20261229-drafts1`): pridėti vienetiniai testai juodraščio trynimui su flakonų/likučių grąžinimu ir chronologiniam numeravimui iki datos.
- Testai: `node --check js/*.js` OK; mėnesio archyvo juodraščių apsauga OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Administratoriaus nustatymai (slaptažodžio apsauga) ir 3 gydymų darbo režimai (šaka work/admin-nustatymai-3-rezimai-20261229, bazė main b907e54)
- Pakeista:
  - `vetas3.html`, `js/treatments.js`:
    - Skirtuke „Ūkiai ir nustatymai“ pridėta kortelė **„Administratoriaus nustatymai ir gydymų darbo režimas“** (`#admin-settings-card`) su pasirenkama slaptažodžio apsauga (`adminPinHash` saugomas tik kaip druskintas hash `tDb.admin_settings`, niekada atviru tekstu; užrakinama/atrakinama sesijoje) ir **3 darbo režimais**:
      1. `draft` (**Juodraščių režimas**, numatytasis) — nauji gydymai saugomi kaip juodraščiai be VMVT numerio.
      2. `direct` (**Tiesioginis režimas, be juodraščio**) — patvirtinus gydymą iškart suteikiamas VMVT eilės numeris ir įrašas keliauja į oficialų žurnalą; jei juodraščių nelikę, juodraščių kortelė paslepiama.
      3. `choice` (**Lankstus režimas**) — gydymo peržiūroje rodomi abu mygtukai: „Išsaugoti kaip juodraštį“ ir „Išsaugoti iškart į žurnalą (su Nr.)“ (`#t-commit-direct`).
    - Pridėta chronologinės numeracijos apsauga `canDirectFinalizeTreatment()`: neleidžia tiesiogiai suteikti VMVT numerio, jei tame pačiame ūkyje ir metais dar yra senesnių nepatvirtintų juodraščių.
  - `tests/treatment-stage1.test.cjs` ir versijų žymekliai (`?v=20261229-modes1`): pridėti slaptažodžio, 3 režimų ir chronologinės apsaugos vienetiniai testai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Biocidų greitieji šablonai, periodinis grafikas ir automatiniai „Nedalomi vienetai“ (šaka work/biocidu-sablonai-grafikas-ir-nedalomi-20261229, bazė main 4b84f00)
- Pakeista:
  - `js/biocide-assist.js`, `vetas3.html` (`?v=20261229-bio13`):
    - **Automatiniai „Nedalomi vienetai“:** pridėtas `normalizeScenarioDefaults()`, kuris DI nuskaitytiems `vnt.` / `tab.` biocidų scenarijams automatiškai pažymi `whole: true` (varnelė lieka redaguojama ranka); pakeitus vienetą redaktoriuje į `vnt.`, varnelė iškart parodoma.
    - **Greitieji biocidų šablonai ir periodinis grafikas** (`#bio-routines-card` skirtuke „Biocidų žurnalas“):
      - 1 paspaudimo mygtukai virš panaudojimo formos (`#bio-tpl-chips`), iš karto užpildantys sandėlį, partiją, paskirtį, apimtį, kiekį ir asmenį (saugoma `mDb.biocideTemplates`).
      - Suskleidžiamas šablonų valdymas ir laikotarpio sugeneravimas pagal grafiką (`Kasdien`, `Kas antrą dieną (nelyginėmis / lyginėmis)`, `Pasirinktomis savaitės dienomis`, `1×` arba `2×` per dieną) su peržiūros lentele, varnelėmis dienoms atžymėti, likučio tikrinimu ir vieno mygtuko patvirtinimu (`generateScheduledBiocideEntries`, `commitScheduledBiocideEntries`).
  - `tests/biocide-assist.test.cjs`: pridėti `normalizeScenarioDefaults`, kaitaliojamo grafiko (`every2_odd` + `every2_even`) generavimo, nurašymo ir nepakankamo likučio blokavimo vienetiniai testai.
- Testai: `node --check js/*.js` OK; **51/51** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Atjungiamas balso įvedimo modulis (offline + Gemini/Claude), 🎤 balso žyma ir filtras juodraščiuose (šaka work/balso-ivedimo-modulis-20261229, bazė main 821311a)
- Pakeista:
  - `js/voice-input.js` (naujas atskiras modulis):
    - Nustatymuose (`#voice-settings-card`) įjungiamas/išjungiamas jungikliu (`vet_voice_enabled_v1`, numatytasis `false`) — kol išjungtas, jokių mygtukų ekrane nėra ir mikrofonas nejungiamas; sustabdžius įrašą garso resursai iškart atlaisvinami.
    - Pasirenkamas variklis (`vet_voice_engine_v1`): `auto` (Gemini/Claude su ryšiu, vietinis be ryšio), `gemini` (garso įrašymas su naršyklės triukšmo slopinimu + tekstas), `claude` (tekstas + diktavimas) arba `offline` (100 % vietinis lietuviškas skaidytojas be interneto ir be DI raktų).
    - `parseTreatmentVoiceOffline()` be interneto atpažįsta gyvulio numerį iš aktyvaus ūkio sąrašo, diagnozę, tešmens ketvirčius (`KP`/`DP`/`KU`/`DU`/`visi 4`), temperatūrą, vaistą iš sandėlio partijų, dozę, kursą ir naudojimo būdą.
  - `js/treatments.js`, `vetas3.html` (`?v=20261229-voice1`):
    - Pridėta `#t-voice-panel` juosta gydymo formos viršuje ir atskirta sąsaja `window.vetTreatmentVoiceApply(parsed, transcript)` — balsas tik užpildo formą ir iškart tikrina sandėlio likučius, niekada pats nenurašo vaistų.
    - Balso įvedimu sukurti juodraščiai bendrame juodraščių sąraše pažymimi žyma **🎤 Balsu** (`input_source: "voice"`, su originaliu tekstu užvedus), pridėtas filtras **`Visi juodraščiai` / `🎤 Tik suvesti balsu`** (`#t-drafts-voice-filter`), o pataisius ir išsaugojus juodraštį žyma automatiškai nuimama (lieka įprastas juodraštis).
  - `tests/voice-input.test.cjs` (naujas testas) ir versijų patikros: patikrintas vietinis lietuviškas skaidymas, DI užklausos formavimas ir HTML jungtys.
- Testai: `node --check js/*.js` OK; **52/52** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Balso modulio pataisa: švarus Gemini garso MIME tipas ir aiškus pranešimas užimtam mikrofonui (šaka work/balso-gemini-mime-pataisa-20261229, bazė main 6bcea21)
- Pakeista:
  - `js/voice-input.js`, `vetas3.html` (`?v=20261229-voice2`), `tests/voice-input.test.cjs`:
    - Nuimtas `;codecs=opus` prierašas nuo `inline_data.mime_type` prieš siunčiant garsą į Gemini API (Gemini priima tik švarų `audio/webm` / `audio/mp4`).
    - Pridėtas aiškus pranešimas, jei garso įrašas tuščias arba `SpeechRecognition.start()` nepavyksta (pvz., kai mikrofoną tuo metu laiko kita programa / gyvas balso pokalbis).
- Testai: realios Chromium naršyklės bandymas (`#t-voice-panel` + offline skaidymas) 0 klaidų; `node --check js/*.js` OK; **52/52** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Nepertraukiamas balso diktavimas (be atsijungimo pauzėse) (šaka work/balso-nepertraukiamas-diktavimas-20261229, bazė main a453af4)
- Pakeista:
  - `js/voice-input.js`, `vetas3.html` (`?v=20261229-voice3`), `tests/voice-input.test.cjs`:
    - `startBrowserDictation()` įjungtas `continuous = true` ir `interimResults = true` (žodžiai rodomi gyvai), ignoruojama laikina `no-speech` pauzė ir automatiškai atnaujinamas klausymasis po naršyklės pauzės (`keepDictating = true`), kol vartotojas pats nepaspaudžia **„⏹ Sustabdyti ir užpildyti“**.
- Testai: `node --check js/*.js` OK; **52/52** vietiniai `.cjs` testai PASS. Sujungta į `main`.

## 2026-12-29 – Balso vedlys po visus 26 gydymo laukus (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-balso-laukus`, bazė `main` `8de8f7f`)
- Pakeista:
  - `js/voice-treatment.js` (naujas), `js/treatments.js` (`window.vetTreatmentFormApi` ir `data-med-*` žymos, `?v=20261229-guide1`), `vetas3.html` (`#t-vguide-bar` esamo `#t-voice-panel` viduje), `css/app.css` (`?v=20261229-guide1`), `tests/voice-treatment.test.cjs` (naujas) ir 6 esamų testų `treatments.js` versijos žymos.
  - Įgyvendinta: žingsninis balso vedlys visiems **26 gydymo laukams** (įsk. `#t-condition`, `#t-state`, `#t-temp`, `#t-udder-wrap` ketvirčius, `courseMode` paros/kartai, `<select id="t-outcome">`) arba **12 pagrindinių laukų** greituoju režimu; veikia be išorinio DI (naršyklės `lt-LT` balsas + įgarsinimas + komandų laukelis); globalios komandos (`toliau`, `atgal`, `pakartok`, `perskaityk viską`, `išvalyk`, `pridėti vaistą`, `pridėti gyvulį`, `stop`, tiesioginis peršokimas su/be reikšmės); lietuviški skaičiai/datos/laikai ir fonetinė vaistų paieška tik iš realių sandėlio partijų; suderintas mikrofonas su `#t-voice-rec-btn` ir nustatymų jungikliu `#voice-enable-chk`; nustato `input_source: "voice"` (juodraščių `🎤 Balsu` žymai ir filtrui); pataisius lauką uždaro pasenusią peržiūrą, o patvirtina tik atidarius `peržiūra` ir pasakius `patvirtinu ir nurašau` (narkotikų atskira eilė išlaikyta).
- Testai: `node --check js/*.js` OK; `tests/voice-input.test.cjs` PASS; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas POCO X6 Pro telefone su mikrofonu (offline ir online).

## 2026-12-29 – Balso vedlio tempo, trumpų frazių ir stabilaus mikrofono pataisa (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-balso-tempo-pataisa`, bazė `main` `a3ec4ce`)
- Pakeista: `js/voice-treatment.js`, `vetas3.html` (`#t-vguide-auto`, `?v=20261229-guide2`), `tests/voice-treatment.test.cjs`.
- Įgyvendinta pagal gyvo bandymo telefone pastabas:
  - Automatinis peršokimas pagal nutylėjimą išjungtas (`autoAdvance = false`, yra pasirenkama varnelė „Auto-toliau“): vedlys lieka laukelyje ir pauzėse papildo tekstą iki komandos `toliau` / `atgal` (palaikoma ir vienu įkvėpimu, pvz., `mastitas toliau`).
  - Visi 26 laukų raginimai sutrumpinti iki 1–3 žodžių be pavyzdžių (`Ūkis.`, `Diagnozė.`, `Temperatūra: 39,8 °C.`).
  - Perjungta į nepertraukiamą klausymą (`continuous = true`) su `no-speech` toleravimu, Android dubliavimo apsauga, lėtesniu atstatymu ir TTS saugiklio laikmačiu (`speakWatchdog`), kad mikrofonas nebebūtų nuolat atjunginėjamas.
- Testai: `node --check js/*.js` OK; `tests/voice-input.test.cjs` PASS; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: pakartotinis gyvas bandymas POCO X6 Pro telefone ir Vyto patikslinti pavieniai laukelių tekstai, jei norės juos dar pakoreguoti.

## 2026-12-29 – Gydymų juodraščių patvirtinimo saugiklis („tikrai taip“) (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`, bazė `main` `16a1129`)
- Pakeista: `js/treatments.js` (`isDraftConfirmPhraseValid`, `closeDraftFinalizeConfirm`, `executePendingDraftFinalize`, atnaujinta `finalizeTreatmentDraftsUI`), `vetas3.html` (`#t-drafts-confirm-box`, `?v=20261229-draftconfirm1`), `tests/treatment-stage1.test.cjs` ir 5 testų `treatments.js` versijos žymos.
- Įgyvendinta: paspaudus „Patvirtinti žurnalui iki datos“ arba „Patvirtinti pažymėtus“, atsidaro patvirtinimo juosta `#t-drafts-confirm-box`, reikalaujanti tiksliai įrašyti frazę **`tikrai taip`** prieš suteikiant VMVT numerius ir užrakinant įrašus žurnale; redaguojant/trinant juodraštį ar keičiant filtrą juosta uždaroma.
- Testai: `node --check js/*.js` OK; `tests/treatment-stage1.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas naršyklėje.

## 2026-12-29 – Balso vedlio tešmens ketvirčių rinkimas skaičiais 1–4 (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`)
- Pakeista: `js/voice-treatment.js` (`parseUdderQuarters`, `udder_quarters` žingsnio daugiapauzis sujungimas), `vetas3.html` (`?v=20261229-guide4`, špargalkė `[1=KP, 2=DP, 3=KU, 4=DU]`), `tests/voice-treatment.test.cjs`.
- Įgyvendinta: tešmens ketvirčių žingsnyje pridėtas rinkimas skaičiais pagal esamą tvarką nuo priekinio kairio: **`1` = `KP`**, **`2` = `DP`**, **`3` = `KU`**, **`4` = `DU`** (skaitmenys `1 3`, `13`, `1234`, žodžiai `vienas, du`, `pirmas ir ketvirtas`, sujungimas per pauzes tame pačiame žingsnyje, `išvalyk`, `3 toliau`); pašalinta lietuviška `du` (2 = `DP`) ir `DU` (4) kolizija.
- Testai: `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas telefone.

## 2026-12-29 – Balso vedlio 5 skaitmenys nuo galo, „visas numeris“ ir keli gyvūnai (sujungta į `main`, atsarginė šaka `backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu`)
- Pakeista: `js/voice-treatment.js` (`formatAnimalNumberShort`, `formatAnimalNumberForSpeech`, `splitMultiAnimalQueries`, komanda `visas numeris`, papildytas `add_animal` ir daugiagyvulio įvedimas), `vetas3.html` (`?v=20261229-guide4`), `tests/voice-treatment.test.cjs`.
- Įgyvendinta: vedlys garsiai ir atsakymuose pagal nutylėjimą naudoja tik 5 paskutinius gyvulio numerio skaitmenis (garsiai skaitant po vieną skaitmenį, kad išliktų priekiniai nuliai; formoje `#t-animal-num` visada lieka pilnas `LT...`), komanda **`visas numeris`** perskaito pilną (-us) numerį (-ius), o kelis gyvūnus į bendrą gydymą galima įvesti viena fraze (`4567 ir 8910`), per `pridėti gyvulį [Nr.]` / `pridėk [Nr.]` arba atskiru žingsniu pasakius `pridėti gyvulį`.
- Testai: `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas telefone.

## 2026-12-29 – Žodžiais diktuotų skaičių vertimas į skaitmenis (vedlys + diktafonas) ir apsauga nuo gyvulių ištrynimo (sujungta į `main`, atsarginė šaka `backup-main-2026-12-30-pries-skaiciu-ir-dar-apsaugos`, bazė `main` `493b58b`)
- Pakeista: `js/voice-treatment.js` (`parseNumberTokenSeq`, `normalizeSpokenNumbersInText`, atnaujinti `parseLithuanianNumber`/`extractSpokenDigits`/`parseLithuanianTime`, saugus `applyAnimalInput` + `remove_last_animal`), `js/voice-input.js` (`normalizeSpokenNumbersLt`, `extractUdderQuarters` DU apsauga, gyvas diktavimo normalizavimas), `vetas3.html` (`?v=20261229-voice4`, `?v=20261229-guide5`), `tests/voice-treatment.test.cjs`, `tests/voice-input.test.cjs`.
- Įgyvendinta: tiek vedlyje, tiek diktafone žodžiais užrašyti skaičiai („penki penki“ → `55`, „penkiasdešimt penki šeši septyni“ → `5567`, „39 kablelis aštuoni“ → `39,8`, „penkiolika ml“ → `15 ml`) automatiškai paverčiami skaitmenimis; vienas žodis `dar` nebeištrina sąrašo, jau pridėti ūkio gyvuliai niekada neištrinami naujo numerio ar triukšmo be skaitmenų, pridėtos komandos **`nuimk paskutinį`** ir **`pakeisk [Nr.]`**.
- Testai: `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; `tests/voice-input.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas telefone.

## 2026-12-30 – Balso vedlio grupinio gydymo (kelių gyvūnų) atpažinimo pataisa (sujungta į `main`, atsarginė šaka `backup-main-2026-12-30-pries-grupinio-balso-pataisos`, bazė `main` `313b8fc`)
- Pakeista: `js/voice-treatment.js` (`CONDITION_RULES`, `OUTCOME_RULES`, `CATEGORY_RULES` daugiskaitos ir Android tarimo variantai, `isGroupMode`, `resolveConditionValue`, `temp` praleidimas grupėje), `js/treatments.js` (`vetTreatmentFormApi.getUdderQuarters` / `setUdderQuarters` keliems gyvūnams), `vetas3.html` (`?v=20261230-group1`, `?v=20261230-guide6`), `tests/voice-treatment.test.cjs` ir 6 testų `treatments.js` versijos žymos.
- Įgyvendinta: pasirinkus 2+ gyvūnus vedlys atpažįsta „kliniškai sveiki“ / „klinikiškai sveiki“ (ir kitas daugiskaitos būkles/baigtis) bei teisingai parenka aktyvią `#t-condition` parinktį `Kliniškai sveiki`, automatiškai praleidžia grupėje paslėptą temperatūros lauką ir priskiria pasakytus tešmens ketvirčius visiems pasirinktiems gyvūnams.
- Testai: `node --check js/*.js` OK; `tests/voice-treatment.test.cjs` PASS; **54/54** ne-naršyklės Node `.cjs` testai PASS (likę 4 – Playwright naršyklės testai).
- Liko: gyvas bandymas telefone.










---

## 2026-12-30 — Teisinės bazės papildymas: „Kaskada“ ir ilgesnis gydymo kursas (Regl. (ES) 2019/6 + LT / VMVT)

- **Šaka:** `work/teisine-baze-kaskada-20261230` (atsarginė šaka `backup/main-before-teisine-baze-kaskada-20261230-v2`)
- **Kas padaryta:**
  - Sukurtas ir išsaugotas oficialių šaltinių bei taisyklių aprašas `teisine_baze/Kaskada_ir_ne_pagal_lapeli_Reglamentas_2019_6_ir_LT.md` (Reglamentas (ES) 2019/6 106, 107, 113, 115 str., LR veterinarinių vaistų įstatymas Nr. XIV-1088 18 str., VMVT B1-457, VMVT klausimynas KT-2-6-D3 8 p., VMVT 2026-06-02 paaiškinimas ir tiesioginės oficialios nuorodos).
  - Papildytas `Funkciju_ir_teises_aktu_aprasymas.md` nuoroda į naują failą.
- **Kodo nekeista**; naudotojui pateiktas siūlymas, kaip „Kaskados“ režimas turėtų atrodyti programėlės gydymų formoje ir žurnale.


---

## 2026-12-30 — Teisinės bazės papildymas: Ekologinių ūkių išlaukos (Regl. (ES) 2018/848 ir 2026/2818)

- **Šaka:** `work/teisine-baze-eko-20261230` (atsarginė šaka `backup/main-before-teisine-baze-eko-20261230`)
- **Kas padaryta:**
  - Papildytas `teisine_baze/Kaskada_ir_ne_pagal_lapeli_Reglamentas_2019_6_ir_LT.md` skyriumi apie ekologinius ūkius (Regl. (ES) 2018/848 II priedo II d. 1.5.2.5 p., 2026-12-29 paskelbtas Regl. (ES) 2026/2818, panaikinantis 48 val. minimumą prie 0 d. išlaukos, ir EK pranešimas OJ C 126/2022) su oficialiomis EUR-Lex nuorodomis.
  - Užfiksuotas naudotojo ateities reikalavimas: prie išlaukų programėlėje (kaskados ir eko režimuose) pridėti tiesioginę nuorodą į atitinkamą teisinį dokumentą.


---

## 2026-12-30 — Min/max dozavimas, kurso likučio patikra ir „Kaskados“ (Regl. (ES) 2019/6) išlaukų skaičiuoklė

- **Šaka:** `work/kaskada-ir-min-max-dozavimas-20261230` (atsarginė šaka `backup/main-before-kaskada-ir-min-max-dozavimas-20261230`)
- **Kas padaryta:**
  1. **Vaisto kortelė ir PDF nuskaitymas (`js/catalog-withdrawal-assist.js`, `js/dosage-calculator.js`):**
     - Pridėti struktūrizuoti `dose_min_per_kg`, `dose_max_per_kg`, `course_min_days`, `course_max_days` laukai DI PDF skaitytuve ir analizatoriuje.
     - Pridėtos `parseCourseRange`, `parseDoseRange` ir `evaluateCourseStockFit` funkcijos (veikia ir su jau anksčiau nuskaitytomis kortelėmis iš teksto).
  2. **Protingas siūlymas ir likučio / ribų patikra (`js/treatments.js`):**
     - Pasirinkus vaistą pagal nutylėjimą siūloma **vidutinė dozė** ir **standartinis (`min`) kursas** su greitais mygtukais `Min / Vid. / Maks.` ir `Min / Maks.` kursui.
     - Jei sandėlyje nepakanka ilgesniam kursui, bet užtenka lapelio `min–max` ribose – rodomas pasiūlymas su mygtuku pritaikyti prie likučio (nieko tyliai nemažina); jei neužtenka net `min` – rodomas raudonas įspėjimas.
     - Viršijus lapelio maks. kursą ar dozę, rodomas perspėjimas su 1 paspaudimo mygtuku `Įjungti Kaskadą (×1,5)`.
  3. **„Kaskados“ (Regl. (ES) 2019/6 113, 115 str.) išlaukų skaičiuoklė (`js/treatments.js`, `vetas3.html`):**
     - Prie kiekvieno vaisto išlaukų pridėta kompaktiška varnelė `Kaskada / ne pagal lapelį (ES 2019/6)` ir tiesioginė nuoroda `📄 Regl. (ES) 2019/6` į EUR-Lex.
     - Pažymėjus atrakinamos **tik šio gydymo** išlaukos (`withdrawalRulesToSave` tuščias – pačios kortelės nekeičia), `DRAUDŽIAMA` eilutės niekada neatrakinamos, skaičiuojama `× 1,5` su apvalinimu į viršų (ir `0 d. → 1 d.`, valandos↔paros konversija, bei `Min. 7 d. pienui / 28 d. mėsai`), įspėjama įvedus trumpesnę nei 115 str. minimumas, išsaugoma taisant juodraštį ir automatiškai įrašoma į **Gydymo žurnalo 12 skiltį** (`formatMedicationWithhold`).
- **Testai:** `node --check js/*.js` OK; naujas `tests/cascade-and-minmax-dosing.test.cjs` PASS; visa vietinė testų rinktinė **54/54 PASS**.


---

## 2026-12-30 — „Dienos darbai“ (Daily Tasks) mobile-first modulis

- **Šaka:** `work/dienos-darbai-modulis-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-modulis-20261230`)
- **Kas padaryta (esamų skilčių logika nepakeista):**
  - Sukurtas atskiras, 100 % offline veikiantis modulis `js/daily-tasks.js` (būsena saugoma `tDb.dailyTasks` `STORE_T` saugykloje) ir pridėti izoliuoti `.dt-*` stiliai `css/app.css`.
  - Pridėtas naujas viršutinis skirtukas **`Dienos darbai`** (`vetas3.html`, `js/app-core.js` `switchTab`):
    1. **Minimalistinė 2 eilučių viršutinė dalis:** data su pilnu mėnesio kalendoriumi (spalvoti taškeliai veterinaro ir melžėjos darbams, mygtukas „Grįžti į šiandien“), `+ Naujas gydymas`, skirtukai `Mano darbai (X)` / `Perduota melžėjai (X)` / `Atlikta (X)`, greita paieška pagal ausies Nr. ir gyvas **Vaistų krepšelis** su skaitliuku.
    2. **Vėluojantys vakarykščiai darbai:** „Atlikta vakar (pamiršau pažymėti)“ (be poslinkio) ir „Atlikti šiandien (+1 d.)“ (pastumia likusias dienas ir `plannedLastDoseAt` +1 d.).
    3. **Kompaktiška gyvulio eilutė ir „iššokimo į viršų“ kortelė:** 1 paspaudimo atlikimo rutuliukas (antrą kartą sandėlio nenurašo), `PASKUTINIS` (ir kontrolinės apžiūros po 2 d. pasiūlymas), `RECIDYVAS` (30 d.), `KASKADA (×1.5)`, išlauka dienomis, 4 ketvirčių SVG (`KP / DP / KU / DU`), 2×/d. (`Rytas` / `Vakaras`) ir grupinių gydymų palaikymas.
    4. **VMVT saugikliai:** juodraščiams `+1 d. / -1 d.` koreguoja patį juodraštį, sandėlį ir automatiškai įjungia/nuima ES 2019/6 Kaskadą (`×1,5`); jau patvirtintiems žurnalo įrašams `+1 d.` sukuria atskirą tęsinio juodraštį, neliesdamas VMVT įrašo; narkotiniai vaistai neperduodami melžėjai ir neleidžia greito kiekio keitimo.
- **Testai:** `node --check js/*.js` OK; naujas `tests/daily-tasks.test.cjs` PASS; visa vietinė testų rinktinė **55/55 PASS**.


---

## 2026-12-30 — „Dienos darbai“ dizaino priderinimas pagal pateiktą maketą (`programeles_vet_dizainas.txt`)

- **Šaka:** `work/dienos-darbai-dizainas-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-dizainas-20261230`)
- **Kas padaryta (jokių kitų programėlės skilčių neliesta):**
  - Pritaikytas tikslus vizualinis dizainas iš pateikto maketo izoliuotuose `.dt-shell` / `.dt-*` stiliuose `css/app.css` ir `js/daily-tasks.js`: pilna lietuviška data su savaitės diena, mėlynas `+ Naujas`, segmentuota mėlyna kapsulė (`Mano darbai | Melžėjos | Atlikti`), `⚑ PASKUTINIS` žalia kortelė, raudona vakarykščių darbų juosta, `← Grąžinti į vietą`, `Perduoti melžėjai` / `Grąžinti vet.` su B1-457 43.9 p. saugikliu (neleidžia narkotinių ir `tik_vet`), `Melžimo pamaina`, apvalus `− / +` kurso žingsniuoklis, `⏹ Nutraukti vaistą` ir `⇄ Nutraukti ir keisti vaistą`.
  - Paliktas mūsų žalias **Vaistų krepšelis** (`.dt-basket-box`) pagal naudotojo pageidavimą.
- **Testai:** `node --check js/*.js` OK; visa vietinė testų rinktinė **55/55 PASS**.

---

## 2026-12-30 — Pataisa: „Dienos darbai“ tuščias langas dėl `aDb.animals` objekto formato

- **Šaka:** `work/dienos-darbai-animals-obj-fix-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-animals-obj-fix-20261230`)
- **Priežastis:** tikroje `js/app-core.js` bazėje `aDb.animals` yra objektas (`{ [id]: gyvulys }`), o ne masyvas (`[]`), todėl `js/daily-tasks.js` `buildAllDailyTasks()` mesdavo `TypeError: aDb.animals is not iterable` ir palikdavo `#dt-root` tuščią.
- **Pakeista:** `js/daily-tasks.js` dabar palaiko tiek objekto (`Object.entries`), tiek masyvo formatą `aDb.animals` bei saugiai tikrina `Array.isArray(tDb.treatments)`; `vetas3.html` atnaujinta `?v=20261230-daily3`; `tests/daily-tasks.test.cjs` papildytas regresijos testu su `aDb.animals` objektu.
- **Testai:** `node --check js/*.js` OK; visa vietinė testų rinktinė **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“ pilnas sutvarkymas ir mygtukų suderinimas su VMVT taisyklėmis

- **Šaka:** `work/dienos-darbai-pilnas-sutvarkymas-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-pilnas-sutvarkymas-20261230`)
- **Ištaisytos techninės klaidos:**
  - `js/app-core.js` `loadT()` dabar išsaugo `t.dailyTasks` lauką; `js/daily-tasks.js` saugo per tikrąją `persist` / `persistMany` (`STORE_T` / `STORE_M`), palaiko `mDb.batches` objekto formatą, skaito realų `t.animal_num`, kviečia tikrą `startTreatmentContinuation(id)`, o paieškos laukelis rašant nebeparmeta fokusavimo.
- **Suderintos UX ir VMVT taisyklės:**
  - **Kalendorius:** žymėti atliktus leidžiama tik šiandienai ir ankstesnėms dienoms (ateities dienos – tik peržiūra); nuimant ankstesnės dienos atlikimo žymą reikalaujama patvirtinimo.
  - **Vėluojantys iš vakar (`+1 d.`):** VMVT žurnalo įrašas nekeičiamas — pasislenka tik grafikas ir galutinė išlauka (`plannedLastDoseAt`, `milk_withdrawal_until`, `meat_withdrawal_until`).
  - **`⚑ PASKUTINIS` ir kvadratukas prieš `Mano darbai`:** paspaudus `Nereikia (Pasveiko)` arba uždėjus mažą kvadratuką prieš `Mano darbai` (pagal nutylėjimą neuždėtas), iškart užfiksuojama baigtis `Pasveiko`.
  - **Paieška:** pridėta viršutinė užuomina ir greitieji esamų diagnozių pasiūlymai.
  - **Kursas (`− / +`) patvirtintam VMVT įrašui:** `−` užrakintas; `+` sukuria naują +1 d. tęsinio juodraštį, o Kaskada (`×1,5`) įsijungia tik kai visos grandinės dienos viršija lapelio max.
  - **Mastitas:** 4 ketvirčių SVG (`KP/DP/KU/DU`) rodomi visada, kai diagnozėje yra mastitas (net leidžiant į raumenis/veną).
  - **`⏹ Nutraukti vaistą` / `⇄ Nutraukti ir keisti vaistą`:** veikia tik juodraštiniams gydymams; keičiant atidaro „Gydymas“ formą su visais užpildytais seno gydymo laukais, tik tuščiu vaistu.
- **Testai:** `node --check js/*.js` OK; papildytas `tests/daily-tasks.test.cjs`; visa vietinė testų rinktinė **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: mastito rodymas be skliaustų (tik apvalus ketvirčių ženkliukas)

- **Šaka:** `work/dienos-darbai-mastitas-be-skliaustu-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-mastitas-be-skliaustu-20261230`)
- **Pakeista:** `js/daily-tasks.js` pridėta `cleanMastitisDiag` (pašalina skliaustus prie visų mastito diagnozių Dienos darbuose, paliekant VMVT žurnalo `t.diag` nepakeistą; iš senų įrašų ketvirčiai vis tiek perskaitomi apvaliam SVG), išskleistoje kortelėje paliktas švarus „Tešmens ketvirčiai“ be skliaustų ir dubliuojančio sąrašo; `vetas3.html` `?v=20261230-daily5`; `tests/daily-tasks.test.cjs` papildytas patikra.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: mobilusis ekranas be papildomų rėmelių ir išskleista kortelė per visą ekraną nuo viršaus

- **Šaka:** `work/dienos-darbai-mobilus-ekranas-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-mobilus-ekranas-20261230`)
- **Pakeista:** `css/app.css` `@media (max-width: 700px)` nuimti išoriniai rėmeliai (`.dt-shell`, `.dt-tasks-wrap`), o išskleista kortelė (`.dt-card.is-expanded`) atidaroma per visą telefono ekraną nuo pat viršaus (`position: fixed; inset: 0; height: 100dvh`) su kompaktišku 2 stulpelių išdėstymu, kad visa kortelė sutilptų viename telefono ekrane; `vetas3.html` `?v=20261230-daily6`.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: mygtukas `−` atšaukia pridėtas nepatvirtintas tęsinio dienas (grąžina į sandėlį)

- **Šaka:** `work/dienos-darbai-minus-tesinio-juodrastis-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-minus-tesinio-juodrastis-20261230`)
- **Pakeista:** `js/daily-tasks.js` pridėta `findLatestContinuationDraft` — spaudžiant `−` prie patvirtinto VMVT gydymo, jei yra nepatvirtintų per `+` pridėtų tęsinio juodraščių, pašalina naujausią tęsinio juodraštį ir grąžina vaisto kiekį į sandėlį (o pasiekus pradinį patvirtintą įrašą, `−` vėl užsirakina); `vetas3.html` `?v=20261230-daily7`; `tests/daily-tasks.test.cjs` papildytas 3× `+` → 3× `−` sandėlio grąžinimo ir užrakto testu.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: likučio trūkumo įspėjimas kortelėje ir pašalintas „Grąžinti į vietą“ mygtukas

- **Šaka:** `work/dienos-darbai-korteles-pranesimas-likutis-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-korteles-pranesimas-likutis-20261230`)
- **Pakeista:** `js/daily-tasks.js` išskleistoje kortelėje rodoma pranešimų juosta ir aiškus raudonas įspėjimas po `− / +` kai sandėlyje nepakanka likučio pratęsimui (užrakinant `+`), taip pat pašalintas mygtukas „← Grąžinti į vietą“ (kortelę galima užverti paspaudus jos viršutinę eilutę); `vetas3.html` `?v=20261230-daily8`; `tests/daily-tasks.test.cjs` papildytas `stockShortage` patikra.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: tešmens ketvirčių keitimas perskaičiuoja intramaminio vaisto dozę, kiekį ir sandėlį

- **Šaka:** `work/dienos-darbai-ketvirciai-doze-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-ketvirciai-doze-20261230`)
- **Pakeista:** `js/daily-tasks.js` `toggleUdderQuarter` juodraštiniuose gydymuose perskaičiuoja intramaminių vaistų (`isIntramammaryMed`) dozę, kiekį, sandėlio likutį ir judėjimą pagal ketvirčių skaičių (sisteminiams vaistams `i/m`, `i/v`, `s/c` dozė nesikeičia) bei sinchronizuoja `tr.diag` Gydymų žurnalui; jei sandėlyje nepakanka likučio — pakeitimą blokuoja su įspėjimu; patvirtintiems VMVT įrašams ketvirčių keitimas užrakintas; `vetas3.html` `?v=20261230-daily9`; `tests/daily-tasks.test.cjs` papildytas intramaminio vs. sisteminio vaisto testu.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2026-12-30 — „Dienos darbai“: apsaugos mygtukas „🔒 Keisti“ išskleistoje kortelėje

- **Šaka:** `work/dienos-darbai-keisti-uzraktas-20261230` (atsarginė šaka `backup/main-before-dienos-darbai-keisti-uzraktas-20261230`)
- **Pakeista:** `js/daily-tasks.js` ir `css/app.css` — atidarius gyvulio kortelę visi redagavimo valdikliai (`− / +`, pamaina, gardas, ketvirčiai, baigtys `Pasveiko / Išbrokuota / Nugaišo`, nutraukimas/keitimas) pagal nutylėjimą užrakinti ir atsirakina tik paspaudus viršuje **`🔒 Keisti`** (užvėrus kortelę vėl automatiškai užsirakina); `vetas3.html` `?v=20261230-daily10`.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2027-01-02 — Balso vedlys: „keisti vaistą“, „paskutinis gydymas“ ir 1 lapo A4 spausdinamas PDF žinynas

- **Šaka:** `work/balso-vedlys-keisti-vaista-ir-istorija-20270101` (atsarginė šaka `backup/main-before-balso-vedlys-keisti-vaista-ir-istorija-20270101`)
- **Pakeista:**
  - `js/voice-treatment.js`: griežtai atskirta **`pridėti vaistą`** (nauja eilutė) nuo **`keisti vaistą` / `pakeisti vaistą` / `kitas vaistas`** (pakeičia dabartinę eilutę); pridėta **`paskutinis gydymas` / `istorija`** komanda, garsiai perskaitanti paskutinį pasirinkto gyvulio gydymą.
  - Pridėtas spausdinamas 1 lapo A4 komandų ir sinonimų žinynas: `balso_komandu_zinynas.html` ir `balso_komandu_zinynas.pdf`.
  - `vetas3.html` `?v=20270102-guide7`; `tests/voice-treatment.test.cjs` papildytas testais abiem naujoms komandoms.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2027-01-02 — Balso vedlys: mikrofono „Pauzės“ režimas (pokalbiui su kolega) ir pažadinimas balsu

- **Šaka:** `work/balso-vedlys-pauzes-rezimas-20270102` (atsarginė šaka `backup/main-before-balso-vedlys-pauzes-rezimas-20270102`)
- **Pakeista:**
  - `js/voice-treatment.js`: pridėta `paused` būsena — komandos **`pauzė` / `palauk` / `luktelk` / `neklausyk` / `neįrašinėk`** (arba mygtukas `⏸ Pauzė`) sustabdo rašymą neišjungiant mikrofono ir visiškai ignoruoja pokalbį su kolega; pažadinama 2 žodžių frazėmis **`diktuojam toliau` / `tęsiam įrašą` / `vedly klausyk` / `pratęsiam įrašą`** (arba mygtuku `▶ Tęsti diktavimą`); `stop` toliau visiškai išjungia mikrofoną.
  - `vetas3.html` (`#t-vguide-pause`, `?v=20270102-guide8`), `css/app.css` (`.voice-guide-box.paused` geltonas rėmelis), `balso_komandu_zinynas.html` / `.pdf` atnaujinta 1 lapo A4 atmintinė, `tests/voice-treatment.test.cjs` papildytas pauzės/pažadinimo testais.
- **Testai:** `node --check js/*.js` OK; **55/55 PASS**.

---

## 2027-01-02 — Atnaujinta „Gyvulio kortelė“: reprodukcijos sekimas, 4 ketvirčių mastitų suvestinė ir atkryčių aptikimas

- **Šaka:** `feat/animal-card-reproduction-20270102` (atsarginė šaka `backup/main-before-animal-card-reproduction-20270102`)
- **Pakeista:**
  - Sukurtas atskiras modulis `js/animal-repro.js` (`window.vetAnimalRepro`):
    - Reprodukcijos sekimas ant gyvulio įrašo `animal.repro` (`STORE_A` — automatiškai sinchronizuojamas Supabase ir JSON atsarginėje kopijoje): įvykiai `calving` (apsiveršiavimas), `insemination` (sėklinimas), `preg_check` (veršingumo patikra +/- / kartoti, su pasirenkamu dienų skaičiumi jei nėra sėklinimo įrašo), `dry_off` (užtrūkinimas), `heat` (ruja), `gyn` (ginekologinė apžiūra), `abort` (abortas) bei vėliavėlė `doNotBreed` („Nesėklinti“).
    - Automatinė būsena (`Šviežiapienė` / `Atvira` / `Sėklinta` / `Veršinga` / `Užtrūkinta` / `Nesėklinti`), laktacija, DIM, sėklinimų skaičius ir automatinės datos pagal standartą **280 d. veršingumas / −60 d. užtrūkinimas / +32 d. veršingumo patikra**, plius įspėjimai dėl vėluojančių patikrų, užtrūkinimo ar ilgo atviro laikotarpio.
    - Automatinė sveikatos ir 4 ketvirčių tešmens suvestinė (`computeAnimalHealthSummary` + apvali 4 sektorių SVG `createUdderCountsSvgHtml`): 12 mėn. ir bendri mastitų skaičiai kiekvienam ketvirčiui (`KP / DP / KU / DU`), atkryčių (≤ 21 d.) ir dažno pasikartojimo (≥ 3× / 12 mėn.) detektorius su tęsinių (`parent_treatment_id`) sujungimu ir profilaktikos atskyrimu.
  - Atnaujinta `vetas3.html` (`?v=20270102-card1`), `js/animals.js` ir `css/app.css`:
    - 2 sekundžių apžvalgos kortelė su greitu perėjimu pagal 4 skaitmenis (`#animal-card-quick-jump`), būsenos/saugos ženkliukais, 2 stulpelių skydeliu („Reprodukcija“ ir „Sveikatos ir tešmens suvestinė“), 1 paspaudimo perkėlimu į *Dienos darbus* (`+ Į Dienos darbus`), gardo (`pen`) sinchronizavimu su *Dienos darbais*, greitomis žymomis (`Spardosi`, `Sunki vena`, `Alergija`, `Nagų įtvaras`), „Reprodukcija“ stulpeliu gyvulių sąrašo lentelėje ir papildytu spausdinimu.
    - Prie mastito gydymų kortelėje ir spausdinime neberodomi skliausteliai su ketvirčiais — juos parodo apvalus ketvirčių ženkliukas.
    - ŽUDC Word (`.docx`) pakartotinis importas (`$("save").onclick`) išsaugo `cardMeta`, `repro` ir `pen`.
  - Pridėti testai `tests/animal-repro.test.cjs`, atnaujinti `js/animals.js?v=20270102-card1` žymekliai `tests/animal-card.test.cjs`, `tests/animal-condition.test.cjs`, `tests/treatment-stage1.test.cjs`, `tests/clean-start.test.cjs`.
- **Testai:** `node --check js/*.js` OK; **56/56 PASS**; vizualinė ir interaktyvi patikra Chromium naršyklėje (kompiuterio ir 390 px telefono ekranas) — 0 klaidų.











