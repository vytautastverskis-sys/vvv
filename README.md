# Programėlės failų žemėlapis

Programėlę paleisk kaip anksčiau per `vetas3.html` arba `Paleisti_Veterinarine_programa.bat`. Atskiri failai nėra paleidžiami tiesiogiai.

- `vetas3.html` – programėlės langai ir formos.
- `css/app.css` – bendras dizainas ir spausdinimo vaizdas.
- `js/app-core.js` – bendros funkcijos, lentelių vaizdavimas, naršymas, duomenų saugojimas ir ūkiai.
- `js/animals.js` – gyvulių sąrašo importas ir peržiūra.
- `js/invoices.js` – sąskaitų nuskaitymas, patikra ir užpajamavimas.
- `js/preparation-descriptions.js` – tiesioginė VMVT registro vaistų paieška, oficialios kortelės ir išlaukų importas.
- `registro_jungtis.py` / `Paleisti_registro_jungti.bat` – pasirenkama vietinė viešų VMVT duomenų jungtis. Reikia Python 3; nepaleidus, kitos programos funkcijos veikia įprastai.
- `js/medicine-ledgers.js` – vaistų likučių bei žurnalų rodymas, biocidų žurnalas ir vaistų spausdinimas; preparatų kortelių išlaukų tvarkymas.
- `js/withdrawals.js` – išlaukų taisyklių parinkimas ir paskutinio numatomo panaudojimo bei išlaukos pabaigos skaičiavimo pagalbinės funkcijos.
- `js/treatments.js` – gydymų įvedimas, kurso ir dozavimo intervalo įrašymas, išlaukų kopijos į gydymo istoriją, preliminarių išlaukų rodymas, įprastų vaistų nurašymas ir narkotinio vaisto rezervavimas bei taisymas.
- `js/settings-backup.js` – ūkiai, tiekėjai, nustatymai ir atsarginės kopijos.
- `js/narcotics.js` – narkotinių vaistų patvirtinimai, atšaukimai ir ataskaitos.

JavaScript failai įkeliami `vetas3.html` nurodyta tvarka. Duomenų saugojimas ir esami naršyklės saugyklos raktai nepakeisti; ankstesnis sinchronizavimo modulis nekeistas; preparatų dokumentams pridėta atskira saugykla ir paruošta registro jungtis.

## Preparatų aprašai (bandomoji versija, prijungta prie main)

Vaistai → Likučiai → Aprašas → Ieškoti registre. Arba preparato apraše pasirink „Kitas nepapildytas vaistas“. Programa saugo tik dabar arba anksčiau užpajamuotų preparatų pilnus VMVT svetainės kortelių JSON, įskaitant nežinomus laukus. Prieš susiejant patikrink tapatybę. Ankstesnės taisyklės ir kortelės versijos saugomos. Neaiškios išlaukos lieka nežinomos; oficialios reikšmės užrakintos. Pirmą žinomos registro taisyklės panaudojimą reikia patvirtinti; pasikeitus šaltinio versijai patvirtinimas kartojamas. Gydymo žurnale rodomas laikotarpis po paskutinio panaudojimo, ne konkreti pabaigos data.

PDF ir išgautas tekstas saugomi atskiroje naršyklės IndexedDB saugykloje, ne apskaitos JSON ar Supabase sinchronizacijoje; tarp įrenginių PDF nesinchronizuojami ir į JSON kopiją dar neįtraukti. Atsisiuntus lietuviškus PDF bandoma išgauti tekstą per pagal poreikį įkeliamą PDF.js; jei PDF negrąžinamas, naudotojas gali atsisiųsti oficialų PDF per registrą ir įkelti jį į kortelę rankiniu būdu. Skyriai nustatomi pagal numeruotas antraštes, o visas išgautas tekstas saugomas kartu. Skenuoti vaizdai dar neatpažįstami; automatinį tekstą būtina tikrinti pagal originalą.

### Registro ryšys

1. Bandoma tiesioginė VMVT viešoji sąsaja. Jei naršyklė ją blokuoja, bandoma Supabase Edge Function `vmvt-registry` su prisijungusio naudotojo sesija.
2. Jei norima naudoti telefoną nepriklausomai nuo kompiuterio, Supabase projekto administratorius turi įdiegti `supabase/functions/vmvt-registry/index.ts` (pvz. per CLI: `supabase functions deploy vmvt-registry --project-ref rywgcpjmivreklczzmpy`). Funkcija neskaito ir nekeičia apskaitos lentelių. Ji tikrina naudotojo JWT ir leidžia tik tris viešas VMVT užklausas; perduodamos tik paieškos eilutės ir registro identifikatoriai. GitHub pakeitimas pats Edge Function neįdiegia.
3. Vietiniame Windows kompiuteryje galima paleisti `Paleisti_registro_jungti.bat` ir įprastą `vetas3.html`, jei reikia Python jungties. HTTPS GitHub Pages telefone vietine Python jungtimi nesinaudoja.
4. Šio etapo tiesioginis PDF adresas ir Edge Function dar nepatvirtinti realiu ryšiu. VMVT API formatas gali keistis. Prieš naudojant tikriems apskaitos duomenims patikrinti bent vieną faktiškai registruotą preparatą, oficialų dokumentą, PDF teksto išgavimą, atnaujinimą ir sinchronizacijos regresiją. Atskiras data.gov.lt API importas dar nepridėtas; naudojamas pilnas VMVT svetainės atsakymas. Automatinė periodinė registro versijų patikra dar nepridėta (atnaujinti galima rankiniu būdu).

Testai: `node tests/preparation-descriptions.test.cjs`; `node tests/preparation-confirmations.test.cjs`. Naršyklės testas: `python3 tests/preparation-browser-test.py` (reikia Playwright ir veikiančio Chromium). Šios sesijos naršyklės paleidimas nepavyko, nes Chromium vykdomojo failo nėra.

2026-12-23 naudotojo nurodymu modulis prijungtas prie main (7a4cf5a). Ankstesnė kodo versija saugoma GitHub šakoje `backup-main-2026-12-23-pries-preparatu-integracija` (bff22bd4) ir atskiroje naudotojo ChatGPT debesies ZIP kopijoje. Registro Edge Function serverio diegimas ir realaus ryšio bandymai dar neatlikti.
