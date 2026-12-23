# Supabase – bandomoji integracija

Šioje šakoje įkeltas naudotojo pateiktas prototipas. Pagrindinė main šaka nepakeista. Nenaudoti su tikrais duomenimis ir nejungti į main, kol nėra patikrintas sinchronizavimas.

- index.html jau egzistavo ir paliktas nepakeistas.
- persist funkcija yra js/app-core.js, todėl kvietimas į eilę pridėtas ten.
- Dabartinis persist siunčia visą localStorage duomenų objektą, o ne atskirą eilutę su id; reikia suderinti su Supabase lentelių schema.
- Prototipas tik siunčia, bet neparsiunčia duomenų. Sinchronizavimo eilė nėra izoliuota pagal naudotoją; lygiagretūs siuntimai gali prarasti pakeitimus. persistMany atšaukimo atvejai irgi turi būti suderinti.
- Prieš bandant su tikrais duomenimis patikrinti RLS ir prieigos izoliavimą; pradėti tik su fiktyviais duomenimis ir atskiru naršyklės profiliu.
