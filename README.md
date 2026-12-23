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

JavaScript failai įkeliami `vetas3.html` nurodyta tvarka. Duomenų saugojimas ir esami naršyklės saugyklos raktai nepakeisti; serverio, sinchronizacijos ar naujų technologijų nepridėta.

## Preparatų aprašai (bandomoji versija)

Paleisk `Paleisti_registro_jungti.bat` ir įprastą `vetas3.html` iš to paties aplanko kaip anksčiau. Esamas HTML failo kelias nekeičiamas – naršyklės apskaitos saugykla lieka ten pat. Vaistai → Likučiai → Aprašas → Ieškoti registre. Arba preparato apraše pasirink „Kitas nepapildytas vaistas“. Programa ieško tik užpajamuotų veterinarinių preparatų; pasirink konkretų registro įrašą ir patvirtink peržiūrą. Išsaugomas visas registro kortelės JSON ir dokumentų nuorodos. PDF turinys į vietinę saugyklą nekopijuojamas.

Jungtis klausosi tik 127.0.0.1:8765, perduoda tik konkretaus preparato paieškos arba kortelės užklausas į https://vetvaistai.vmvt.lt ir nekeičia apskaitos. VMVT svetainės viešos sąsajos formatas gali keistis. Telefono nuotolinė jungtis kol kas neįdiegta; be ryšio veikia anksčiau išsaugoti aprašai.

Testas: `node tests/preparation-descriptions.test.cjs`.
