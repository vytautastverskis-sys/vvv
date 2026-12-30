NAUJAUSIA BŪSENA – 2026-12-27

Visi 9 2027 m. atitikties programos etapai sujungti į `main`. Vietiniai testai ir
`node --check` patikros atliktos pagal kiekvieno etapo įrašus. Dar nepatikrinti
oficialus galutinis V-1099 TAR tekstas ir įsigaliojimo data, V-753 III–IV skyriai
bei oficialus VMVT `.xlsx` šablonas. Šių šaltinių atsiradus 2027 m., juos reikia
atsisiųsti, išsaugoti atskiroje patikros medžiagoje ir palyginti su kodu.

Žemiau pateiktas 2026-12-24 darbų sąrašas yra istorinis planas, o ne dabartinis
įgyvendinimo statusas.

ISTORINIS DARBŲ SĄRAŠAS – 2026-12-24

1. Gauti aktualų oficialaus registro JSON ir naudotojo apskaitos eksportą saugioje aplinkoje. Sutikrinti kiekvieną naudojamą preparatą pagal stabilų registro ID, registracijos numerį, stiprumą, formą, pakuotę. Nesieti vien pagal panašų pavadinimą. Pateikti neatitikimų lentelę: esama reikšmė, oficiali reikšmė, šaltinis, siūloma pataisa, neaiškumai. Nieko automatiškai nekeisti.
2. Atskirti farmakologinę grupę (ATCvet), receptinį statusą ir apskaitos kategoriją. Išsaugoti esamus filtrus ir istorinius įrašus. Metinei ataskaitai nustatyti oficialiai reikalaujamą antimikrobinių preparatų apimtį, nepasikliauti vien rankiniu kind=antibiotikas. ATCvet naudoti kartu su oficialiais duomenimis, ne kaip vienintelį kriterijų. Atskirti įsigyta, faktiškai sunaudota, perduota; patikrinti metus, vienetus, atšaukimus, dublikatus, oficialią XLSX formą.
3. Tikrinti registracijos būseną ir datą, neperrašyti istorijos. Diagnozių pasiūlymai iš oficialių indikacijų tik jei duomenys prieinami ir patikrinti; rankinis įvedimas visada galimas. Indikacija nėra automatinė diagnozė.
4. Išlaukos: vienkartinė faktiškai suleista dozė – galutinė išlauka nuo faktinio laiko. Kelių dozių kursas – preliminari iki faktinės paskutinės dozės patvirtinimo, numatytą laiką pasiūlyti ir leisti pataisyti. Neleisti preliminariai išlaukai tyliai išnykti. Atskirti nežinomą, nulinę ir draudžiamą vartojimą. Keliems vaistams skaičiuoti vėliausią pabaigą kiekvienai produkcijai atskirai. Išsaugoti taisyklių versiją gydyme. Patikrinti galiojimą ir atidarymo terminus.
5. Debesis: patikrinti R2 registry ir backup atskirai, ribotus raktus, endpoint/jurisdikciją, tikrą PDF įrašymą ir atgavimą, apskaitos sinchronizavimą abiem kryptimis, offline eilę, konfliktus, atskirų naudotojų izoliaciją, atkūrimą. Atsarginės kopijos skirtingomis dienomis, apie 3 mėn. rotacija aptarta, tikslus grafikas dar nesuderintas. Perspėti apie staigų įrašų sumažėjimą, neplatinti ištrynimo aklai. Nenaudoti realių klientų duomenų testams.
6. Po kiekvieno etapo užrašyti konkrečius pakeitimus ir testų rezultatus. Pirmiausia taisyti nustatytas rizikas, išlaikyti veikiančias funkcijas, mažinti paspaudimų skaičių ir telefono apkrovą. Pasiūlymų nežymėti kaip atliktų.


---

VETERINARINĖ PROGRAMĖLĖ | VAISTŲ APSKAITA
Darbo konspektas ir užduotis programuojančiam DI • 2026-12-21

Pagrindinis tikslas
Vytas vieną kartą patvirtina sąskaitą, gydymo peržiūroje patvirtina faktinį kiekį
ir iš karto mato, kiek vaisto liko, kur jis yra ir iki kada jį galima
naudoti. Kiekvieno naujo buteliuko ranka registruoti neturėtų reikėti.

Programavimo prioritetas – paprasti pataisymai ir mažesnės DI sąnaudos
Keičiant funkcijas palaipsniui skaidyti kodą į aiškios paskirties modulius.
Bendras taisykles laikyti vienoje vietoje. Pavyzdžiui, individualiam ir
grupiniam gydymui naudoti tą pačią vaistų nurašymo logiką.

Parengti ir atnaujinti trumpą failų žemėlapį. Prie kiekvienos funkcijos
nurodyti pagrindinius failus, bendras priklausomybes ir susijusius testus.
Pataisymą pradėti nuo šių failų. Keičiant bendrą taisyklę patikrinti visas
ją naudojančias funkcijas.

Pirmiausia perskaityk kontekstas.md, tada šį failą. Žemiau išdėstytos užduotys. Jų įgyvendinimą patikrink naujausiame vetas3.html. Išsaugok veikiančias funkcijas ir nurodyk skirtumus.
Prieš keisdamas funkciją perskaityk jos skyrių faile Funkciju_ir_teises_aktu_aprasymas.md. Patikrink dabartinį kodą. Oficialiuose šaltiniuose palygink taikomą teisės akto redakciją ir konkrečius punktus su aprašu. Įrašyk tikrinimo datą, šaltinį, redakcijos įsigaliojimo datą, kas pasikeitė ir kurias funkcijas tai veikia. Jei patikrinti nepavyko, pažymėk „nepatikrinta“. Atskirai aprašyk teisinius reikalavimus, sutartus programos sprendimus ir atvirus klausimus. Po pakeitimų atnaujink visus tris dokumentus ir užrašyk bandymų rezultatus.


1. KĄ SUTARĖME SU VYTU

• Išsaugoti esamą sandėlių taisyklę (kontekstas.md, sandėlių aprašymas): iš veterinaro sandėlio (vet) vaistus galima nurašyti bet kurio aptarnaujamo ūkio gyvuliams, iš konkretaus ūkio sandėlio – tik to ūkio gyvuliams.

• Palikti dabartinį sąskaitų nuskaitymą. DI pasiūlo reikšmes, Vytas gali
  taisyti visus laukus ir vienu veiksmu patvirtina visą sąskaitą.
  Nereikia antro privalomo kiekvienos prekės kortelės patvirtinimo.
• Sąskaitoje išsaugoti pirminius kiekius, kainas ir vienetus. Sandėlyje
  užpajamuoti pakuočių turinį. Tais pačiais vienetais rodyti likučius
  ir registruoti sunaudojimą.
    5 buteliukai po 100 ml → 500 ml
    2 pakuotės po 10 tablečių → 20 tablečių
    2 pakuotės po 0,5 kg → 1 000 g
    1 butelis po 1,5 l → 1 500 ml
• Rodyti bendrą likutį, neatidarytų pakuočių skaičių pagal dydį ir
  kiekvienos pradarytos pakuotės likutį.
• Kiekvienam konkrečiam preparatui įsiminti jo terminą po atidarymo
  ar paruošimo, išreikštą valandomis arba dienomis. Ši galimybė svarbi
  visiems preparatams, kuriems taikomas toks terminas, įskaitant vakcinas.
  28 dienos ir pokalbyje minėti vaistai tėra pavyzdžiai.
• Pasibaigus terminui likučio gydymui nebesiūlyti. Rodyti jį atskirai
  tarp tvarkytinų likučių. Jokio galutinio nurašymo be patvirtinimo.


2. KĄ TAISYČIAU PROJEKTO APRAŠE

2.1. Atidarymo laikas priklauso konkrečiai pakuotei
Pagal „Kas toliau“ 5 punktą atidarymo laiką saugoti kiekvienam flakonui atskirai. Kitų tos pačios partijos flakonų galiojimas nekinta.
Siūlau tris tarpusavyje susietus duomenų lygius.

  Preparatas – pastovus identifikatorius, pavadinimas, stiprumas, forma,
  apskaitos vienetas, taikomas terminas ir įvykis, nuo kurio jį skaičiuoti.
  Tą patį pavadinimą turintys skirtingo stiprumo vaistai turi būti atskirti.

  Partija – esamos serijos, pagaminimo ir galiojimo datos, ryšys su
  gavimo įrašu, sąskaita ir sandėliu. Nekeičiame jau veikiančio atskyrimo
  pagal partijos ID. Išsaugome kiekvieno gavimo kilmę ir pakuotės dydį.

  Pakuotė – konkretaus flakono numeris, pradinė talpa, likutis, faktinis
  atidarymo ir, kai aktualu, paruošimo laikas bei apskaičiuotas terminas.
  Neatidarytas vienodas pakuotes galima grupuoti. Atidarius vieną,
  grupėje lieka viena mažiau. Bendras kiekis vien dėl atidarymo nekinta.

Šešis esamus vaistų filtrus palikti nekeičiamais pavadinimais ir išsaugoti jų veikimą. Individualiai informacijai apie preparatą vartoti terminą „preparato aprašas“. Tai atskira planuojama funkcija. Pradžiai siūlau papildyti esamą
katalogą ir leisti redaguoti preparato taisykles iš likučių. Atskiro
naujo katalogo ekrano poreikį suderinti su Vytu.

2.2. Pakuotės dydis ir koncentracija atlieka skirtingą darbą
Jei etiketėje yra „100 mg/ml, 50 ml“, viename flakone apskaitoma 50 ml.
Jeigu nuskaityta „2 dėžutės po 5 flakonus po 10 ml“, gauname 10 atskirai
atidaromų flakonų ir 100 ml. Jei sąskaitoje jau pateiktas bendras ml
kiekis, antrą kartą jo nedauginti. Kainą tikrinti pagal sąskaitos vienetą.
Peržiūroje parodyti skaičiavimą. Jei duomenų trūksta, prašyti patikslinti
tik neaiškią eilutę. Dozėmis pažymėtoms vakcinoms nespėti ml santykio.
Netaikyti vaistų perskaičiavimo visoms 19 prekių rūšių.

2.3. Iš bendro kiekio negalima atkurti pakuočių būklės
Du pradaryti 100 ml flakonai su 60 ir 40 ml sudaro 100 ml, tačiau pilnų
neatidarytų flakonų yra nulis. Jei pradaryti keli vienodi flakonai, rodyti
trumpą žymą, pvz., F1 ir F2, kurią galima užrašyti ant pakuotės.
Leisti patikslinti, iš kurio flakono realiai paimta.

2.4. Galiojimas ir fizinis likutis
Siūlomas vaizdas telefone po 15 ml panaudojimo iš 5 × 100 ml

  Iš viso 485 ml   |   Tinkama 485 ml   |   Tvarkytina 0 ml
  Neatidaryta 4 × 100 ml
  F1 • liko 85 ml • atidaryta 12-21 09.00 • tinka iki [data ir laikas]

Pasibaigus F1 terminui, kol likutis fiziškai yra vietoje

  Iš viso 485 ml   |   Tinkama 400 ml   |   Tvarkytina 85 ml

Patvirtinus faktinį 85 ml pašalinimą iš sandėlio lieka 400 ml.
Tvarkytinas kiekis jau įeina į bendrą likutį. Antrą kartą jo nepridėti.
Atskirti nurašymą, perdavimą atliekų tvarkytojui ir sunaikinimo faktą.
Kiekį atimti vieną kartą. Sunaikinimo nežymėti vien dėl pasibaigusio laiko.

2.5. Laiko kontrolė
• Pirmą kartą naudojant pasiūlyti faktinį atidarymo laiką, leisti taisyti
  prieš patvirtinimą. Numatyti atidarymą ar paruošimą dar iki gydymo.
• Taikyti ankstyviausią iš gamintojo galiojimo ir visų konkrečiai
  pakuotei taikomų terminų. Pakartotinis paėmimas termino nepratęsia.
• Atskirti „sunaudoti nedelsiant“, „papildomas terminas netaikomas“
  ir „terminas nežinomas“. Nežinomo termino nelaikyti neribotu.
  Tikslinti pagal konkretaus preparato oficialią informaciją.
• Tablečių dėžutės atplėšimas savaime nereiškia, kad atidarytos visos
  sandarios lizdinės pakuotės. Sekti tą pakuotę, kuriai taikoma taisyklė.
• Saugoti faktinio veiksmo ir jo įvedimo laikus. Pavyzdžiui, 09.00
  paruoštas preparatas su bandomuoju 2 val. terminu baigia galioti 11.00.
  Vakare registruojant 10.00 panaudojimą tikrinti tuometinį likutį.
  Jei vėlesnis nurašymas jau patvirtintas, parodyti konfliktą ir siūlyti
  atsekamą korekciją. Tyliai nekeisti vėlesnių įrašų.
• Būklę perskaičiuoti atidarius programą, grįžus į ją ir prieš patvirtinant.
  Net jei naršyklė buvo uždaryta, pasibaigusi pakuotė turi būti blokuojama.


2.6. Preparato aprašo užpildymas iš Veterinarinių vaistų registro
Planuojama funkcija (2026-12-21). Dar neįdiegta.

Iš likučių atidaręs preparato aprašą (vaisto kortelę), veterinarijos gydytojas
pasirenka „Ieškoti registre“. Programa ieško pagal registracijos numerį arba
pavadinimą. Jei tinka keli įrašai, rodo stiprumą, farmacinę formą ir pakuotę,
kad gydytojas galėtų pasirinkti tikslų preparatą.

Programa prie kortelės prideda prieinamus oficialius dokumentus arba jų
nuorodas – vaisto aprašą, pakuotės lapelį ir etiketę (ženklinimo tekstą).
Iš registro ir dokumentų automatiškai užpildo peržiūrą. Joje pateikia
registracijos numerį, pavadinimą, veikliąsias medžiagas, stiprumą, formą,
pakuotės dydį, tinkamumo laiką po atidarymo ar paruošimo ir išlaukas pagal
gyvūno rūšį, naudojimo būdą bei produkciją. Išsaugo šaltinį, patikros datą
ir dokumento redakciją, jei nurodyta.

Siūloma tvarka. Prieš įrašant parodyti skirtumus ir leisti patvirtinti arba
atšaukti. Trūkstamų duomenų nelaikyti nuliu. Jei šaltiniai nesutampa,
pažymėti neatitikimą ir neperrašyti lauko be gydytojo sprendimo. Jei registras
nepasiekiamas, palikti esamą aprašą. Kortelės atnaujinimas nekeičia likučių,
ankstesnių gydymų ar sąskaitos patvirtinimo tvarkos.

Prieš diegiant patikrinti registro prieigos sąlygas ir dokumentų prieinamumą.
Bandymas. Kai tuo pačiu pavadinimu yra du stiprumai, programa leidžia
pasirinkti vieną ir rodo tik jo dokumentus. Atšaukus kortelė nepasikeičia.

3. GYDYMAS IR PERDAVIMAS LAIKYTOJUI

Sutarta įvedimo eiga (užduotis programuojančiam DI)
Įprastam gydymui, įvestam balsu ar tekstu, taikyk tą pačią vieno patvirtinimo tvarką. Peržiūroje parodyk sandėlį, partiją ir vieną siūlomą nurašyti kiekį kiekvienam vaistui. Apskaičiuok jį pagal kursą, jei duomenų pakanka. Vienu mygtuku „Patvirtinti gydymą ir nurašyti“ gydytojas patvirtina, kad rodomas kiekis jau panaudotas arba faktiškai perduotas laikytojui. Papildomos varnelės ir pakartotinio kiekio įvedimo nereikia. Vien paskyrimas likučio nekeičia.
Prieš mygtuką palik suskleistą skiltį „Papildomos parinktys“. Siūlomos išimtys – koreguoti faktinį kiekį, išsaugoti tik receptą be nurašymo arba pasirinkti tinkamą ūkio sandėlį. Tikslų parinkčių sąrašą dar suderinti. Iš anksto nepriskirk perdavimo fakto. Perduoto kiekio vėliau nenurašyk antrą kartą. Narkotiniams vaistams išlaikyk atskirą patvirtinimo eilę. Bendras gydymo patvirtinimas narkotinių vaistų nenurašo. Juos nurašyk tik po atskiro papildomo patvirtinimo.
Kol sprendimas nepriimtas, nurašymas lieka eilėje. Jei gydytojas narkotinių vaistų žurnale atmeta nurašymą, gydymo įraše grąžink taisyti tik atmesto narkotinio vaisto eilutę. Jo likučio nekeisk. Kitų vaistų nurašymus palik galioti ir taisant jų nekartok. Patikrinus faktinį sunaudojimą ir pataisius eilutę, tik ją vėl pateik atskirai patvirtinti. Nurašyk vieną kartą tik patvirtinus žurnale.
Atskirk sandėlio pokytį nuo mėnesio žurnalo 6 skilties. Kol neaišku, kuriam mėnesiui priskirti perduotą, dar nesunaudotą kiekį, šio atvejo neautomatizuok pagal metinės ataskaitos taisyklę. Klausimas VMVT ir bandymų pavyzdžiai pateikti funkcijų aprašo 1 skyriuje.

Toliau pateikti skaičiai skirti apskaitai išbandyti. Jie nėra dozavimo
rekomendacija. Gydymo schemą įveda veterinarijos gydytojas.

Pavyzdys. Flakone 100 ml. Plane 20 ml kartą per dieną 3 dienas.
Visam kursui 60 ml, šiandien suleista 20 ml, likusiam kursui reikia 40 ml.

  Kas vyksta po pirmo vizito            Iš veterinaro atsargų   Lieka
  Veterinaras gydymą tęs vėliau              20 ml             80 ml
  Jis dar perdavė 40 ml tęstiniam gydymui    60 ml             40 ml
  Toliau bus naudojami ūkio vaistai          20 ml             80 ml

Pirmoji dozė visose eilutėse paimta iš veterinaro sandėlio. Kiekviena
eilutė yra atskiras scenarijus. Antrasis galimas tik kai pats perdavimas
ir perdavimo būdas tinkami. Lentelė nenustato vaisto išfasavimo būdo.

Atsekamumo duomenys. Jau žinomus duomenis užpildyti automatiškai. Papildomai klausti tik trūkstamų būtinų duomenų.
  • Vienkartinis kiekis, dažnis, trukmė arba konkrečių dozių grafikas.
  • Jau panaudota, kada, kas panaudojo ir iš kurio sandėlio bei pakuotės.
  • Kas tęs gydymą ir iš kur bus imamas vaistas. Tai atskiri pasirinkimai.
  • Faktiškai perduota, kam, kada, iš kurios pakuotės, kokie nurodymai
    ir dokumentai įteikti. Pradžioje perduotas kiekis lygus nuliui.

Svarbiausia apsauga nuo dvigubo nurašymo
  Planas likučio nekeičia. Jei iš krepšio suleista 20 ml ir perduota
  40 ml, iš jo išėjo 60 ml. Ūkininkui vėliau patvirtinus dar dvi dozes,
  gydymo istorijoje suleista iš viso 60 ml, krepšyje tebėra 40 ml.
  Perdavimą susieti su konkrečiu kursu. Nekurti laisvų ūkio atsargų.
  Jei ūkis preparatą pirko pats, jo sunaudojimą registruoti iš to ūkio
  sandėlio. Vienas gydymas gali matytis dviejuose žurnaluose be antro
  atsargų judėjimo.

Papildomas patikrinimas
  Jei rytoj iš perduotų 40 ml jau suleista 20 ml, dar reikia 20 ml
  ir laikytojas juos turi. Papildomai perduoti reikia 0 ml. Skaičiuojant
  atimti tik dar nepanaudotą, tam kursui turimą tinkamą perduotą likutį.
  Nutraukus ar pakeitus gydymą, likutį pažymėti peržiūrai. Automatiškai
  jo negrąžinti į krepšį ir nepriskirti kitam gyvuliui.

  Jei reikėjo 40 ml, o įvesta 80 ml, rodyti 40 ml neatitikimą.
  Prieš perdavimą stabdyti įprastą patvirtinimą. Jeigu perdavimas jau
  įvyko, leisti užregistruoti tikrąjį kiekį ir aplinkybes atskiru įrašu.
  Negalima rodyti neegzistuojančio likučio ar išgalvoto suleidimo.


Grupinis gydymas ir vakcinacija (planuojama, 2026-12-21)

Dažniausias atvejis – grupinė vakcinacija. Pasirinkęs ūkį gydytojas gali
įkelti iš anksto parengtą gyvulių numerių sąrašą arba žymėti gyvulius
vietoje, vakcinuodamas. Abiem atvejais numerius visada galima įvesti ir
taisyti ranka, pridėti praleistą gyvulį ar pašalinti nevakcinuotą.

Vakcina, partija ir dozė vienam gyvuliui įvedamos vieną kartą grupei.
Programa sutikrina numerius su pasirinkto ūkio gyvuliais, pažymi dublikatus
ir neaiškius atitikmenis. Įkeltas sąrašas yra ruošinys. Peržiūroje gydytojas
patikrina, kurie gyvuliai iš tikrųjų vakcinuoti, jų skaičių ir bendrą kiekį.
Pataisius sąrašą, kiekis perskaičiuojamas. Tik patvirtinus kiekvieno
vakcinuoto gyvulio istorijoje sukuriamas įrašas ir iš pasirinkto sandėlio
vieną kartą nurašomas patvirtintas vakcinos kiekis pagal partiją.

Bandymas abiem būdais. Iš 50 skirtingų gyvulių pašalinus 2 nevakcinuotus,
lieka 48 įrašai ir 48 dozės. Pakartotas numeris kiekio nedidina.
Atšaukus peržiūrą, gydymo istorija ir likučiai nesikeičia.

4. KĄ PATIKRINAU IR KAS LIEKA ATVIRA

• B1-457 43.9 papunktis sieja perdavimą su paties gydytojo teikiant
  paslaugą naudotu vaistu ir pradėto kurso poreikiu. Patikrinti, ar
  preparatas nėra skirtas tik veterinarijos gydytojui. Laikytojui
  pateikti naudojimo informaciją ir pakuotės lapelį ar jo kopiją.
  Ūkininko parašas arba pažadas dėl būsimo iškvietimo savaime nesuteikia
  pagrindo palikti perteklių kitam atvejui.
• 6 priedo paaiškinime paslaugų teikėjo įsigytų antimikrobinių vaistų
  sunaudojimui priskiriamas ir jo apskaitoje registruotas tęstiniam
  gydymui perduotas kiekis. Pavyzdyje tai 60 ml, nors gydytojas pats
  suleido 20 ml. Atskirti įsigijimą pagal receptą ir ūkio darbuotojo
  veterinaro apskaitą. Metinės ataskaitos skiltis sieti su aktualia forma.
  Vieno sandėlio suma nepakeičia visų ataskaitos laukų.
• Perdavimas iš anksto pritrauktuose švirkštuose kitoms dienoms lieka
  neišspręstas. Flakono termino automatiškai švirkštui nepriskirti.
  Prieš siūlant tokią funkciją gauti VMVT išaiškinimą dėl perdavimo,
  ženklinimo ir konkretaus preparato duomenis apie stabilumą bei sterilumą.
• Pokalbyje aptartų baudų ir spėjimų dėl atsakomybės nekoduoti.
  Nėra atlikta visų teisės aktų atitikties patikra. Ypač patikrinti
  kontekste minimas 2027 m. formų redakcijas, datas ir preparatų
  priskyrimą specialiai apskaitai prieš keičiant oficialias ataskaitas.

Šaltiniai patikrai
B1-457, 43.9 papunktis ir 6 priedo pastabos
https://e-seimas.lrs.lt/rs/actualedition/TAIS.426691/CKyVRcjKEN/
https://e-tar.lt/portal/lt/legalActPrint?actualEditionId=nZEOBCQgEz&documentId=TAR.6BBBF9F95FF8
VMVT ataskaitos ir formos
https://vmvt.lrv.lt/lt/veiklos-sritys/privati-veterinarija/privati-veterinarija-ataskaitos/
Naršyklės vietinės saugyklos rizikos
https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html


5. KAIP ĮDIEGTI NEPRARANDANT ESAMŲ DUOMENŲ

Pirmas etapas. Duomenų apsauga
  Patikrinti naujausią vetas3.html ir susijusius JS failus. Surasti,
  kur keičiamas likutis ir iš ko skaičiuojami žurnalai. Pirmiausia
  išbandyti pilną JSON eksportą ir atkūrimą izoliuotoje naršyklėje.
  Aprašas patvirtina eksportą, o atkūrimas dar nurodytas kaip darbas.
  Prieš atkūrimą tikrinti versiją, ryšius, įrašų skaičius ir sumas.
  Sugadintas failas negali pakeisti veikiančių duomenų. Prieš pakeitimą
  išsaugoti seną kopiją. Tikrų duomenų bandymams nenaudoti.

  Automatinis telefono ir kompiuterio sinchronizavimas (sutartas reikalavimas, dar reikia įdiegti ir išbandyti).
  • Ūkyje be interneto turi būti galima įvesti ir išsaugoti gydymą telefone. Įrašas ir jo siuntimo būsena turi išlikti užvėrus ir vėl atidarius programą. Tik sėkmingai išsaugojus vietoje rodyti „Išsaugota telefone – laukiama sinchronizavimo“.
  • Grįžus ryšiui automatiškai perduoti laukiančius įrašus. Jei siuntimas nutrūko ar programa buvo užverta, automatiškai pratęsti kitą kartą ją atidarius. Gavus patvirtinimą rodyti „Sinchronizuota“. Prisijungusiame kompiuteryje gydymas turi atsirasti be rankinio failų perkėlimo. JSON kopijas palikti atkūrimui.
  • Kartojant siuntimą išlaikyti tuos pačius įrašo ir nurašymo identifikatorius. Sinchronizavimas negali pakartoti nurašymo ar pakeisti narkotinio vaisto patvirtinimo būsenos be gydytojo veiksmo. Aptikus nesuderinamus pakeitimus išsaugoti abi versijas ir pažymėti peržiūrai.
  • Bandymas su išgalvotais duomenimis. Be ryšio išsaugoti gydymą, užverti programą ir vėl atidarius patikrinti įrašą. Atkurti ryšį, nutraukti ir pakartoti siuntimą. Abiejuose įrenginiuose turi matytis tas pats vienas gydymas ir kiekvienas patvirtintas nurašymas tik vieną kartą.
  Iki sinchronizavimo patikros realius įrašus vesti viename pagrindiniame įrenginyje.
  API rakto nedėti į eksportą, viešą kodą ar kitam DI perduodamus failus.
  Rekomenduoju atsisakyti ilgalaikio rakto saugojimo localStorage.
  Jei sistema taps bendra, rakto naudojimą perkelti į apsaugotą serverį.

Antras etapas. Vienetai, pakuotės ir senų įrašų perkėlimas
  Senų „vnt.“ automatiškai nelaikyti buteliukais ar tabletėmis. Parodyti
  pirminę eilutę, siūlomą perskaičiavimą ir neaiškius atvejus. Kai žinomas
  tik bendras tūris, pažymėti „reikia sutikrinti pakuotes“. Neišgalvoti
  pradūrimo datų. Perkėlimas pakartotinai neturi dauginti likučių.
  Išlaikyti ankstesnių laikotarpių žurnalus ir pradines reikšmes.

Trečias etapas. Nurašymas ir atsekamumas
  Siūlyti anksčiausiai baigsiančią galioti tinkamą pradarytą pakuotę.
  Leisti parinkti faktiškai naudotą. Jei kiekis imtas iš kelių pakuočių,
  peržiūroje parodyti kiekvieną dalį. Tai tik apskaitos paskirstymas.
  Vienas patvirtinimas turi išsaugoti visą veiksmą arba nieko.
  Prieš įrašymą dar kartą tikrinti sandėlį, partiją, laiką ir kiekį.
  Drausti neigiamus likučius, dvigubus paspaudimus ir pakartotinius įrašus.

  Gydymą, perdavimą, nuostolį ir korekciją saugoti kaip skirtingus
  veiksmus. Sudužimas, išsiliejimas, galiojimo pabaiga ir inventorizacijos
  skirtumas turi turėti priežastį, laiką, kiekį ir atsakingą asmenį.
  Taisymas susiejamas su pirminiu įrašu. Jo istorija išlieka.
  Patvirtinimo atšaukimas po realaus pradūrimo flakono neužsandarina.

Ketvirtas etapas. Žurnalai ir ataskaitos
  Pakuočių suma turi sutapti su partijos likučiu tame pačiame sandėlyje.
  Žurnaluose sumuoti pagal partijos ID ir laikotarpį. Išlaikyti tiekėjų
  katalogą, sąskaitų dublikatų patikrą, gyvulių importą, šešis filtrus,
  biocidų žurnalą, spausdinimą ir abiejų sandėlių prieigos taisykles.
  Narkotiniams palikti atskirą patvirtinimo eilę. Laukiantį kiekį rodyti
  atskirai, apsaugoti nuo pakartotinio paskyrimo. Galutinis nurašymas
  atliekamas vieną kartą. Atmetus išsiaiškinti faktinį sunaudojimą.
  Naujas pakuotes, taisykles, perdavimus ir korekcijas įtraukti į kopijas.


6. KADA LAIKYTI PAKEITIMĄ BAIGTU

Bandymus atlikti su išgalvotais įrašais. Toliau pateikti laukiami
rezultatai. Šio konspekto rengimo metu programa nebuvo paleista.

01. Sąskaitos peržiūros atšaukimas → sandėlyje jokių pokyčių.
02. 5 × 100 ml, sunaudota 15 ml → 4 pilni, viename 85 ml, iš viso 485 ml.
03. 2 × 10 tablečių, sunaudotos 3 → 1 pilna pakuotė ir 7, iš viso 17.
04. 2 × 0,5 kg, sunaudota 12,5 g → 987,5 g. Priimamas dešimtainis kablelis.
05. 3 × 100 ml + 2 × 250 ml + 35 ml pradarytame → 835 ml.
06. Du tos pačios partijos flakonai atidaryti skirtingu metu →
    pasibaigus pirmojo terminui antrasis ir neatidaryti lieka vertinami atskirai.
07. Gamintojo terminas baigiasi anksčiau → atidarymas jo nepratęsia.
08. Iš 15 ml likučio ir kitos 100 ml pakuotės registruojamas 20 ml
    sunaudojimas → atskirai 15 ir 5, antroje lieka 95 ml.
09. 20 ml suleista ir 40 ml perduota → po laikytojo suleidimų patvirtinimo
    iš pradinio 100 ml veterinarui vis dar lieka 40 ml.
10. Ūkio A gyvuliui leisti pasirinkti ir nurašyti vaistus iš veterinaro arba A sandėlio, bet neleisti pasirinkti B pakuotės net pakeitus aktyvų sandėlį. Pakartoti su B gyvuliu: leisti veterinaro arba B sandėlį, neleisti A.
11. Dvigubas patvirtinimas, atšaukimas ar nepakankamas kiekis →
    jokio antro ar dalinio nurašymo. Atskirai patikrinti narkotinių eilę.
12. Mėnesio sandūra, pavėluotas įrašas, korekcija, JSON atkūrimas →
    sutampa kiekvienos partijos pradžios ir pabaigos likučiai, ekranas ir PDF.
13. Patikrinti realiai sukurtą PDF ir užtamsintą bandomąją sąskaitą.
    Jei patikrintas tik spausdinimo vaizdas ar naudotas imituotas DI
    atsakymas, pažymėti, kas dar neišbandyta.


7. SPRENDIMAI KITAM POKALBIUI

1) Kur patogiausia nustatyti terminą – preparato apraše, atidaromame iš likučių, ar atskirame kataloge? Siūlau pradėti nuo likučių.
2) Kas patvirtins ūkyje suleistą dozę ir jos laiką? Kol to nežinome,
   planuotą paskutinę dozę rodyti kaip planą. Išlaukų skydelyje aiškiai
   pažymėti, kai paskutinio suleidimo faktas dar nepatvirtintas.
3) Ar dažnai vienu metu naudojami keli to paties vaisto flakonai?
   Jei taip, išbandyti trumpas žymas ant buteliukų ir telefone.

Vėlesni darbai iš kontekstas.md
  Diktavimas balsu su gyvulio parinkimo patikra, aktyvios išlaukos,
  metinė antimikrobinių ataskaita, ilgalaikė gyvulio ligos istorija ir
  svorio duomenys. Juos planuoti atskirai. Įvedimas balsu. Gyvulio ieškoti pasirinktame ūkyje pagal vardą arba paskutinius 4–5 numerio skaitmenis. Jei tame ūkyje tą patį vardą turi keli gyvuliai, balsu paprašyti paskutinių keturių numerio skaitmenų ir tikrinti juos tik tarp to vardo gyvulių. Jei sutampa ir šie skaitmenys, toliau tikslinti numerį toje pačioje grupėje. Jei pagal paskutinius 4–5 numerio skaitmenis vis dar tinka keli gyvuliai, balsu pasakyti atitikmenų skaičių ir paprašyti pakartoti vienu skaitmeniu ilgesnę numerio galūnę. Pavyzdžiui, išgirdus „2548“, atsakyti „Radau du gyvulius. Pasakyk paskutinius penkis numerio skaitmenis.“ Jei vis dar tinka keli, prašyti šešių ir taip tęsti, kol lieka vienas. Išsaugoti pradžioje ištartus nulius. Jeigu atitikmenų nėra arba patikslinti nepavyksta, nespėti ir leisti pakartoti numerį balsu. Kol gyvulys vienareikšmiškai nenustatytas, gydymo nepriskirti ir neleisti patvirtinti. Ekrane galima papildomai rodyti visus atitikmenis su pilnais numeriais. Balsu patikslinus numerį, rinktis ekrane nereikia. Nustačius vieną gyvulį, prieš tęsiant gydymo įvedimą balsu pakartoti visą jo numerį ir vardą, jei jis įrašytas. Papildomo patvirtinimo neprašyti. Leisti iškart balsu pataisyti pasirinkimą. Išgirdus pataisymą, iš naujo atlikti paiešką pasirinktame ūkyje ir pakartoti rasto gyvulio duomenis.

Darbo perdavimas kitam DI
  Pateikti šį failą, kontekstas.md, Funkciju_ir_teises_aktu_aprasymas.md ir naujausią programos kodą be
  duomenų bei raktų. Dirbti etapais su viena aktualia kodo versija.
  Pirmiausia parodyti, kas kode jau yra ir kur kyla dvigubo nurašymo
  rizika. Po kiekvieno etapo grąžinti pakeistus failus, išbandytų
  scenarijų rezultatus ir trumpą instrukciją Vytui. Atnaujinti
  „Padaryta“, „Kas toliau“ ir „Darbo žurnalą“ pagal faktinius darbus.
  Jei darbą perima kitas DI, nurodyti paskutinį baigtą etapą, likusias
  problemas ir artimiausią bandymą. Nežymėti pasiūlymų kaip įdiegtų.

2026-12-23. Naujas planas: vaistų registro ir dokumentų saugykla / greitis
  • VMVT tiesioginė užklausa atmetama HTTP 403; nenaudoti neleistinų aplinkkelių. Oficialius tekstinius atvirus duomenis gauti iš data.gov.lt (rinkinys 5343), PDF – iš ES UPD pagal tikslų med_id ir registracijos numerį. Pirma patikrinti realų API ir PDF gavimą, nekurti savavališkų išlaukų taisyklių iš nepilno teksto. Išsaugoti šaltinį, tikrinimo datą, dokumento versiją; kortelės tik užpajamuotų / anksčiau užpajamuotų vaistų. Nepilna informacija nepanaikina ankstesnių patvirtintų išlaukų.
  • Supabase – aktyvi privati apskaita, Cloudflare R2 ES Standard – atskiri privatūs vet-registry (katalogas bei dokumentai) ir vet-backups (užšifruotos atsarginės kopijos). PDF failus laikyti R2, vietinė IndexedDB kopija pagal poreikį darbui be interneto. GitHub tik kodas ir neprivatūs duomenys; raktai tik serverio Secrets. PDF originalams numatyti nepriklausomą atsarginę kopiją. Sąskaitų ar asmens duomenų neskelbti, nesiųsti į registro saugyklą neatskyrus prieigos.
  • Supabase savaitinė atsarginė kopija, R2 kasdienė, bet tik kai duomenys pasikeičia; ne tą pačią dieną abiejose saugyklose. Ankstesnės versijos saugomos 3 mėn. (nauja kopija atskiras objektas, neperrašyti galiojančios). Netikėtai sumažėjus įrašų skaičiui ar nepavykus vientisumo patikrai perspėti, stabdyti kopijavimą ir senų kopijų šalinimą; atkurti tik po peržiūros ir patvirtinimo. Senas kopijas šalinti tik po sėkmingos naujesnių patikros. Atsarginių kopijų grafikas, saugus atkūrimas ir abipusė sinchronizacija dar neįgyvendinti.
  • Prioritetas greitis ir patogumas: lokalus darbas be ryšio, pasikeitusių įrašų sinchronizacija fone, neperkelti viso katalogo į telefoną, dokumentai pagal poreikį, atskiros funkcijos ir moduliai. Nerealizuoti papildomų paslaugų be būtinybės; testuoti po vieną funkciją su sintetiniais duomenimis ir silpnu telefonu.

2026-12-24. Su Vytu sutartas sąskaitų, VVAIS paraiškų ir dokumentų importo planas
  Būsena: suplanuota; įdiegti atskirais etapais ir patikrinti. Ankstesnės
  užpajamavimo, gydymų, išlaukų ir narkotinių taisyklės lieka galioti.
  1. Viešas VMVT katalogas: visi pagrindiniai oficialūs pavadinimai, ID,
     registracijos/pakuotės numeriai, forma, klasifikacija, pakuočių informacija
     ir registracijos būsena. Vietinė kopija IndexedDB telefone ir kompiuteryje;
     atsisiųsti/atnaujinti pagal poreikį. Nerodyti viso katalogo kaip atsargų;
     išsamus aprašas, informacinis lapelis ir oficialūs PDF tik faktiškai
     užpajamuotų / istoriškai įsigytų vaistų. Nenaudoti plokščio registro teksto
     kaip patikrintos išlaukos ar pakuočių kiekių sąsajos. Paieškoje raidžių
     dydžio ir skyrybos skirtumai netrukdo; siūlyti panašius pavadinimus.
  2. Įkelti sąskaitą ir vieną ar kelias VVAIS paraiškas kartu. Pirmiausia
     vietinis PDF teksto/lentelių skaitymas, be mokamo DI. Paraiškos numerį,
     sudarymo ir faktinio išdavimo datas, tiekėją, oficialų preparato ir pakuotės
     registracijos numerį, pakuotės tipą, dydį, skaičių, faktiškai išduotą kiekį,
     seriją, galiojimą saugoti kaip šaltinio duomenis. Faktiškai išduotas kiekis
     yra sutikrinimo viršutinė riba, ne vien užsakytas kiekis. Neužpajamuoti
     vien pagal paraišką. Paraiškai galioja nustatytas terminas (Vytas mini
     9–10 dienų; tikslus terminas ir dalinio išdavimo galimybė nepatikrinti,
     prieš automatizuojant tikrinti oficialią tvarką). Vėlesnis užpajamavimas
     nebūtinai reiškia pavėluotą išdavimą; datos atskirai.
  3. Vienai sąskaitai kelios paraiškos, vienai paraiškai kelios sąskaitos,
     jei neviršytas išduotas ir dar nesusietas kiekis. Pakuotės tapatybė
     (registracijos nr., tipas, dydis, skaičius), serija bei galiojimas –
     sutikrinami prieš patvirtinant; tas pats bendras ml/g kiekis nekeičia
     pakuotės tapatybės. 5×100 ml nėra automatiškai 10×50 ml. Likučiai pagal
     bazinius vienetus; atskirai pakuotės. Receptiniai ir nereceptiniai
     vaistai būna vienoje sąskaitoje; nereceptiniams nereikalauti paraiškos.
     Kitas prekes rodyti, bet automatiškai neįtraukti į vaistų apskaitą;
     išsaugoti esamus biocidų ir kitų priemonių apskaitos veiksmus.
  4. Geltona – neaiškus nuskaitytas laukas, raudona – neatitikimas.
     Neradus paraiškos, parodyti įspėjimą ir leisti rankinį patikslinimą bei
     rankinį patvirtinimą (ne deklaruoti kaip automatiškai sutikrintą).
     Žinomą viršijimą, dublį ir pakuotės konfliktą išspręsti iki įrašymo.
     Galutinai viską patvirtina Vytas. Rankinis įvedimas visada prieinamas.
  5. PDF su tekstu skaityti tiesiogiai. Tik nuotraukai / skenuotam PDF
     prireikus įkelti vietinio OCR modulį (pvz. Tesseract.js/WASM, LT modelis).
     Modelį laikyti įrenginyje, nevalyti be reikalo, atsisiųsti vieną kartą
     iš neprivatų statinių failų šaltinio; atskirai nuo privačių saugyklų.
     OCR workerį sustabdyti po naudojimo, atlaisvinti vaizdų atmintį.
     Mokamą debesies DI palikti tik atskiru rankiniu mygtuku, be automatinio
     kvietimo. Privačių sąskaitų nesiųsti nepasirinkus DI.
  6. Originalūs sąskaitų ir VVAIS PDF – privačioje R2 saugykloje, atskirta
     prieiga pagal paskyrą. Vienas originalas pagal turinio hash, nuorodos
     iš užpajamavimo istorijos bei vaisto kortelės net sunaudojus atsargas.
     Dokumentų sąrašas, filtrai nuo–iki, tiekėjas, vaistas, sąskaitos nr.;
     originalo atidarymas/atsisiuntimas, spausdinti atskirai ar pasirinkto
     laikotarpio sąskaitas su pasirinktinai pridedamomis paraiškomis.
     Sujungti tik paprašius, didelius rinkinius dalimis, originalų nekeisti.
     Dokumento failo ir apskaitos nuorodos patikra; saugi pakartotina siunta
     ir nepriklausoma atsarginė kopija, ne PDF į aktyvų JSON sinchronizavimą.
     Kreditinės sąskaitos / grąžinimai: šiuo metu atidėta, plėsti vėliau.
  7. Apsauga nuo pasikartojimo: tiekėjo ID + normalizuotas sąskaitos numeris,
     dokumento turinio hash ir jau susietos paraiškos eilutės/kiekiai.
     Pakartotinis importas rodo esamą įrašą. Nepriklausomai nuo įrenginio,
     patvirtinimas nekeičia likučių dukart. Kol pilnas dvikryptis sinchronizavimas
     neįdiegtas, negalima teigti, kad tarpusavio konfliktai jau išspręsti.
     Offline konfliktą sustabdyti prieš sujungimą, išsaugoti abu duomenų
     variantus peržiūrai; serverio atomines sąlygas testuoti atskiru etapu.
  8. Etapai: (a) vietinis viešas katalogas ir paieška; (b) struktūrinio
     VVAIS PDF nuskaitymo bandymas su skirtingomis anonimizuotomis formomis;
     (c) kelių tiekėjų sąskaitų nuskaitymas ir bendras sutikrinimo juodraštis;
     (d) dokumentų archyvas ir spausdinimas; (e) OCR pagal poreikį;
     (f) integruoti su apskaita bei dvipuse sinchronizacija tik po testų.
     Tikri PDF, asmens duomenys ir raktai niekada į viešą GitHub.
     Vytas turi pateikti kelių tiekėjų anonimizuotų sąskaitų pavyzdžius.
  2026-12-24 etapo būsena: vietinio katalogo kodas paruoštas atskiroje šakoje
  work-offline-catalog-20261224 (commit 6c5c6c0edb467d285a48c50ea1b082ccb2c7d353).
  Penki sintetiniai testų rinkiniai praėjo, įskaitant imituotą IndexedDB
  operaciją, nutraukto/nesėkmingo atnaujinimo apsaugą ir ankstesnes korteles.
  Tiek ankstesnė paieškos užklausa, tiek naujas puslapių atsisiuntimas iš
  oficialaus serverio realaus GitHub Actions bandymo metu davė HTTP 500
  (runs 51451533315 ir 51451779525). Naršyklės bei tikro įrenginio bandymas
  dar neatliktas. Katalogo kodas prijungtas prie main 2026-12-24 naudotojo
  prašymu (atsarginė šaka backup-main-2026-12-24-pries-vietini-kataloga);
  gyvas JSON failo įkėlimo ir paieškos bandymas naršyklėje dar laukia.
  Katalogo paieška be ryšio veiks, kai programa atidaryta ir katalogas jau
  išsaugotas; visos programos pakartotinas atidarymas offline yra atskiras darbas.

2026-12-25 — Flakonų logikos saugos patikra (įgyvendinta).
Žr. kontekstas.md naujausią įrašą. Nežinomi / nesuderinti likučiai nebesiūlomi, išsaugotos galiojimo ribos nepratęsiamos; nurašymo ir narkotinio taisymo eiga patikrinta vietiniais sintetiniais bandymais. Dar reikia: realus bandymas telefone ir kompiuteryje, saugus faktinis nesuderintų partijų inventorizacijos dialogas, išsamus pakuotės dydžių ir vienetų iš sąskaitų suderinimas, dozavimo skaičiuoklės atrankos taisyklių patikra. Skirtingų flakonų istorijų konfliktą kol kas reikia spręsti peržiūrėjus abi JSON versijas; bendro kiekio sujungimas išjungtas. Neautomatiškai nustatyti galiojimo terminai ir teisinių aktų atitiktis tikrinami atskirai.


2026-12-26 – VMVT originalaus JSON atsisiuntimo patikra
- Oficialaus failo ir portalo atsisiuntimo adresai iš GitHub Actions serverio grąžino HTTP 500 (run 51924235590). Tai nėra importo ar apskaitos klaida.
- Dabar prisijungus prie Supabase `catalog-full` užklausa siunčia tą patį originalų JSON vienu kartu (iki 8 MiB), ne katalogo puslapius. Naršyklė tikrina visus laukus, dublikatus bei įrašų sumažėjimą. Nepavykus išsaugoma ankstesnė kopija, rankinis importas išlieka. PDF ir apskaita nepakeisti.
- Vietiniai septyni testai praėjo. Tikras atsisiuntimas iš Supabase dar turi būti patikrintas prisijungus; jo sėkmė nepatvirtinta.


2026-12-26 – Pradinė viešo VMVT katalogo kopija
- Įtraukta turėta 2026-12-24 oficialaus viešo katalogo kopija `data/vmvt-catalog-2026-12-24.json.gz` (2361 įrašas, 3 518 151 baitas išskleidus, 568 789 baitai suspaudus; SHA-256 nesuspausto JSON caed479757e11877caf78965259e866c73a1248c2a11de169c193aecd054c092). Šaltinis VMVT, https://data.gov.lt/datasets/5343/, CC BY 4.0; duomenys nekeisti, tik gzip.
- Programa vieną kartą parsisiunčia šią kopiją iš savo GitHub Pages tik jei nėra vietinio katalogo. Tikrinamas išskleistas dydis, SHA-256, schema ir įrašų skaičius. Atominis IndexedDB add neperrašo esamo katalogo net tuo pat metu importuojant kitame skirtuke. Rodoma originali kopijos data, ne šiandienos atnaujinimas. Internetinė pilno katalogo atnaujinimo ir rankinio importo funkcijos išlieka. Senesnėse naršyklėse be gzip išskleidimo palaikymo lieka rankinis importas.
- Apskaitos, preparatų kortelių ir PDF duomenys nepakeisti; šaltinio sutrikimo sprendimo dar laukiama.


EMA UPD – po tikro ryšio bandymo: išbandyti lietuviškų dokumentų ir oficialių metaduomenų importą tik anksčiau arba dabar užpajamuotiems preparatams. Pirma sutikrinti registraciją, šalį, dokumento tipą, kalbą ir versiją, nieko automatiškai neperrašyti. EMA šaltinio nuoroda ir teisių sąlygos privalomos; API duomenis laikyti atskirai nuo apskaitos. Prieš išsaugant dokumentus į privatų R2 patikrinti EMA naudojimo sąlygas ir savininko leidimą. Kasdienio visos ES DB siuntimo nedaryti. Tikras EMA bandymas dar nepatvirtintas.


EMA – kiti etapai (dar neįgyvendinti): automatinė trūkstamų LT PDF eilė tik užpajamuotiems preparatams. Po vieną užklausą, aiškus atitikmuo, be dublikatų, stabdymas/pratęsimas, klaidų būsena, atnaujinimų atskiras patvirtinimas. Kortelių būsenos: trūksta PDF / laukia užpildymo / patvirtinta. Masinis DI užpildymas pasirenkamas naudotojo, viena užklausa vienam preparatui, tik juodraščiai, limito/rate-limit sustabdymas; kiekvieną patvirtinti ranka, ypač išlaukas, dozavimą ir atidarymo terminą. Individualus Gemini/Claude bei vietinis skaitytuvas lieka. Darbus vykdyti mažais etapais.


2026-12-26 – Su Vytu sutartas narkotinių ir psichotropinių vaistų apskaitos pataisymų planas
Būsena: suplanuota, dar neįgyvendinta. Esamas bendras sandėlis ir narkotinių
skirtukas lieka; nereikia naujo sandėlio ar antro rankinio gydymo įvedimo.
- Išlaikyti dabartinį atskirą narkotinio nurašymo patvirtinimą, rezervavimą,
  partijų likučius, atsekamas korekcijas ir mėnesines / ketvirtines suvestines.
  Patikrinti, kad faktinis gavimas ir panaudojimas į žurnalą įtraukiami
  nedelsiant, o gydymo bei sandėlio įrašai nesidubliuoja.
- Pagal SAM įsakymą Nr. V-753 ir 2026-12-01 pakeitimą Nr. V-1099
  (TAR 2026-19036; TAR nurodyta įsigaliojimo data 2027-01-01) patikrinti
  galiojančią redakciją prieš diegiant. Oficialus šaltinis:
  https://www.e-tar.lt/portal/lt/legalAct/f358f2b1ed5211f1a00ce3714d8fe201
- Preparato kortelėje patikimai atskirti veterinarinį vaistą nuo žmonėms
  skirto vaistinio preparato; neaiškų atvejį palikti patvirtinti ranka.
  II sąrašo medžiagos – narkotinių apskaita, III sąrašo – psichotropinių.
  Nekeisti jau patvirtinto kontroliuojamo statuso automatiškai.
  „VET“ žyma reiškia veterinarinį vaistą, ne „tik veterinarijos gydytojui“.
- Narkotinių žurnalo ir ketvirtinės apyvartos ataskaitos juodraščius
  pritaikyti oficialiems V-753 1 ir 2 priedams, įtraukti „VET“ žymą ten,
  kur taikoma, atskirti preparato pavadinimą, stiprumą, farmacinę formą,
  pakuotę ir reikalaujamus matavimo vienetus. Patikrinti puslapių numeraciją,
  privalomus duomenis, parašo vietą, atsekamumą ir faktinių likučių sutikrinimą.
  Kol forma ir testai nepatvirtinti, žymėti kaip juodraštį, ne oficialią formą.
- III sąrašo psichotropiniams palikti žymą ir bendrą vaistų bei gydymų
  žurnalą, atskiro žurnalo nekurti. Patikrinti registravimo tą pačią dieną
  ir laikymo/atsargų reikalavimus (fizinio laikymo atitikties programa
  savaime neužtikrina).
- Bandymai tik su sintetiniais duomenimis: veterinarinis ir žmonėms skirtas
  II sąrašo preparatas, III sąrašo preparatas, dalinis sunaudojimas,
  korekcija, ketvirčio sandūra, ataskaitos PDF ir nedubliuojamas nurašymas.
  Esamų apskaitos duomenų nekeisti; įdiegti atskiru etapu.

2026-12-26 – sąskaitų importo VMVT pasiūlymai: į peržiūros eilutę iškart parenkamas preliminarus vietinio katalogo atitikmuo pagal registracijos numerį arba pavadinimą, reitinguojant koncentraciją ir pavadinimą. Rodoma farmakologinė grupė, receptinis statusas, ATCvet, registracija, forma ir pakuotės; keli variantai aiškiai pažymimi. Nepatvirtintas pasiūlymas nesukuria kortelės ir nekeičia likučio; išlieka rankinė paieška bei patvirtinimas. Kiekių, kainų skaičiavimas ir teisės aktų taisyklės nepakeisti; šio sąsajos pakeitimo metu nauja teisės aktų redakcija netikrinta. Vietoje praėjo keturi Node regresijos testai, pridėta pirmojo pasiūlymo peržiūros ir nepatvirtinimo patikra; naršyklės patikra per GitHub Actions.


2026-12-26 – Likusių darbų eilė po pokalbio su Vytu
1. Paskelbti jau paruoštą automatinį VMVT atitikmens ir klasifikavimo
   pasiūlymą (PR #6, automatinis regresijos testas praėjo). Patikrinti
   tikroje sąskaitoje; neaiškūs atitikmenys turi likti rankinei peržiūrai.
2. Vykdyti anksčiau įrašytą VVAIS paraiškų importo planą etapais.
   Pirma vietinio PDF struktūros bandymas su anonimizuotu VVAIS pavyzdžiu,
   tada patikimas kelių sąskaitų/paraiškų sutikrinimas ir dokumentų archyvas.
3. Įdiegti šiame faile aprašytus narkotinių apskaitos formų ir VET žymos
   atnaujinimus bei patikrinti atskirą III sąrašo psichotropinių apskaitą.
   Palikti esamą šešių statusų pasirinkimą, nebent vėliau sutarsime kitaip.
   Biocidų žurnalas jau yra; produktų rūšis, ne vien „Netaikoma“ statusas,
   lemia patekimą į jį. Papildų nepriskirti biocidams. Šią logiką išsaugoti.
4. Praktiniai sąskaitų PDF/OCR, pakuočių, galutinio kiekio, savikainos
   slėpimo ir žurnalų bandymai (telefono ir kompiuterio, su bandomais
   duomenimis). Ataskaitose ir oficialiuose žurnaluose kainų nerodyti.
   Paskelbti tik išbandytus pakeitimus, nežymėti nebaigtų etapų atliktais.


2026-12-27 – Patikslintas klasifikavimo planas (sutarta pokalbyje)
Ankstesnį sprendimą palikti šešis vienas kitą paneigiančius statusus
pakeičia trys pagrindiniai: receptinis, nereceptinis, netaikoma; neaiškus
statusas lieka nenustatytas ir reikalauja peržiūros. Atskiri požymiai:
tik veterinarijos gydytojui, narkotinis (II sąrašas), psichotropinis
(III sąrašas). Farmakologinė grupė ir produkto tipas išlieka atskiri.
- Nekeičiant oficialių VMVT duomenų, automatiškai perkelti esamą
  klasifikavimo tekstą, ATCvet, registracijos numerį, formą, veikliąją
  medžiagą, pakuotes bei kitus jau gaunamus metaduomenis. Išskaidyti
  aiškiai išreikštus statusus; jei kataloge kontrolės požymio nėra,
  patikrinti oficialų medžiagų sąrašą / vaisto aprašą arba prašyti patvirtinti.
  Vien pagal ATCvet narkotinio ar psichotropinio statuso nenustatyti.
- Patvirtintas narkotinis ir psichotropinis statusas reiškia receptinį
  preparatą; narkotiniam taikyti vidinę apsaugą nuo perdavimo laikytojui
  ir esamą specialų nurašymo patvirtinimą. Oficialų „tik veterinarijos
  gydytojui“ požymį saugoti atskirai pagal duomenų šaltinį, nepriskirti jo
  kaip oficialaus vien dėl vidinės programos taisyklės.
- Migruoti esamas korteles ir palikti suderinamumą su legacy kind,
  saugoti šaltinio tekstą ir ankstesnius patvirtintus požymius.
  Nekeisti istorinių judėjimų ar žurnalų; nenukreipti papildų į biocidų
  žurnalą. Testuoti senas ir naujas korteles, VMVT importą, patvirtinimus,
  rezervavimą, gydymus, žurnalus ir specialios apskaitos taisykles.
- Pirmas etapas: automatinis VMVT pasiūlymas (PR #6) sujungtas į main
  (af2ab3c155e91ee59db9d4f28ca26cb2e6d8ca01), CI praėjo ankstesniame
  kodo commit; naujos svetainės paskelbimą ir tikrą sąskaitą dar patikrinti.
  Šis klasifikavimo pertvarkymas suplanuotas, dar neįgyvendintas.

2026-12-27 – Klasifikavimo pertvarkymo 1 etapas (bandomoji šaka)
Pridėta nepriklausoma read-only klasifikavimo peržiūra: trys receptiškumo statusai, atskiri narkotinio, psichotropinio ir tik veterinarijos gydytojui požymiai, nežinoma reikšmė null, prieštaravimų peržiūros žyma. Esami rxStatus, kind, žurnalai, sandėlis ir duomenys nekeičiami. Nauji 10 scenarijų bei 5 ankstesni vietiniai testų rinkiniai praėjo. Kol kas naujų pasirinkimų sąsaja, duomenų migracija, kontrolės veiksmų taikymas ir oficialių šaltinių sutikrinimas dar neįgyvendinti; juos testuoti atskirais etapais. CI patikra įtraukta.


2026-12-27 – Klasifikavimo pertvarkymo 2 etapas A (bandomoji šaka)
PR #7 pirmasis etapas sujungtas į main, GitHub CI praėjo. Vaisto kortelėje nuo šio etapo rodoma papildoma tik skaitoma atskira receptiškumo ir trijų kontrolės požymių peržiūra (Taip / Ne / Nenustatyta), kai atidaroma kortelė arba pasirenkamas VMVT pasiūlymas; pakeitus seną pasirinkimą peržiūra išvaloma iki išsaugojimo. Oficialus VMVT tekstas nėra keičiamas. Esamas šešių reikšmių redagavimas, saugojimas, kind, žurnalai, pakuočių, likučių ir kainų logika šiame mažame etape nepakeisti. 6 vietiniai Node testų rinkiniai ir JS sintaksė praėjo, įskaitant atskirų požymių peržiūrą. Dar reikia GitHub CI ir naršyklės bandymo. Teisinių reikalavimų bei naujos redakcijos patikra šiame vien peržiūros etape neatlikta. Toliau: įdiegti 3 receptiškumo pasirinkimus ir atskirai redaguojamus požymius su saugiu legacy suderinamumu, tada sąskaitų importą, patikrinti žurnalų nukreipimą, tęsti VVAIS paraiškų importą bei specialias ataskaitų formas.


2026-12-27 – VVAIS paraiškos importo papildymas pagal pateiktą realų PDF (dar neįgyvendinta)
- PDF vieno puslapio; tekstinis sluoksnis iš dalies su neteisingu šrifto kodavimu, todėl patikimas nuskaitymas turi numatyti teksto atkūrimą arba vietinį OCR be DI. Tik sintetinis anonimizuotas testas GitHub; originalas su asmens / ūkio duomenimis į repo nekeliamas.
- Nuskaityti paraiškos numerį, išrašymo datą, galiojimo trukmę (šiame pavyzdyje 10 d.), išdavimo datą, sąskaitos numerį (gali būti neužpildytas), tiekėjo identifikatorių, gavėją ir kiekvienos eilutės vaisto pavadinimą, registracijos numerį, norimą bei faktiškai išduotą pirminių pakuočių skaičių atskirai, formą/talpą, seriją ir tinkamumo datą. Neinterpretuoti vaisto tinkamumo datos kaip paraiškos galiojimo datos.
- Pagal naudotojo sutartą taisyklę sąskaitos data turi patekti į paraiškos 10 d. galiojimo intervalą; prieš įdiegiant patikrinti oficialią redakciją, tikslią pirmos/paskutinės dienos skaičiavimo taisyklę ir išdavimo datos validaciją. Vėluojant ar nesutampant datoms žymėti peržiūrai, neleisti tyliai patvirtinti susiejimo.
- Paraiška gali apimti mažiau preparatų nei sąskaita. Nesieti 1:1 visų eilučių: susieti tik atitinkamas eilutes, nereikalaujantiems paraiškos jos nereikalauti. Kai ji privaloma, bet nerasta, pateikti aiškų perspėjimą ir neleisti patvirtinti atitikties, kol susiejimas nepataisytas. Viena sąskaita gali būti susieta su keliomis paraiškomis ir atvirkščiai; neviršyti norimo/faktiškai išduoto kiekio, registruoti panaudotą kiekį, vengti dubliavimo; faktiškai išduotas kiekis gali būti mažesnis nei norėtas. Pirminių pakuočių kiekį lyginti naudojant konkrečios pakuotės koeficientą, ne tiesiog ml/g su vnt. Sandėlis užpajamuojamas vieną kartą iš sąskaitos, ne dar kartą iš paraiškos.


2026-12-27 – Sandėlio auditas ir nedalomų vienetų korekcijos (bandomoji šaka)
Patikrintos sąskaitos pakuotės N24/N270, ml, kg/g, atidarytų flakonų ir rezervacijų scenarijai. Atkurta senos „vnt → ml/g“ konversijos klaida: pavyzdyje 5×100 ml, sunaudotas 1 vnt, konvertuota į 400 ml, sunaudota 15 ml; fizinis 385 ml, bet žurnalo aritmetika 5−1−15 = −11, nes senųjų judėjimų vienetai liko neperskaičiuoti. Šį atskirą konversijos etapą dar taisyti nekeičiant pirminių judėjimų istorijos; kol kas senos konversijos nenaudoti. Antra atkurta klaida: individualios partijos korekcija −0,5 iš 24 vnt leido 23,5 vnt. Šiame etape pridėtas sveikojo skaičiaus reikalavimas individualių pakuočių korekcijoms; jau nesuderintas trupmeninis individualios partijos likutis blokuojamas gydymui ir žymimas inventorizacijai, neapvalinamas automatiškai. Matuojami ml/g ir pradėti flakonai nekeičiami. Vietoje praėjo JS sintaksė, opened-vials (nauji neigiamo/teigiamo pusės vieneto, sveiko vieneto, senos trupmenos ir ml korekcijos scenarijai), invoice-stock-review. GitHub CI/gyvi bandymai dar reikalingi. Teisinių reikalavimų redakcija šiame techniniame etape netikrinta.
Papildomai sutarta dėl galiojimo: pasibaigus gamintojo terminui ar atskiro atidaryto flakono terminui, laikyti fizinį kiekį matomą, tačiau blokuoti panaudojimui; bendrame pasibaigusių likučių sąraše patvirtinti faktinį nurašymą (tik atitinkamo flakono likutis arba visa pasibaigusi partija), data, priežastis, serija, atsakingas asmuo; narkotiniams išlaikyti specialią apskaitą ir rezervacijų kontrolę. Bendras partijų nurašymas dar neįgyvendintas; atskirų pradėtų flakonų nurašymo pagrindas yra.


2026-12-27 – Viena sandėlio kiekių normalizavimo grandinė (bandomoji šaka)
Naudotojas patikslino, kad esami duomenys bandomieji ir galės būti įkelti iš naujo; prioritetas – tvarkingas kodas nuo užpajamavimo, be dubliuojamų konversijų. Pašalintas senas nesaugus „Paversti vnt → ml/g“ mygtukas ir jo handleris, kuris keitė tik partijas, bet ne žurnalo judėjimus. Naujus kiekius normalizuojame vienoje sąskaitų importo grandinėje. Pridėta matavimo vienetų ir koeficiento patikra (ml/g ×1, l/kg ×1000, atitinkama bazinė dimensija); aiškūs tablečių/švirkštų sąskaitos vienetai lieka vnt ir be N žymos. Esamų duomenų nepakeista, neperrašyta ir neištrinta; senų jau nesuderintų duomenų migracija nėra atliekama, naudotojas vėliau galės atskirai nuspręsti dėl švaraus pakartotinio importo. Vietoje praėjo 7 Node testų rinkiniai ir JS sintaksė, įskaitant kg/g, l/ml, N24/N270, tiesiogiai nurodytas tabletes/švirkštus, nesuderinamų dimensijų/koeficientų blokavimą ir senos funkcijos pašalinimą. Dar reikia GitHub CI, tikros sąskaitos ir naršyklės bandymų. Teisinės taisyklės šios techninės pataisos metu nepakeistos ir netikrintos. Toliau – bendras pasibaigusios partijos nurašymas ir atskirų kontrolės požymių redagavimas.


2026-12-27 – Galiojimo perspėjimai ir visos įprastos pasibaigusios partijos nurašymas (bandomoji šaka)
Naudotojas suderino gamintojo galiojimo išankstinius perspėjimus: likus 30 kalendorinių dienų geltona, likus 14 d. oranžinė, pasibaigus raudona ir netinkama naudoti. Sandėlio data rodo likusias dienas, viršuje išskleidžiamas artėjančio galiojimo partijų sąrašas su laisvu nepradėtu kiekiu, surikiuotas pagal terminą. Galiojimo diena imtinai laikoma tinkama iki dienos pabaigos pagal esamą programos logiką; flakonų individualus terminas nepakeistas. Naujame vienos įprastos pasibaigusios partijos mygtuke nurašymas tik patvirtinus faktą, gydytoją, kiekį ir galiojimą; vienas nuostolio judėjimas, pažymimi pradėti flakonai ir neatidarytas likutis, apsauga nuo dvigubo nurašymo, nesuderintų duomenų ir rezervacijų. Bendroje sandėlio nurašymų istorijoje rodoma data, serija, priežastis, kiekis, asmuo. Kontroliuojami narkotiniai/psichotropiniai ir biocidai šiame etape nepatenka į bendrą naują veiksmą – jų atskirų žurnalų nurašymą ir teisinių reikalavimų atitiktį reikia patikrinti atskirai. Teisinės redakcijos šiame techniniame etape netikrintos. Vietoje 7 Node testų rinkiniai ir JS sintaksė praėjo, įskaitant 185 ml per visos partijos nurašymą (85 pradėta +100 neatidaryta), dvigubo nurašymo blokavimą, 30/14/0 d. ribas. Reikia GitHub CI, tikros naršyklės ir duomenų bandymo. Pakeitimas nepaskelbtas pagrindinėje programoje.


2026-12-27 – Žurnalų audito prioritetai pagal dabar ir nuo 2027 m. taikomus reikalavimus (dar netaisyta)
Šaltiniai, tikrinta 2026-12-27: VMVT privati veterinarija – apskaita https://vmvt.lrv.lt/lt/veiklos-sritys/privati-veterinarija/privati-veterinarija-apskaita/ ; ataskaitos https://vmvt.lrv.lt/lt/veiklos-sritys/privati-veterinarija/privati-veterinarija-ataskaitos/ ; B1-457 https://www.e-tar.lt/portal/lt/legalAct/TAR.6BBBF9F95FF8 (galiojanti 2024-11-14 redakcija, detalų visų punktų palyginimą užbaigti); V-1099 https://www.e-tar.lt/portal/lt/legalAct/f358f2b1ed5211f1a00ce3714d8fe201 (įsigalioja 2027-01-01, V-753 pakeitimas); ES 2021/578 15 str. https://eur-lex.europa.eu/eli/reg_del/2021/578/oj (2027-06-30 valstybių narių duomenų teikimo etapas, papildomos rūšys).
- VMVT nurodo gydomų gyvūnų, bendrą veterinarinių vaistų ir biocidų apskaitą bei elektroninių mėnesio žurnalų išsaugojimą PDF atskiroje byloje. Kode spausdinimas yra; automatinio mėnesinio PDF archyvo, išsaugojimo ir faktinio duomenų neprarandamumo šiame audite nepatvirtinta. Reikia eksportų tikrinimo pagal oficialius priedus ir saugojimo terminus.
- V-1099: atskirti žmonėms skirtus ir registruotus veterinarinius kontroliuojamus vaistus; VET žyma atitinkamuose II sąrašo žurnalo lapuose ir ketvirtinėje ataskaitoje; atskirti farmacinę formą ir stiprumą. Nauja ataskaita turi atskirus išduoto gydyti ir nurašyto kiekio laukus ir pakuočių vienetus. Kode narkotikų suvestinė grupuoja pagal med_key, ne visada atskiria vienetus/sandėlį; faktinį likutį klaidingai iš anksto prilygina apskaitiniam, o korekcijos bendrai. Pataisyti po tikslaus formų palyginimo. Atskirai patikrinti III sąrašo psichotropinių tvarką ir VET/žmonėms skirtų vaistų identifikavimą; nevadinti visos programos atitikties patvirtinta.
- VMVT antimikrobinių ataskaitos atskiros eilutės pagal preparatą, pakuotę, gyvūno rūšį, kategoriją, vystymosi etapą. Dabartinis js/annual-report.js grupuoja pagal medKey/owner/unit, skirtingų rūšių kiekius sudeda į vieną eilutę, rodo rūšių sąrašą; atskirai nepateikiama skirta/naudota. CSV aiškiai juodraštis. Sutvarkyti oficialią metinę formą, 2027 ES duomenų etapui papildomas rūšis (avys/ožkos, arkliai, kiti paukščiai, maistui auginami triušiai, atitinkamos žuvys ir kt.) ir patikrinti nacionalinį pateikimo terminą/formą konkretiems metams. ES 2027-06-30 data skirta valstybėms, ne tiesioginis individualaus veterinaro terminas.
- Biocidų nuostolis mažina likutį, tačiau bioRows ekrane/spausdinime nepateikia atskiro nuostolio įrašo; patikrinti atskirą atsekamą korekciją. Bendro vaistų žurnalo pasikartojantys tos pačios partijos gavimai rodo visos partijos mėnesio sumą kiekvienoje eilutėje; testuoti išvedimą nedubliuojant sumų.
Šiame etape atlikta dalinė statinė kodo ir teisės aktų šaltinių peržiūra; ne sertifikuota atitikties patikra, ne visi priedai atverti. Kodo bei duomenų keitimų nėra. Pataisas atlikti mažais etapais po klasifikavimo, su testais.

2026-12-27 – Naudotojo patikslinimas dėl 2027 reikalavimų
Programos tikslinė versija – nuo 2027 m. taikomi reikalavimai, įskaitant ankstesnius teisės aktus ir formas, kurie 2027 m. lieka galioti. Nekurti dviejų lygiagrečių 2026/2027 sąsajų, pasenusių formų ar papildomo suderinamumo kodo vien dėl bandomųjų duomenų. Atskirti naują redakciją nuo tebegaliojančių prievolių, nenaikinti duomenų ar istorijos automatiškai; jei kada reikės pateikti ankstesnio laikotarpio oficialią ataskaitą, atskirai nuspręsti dėl archyvinės formos. Programos ir testų specifikaciją atnaujinti pagal tikslinę 2027 m. redakciją; išsaugoti atsarginę kodo kopiją prieš kiekvieną publikavimą.

2026-12-27 – narkotinių vaistų ataskaitos juodraščio pataisymas (bandomoji šaka):
- Apskaitinis likutis skaičiuojamas iš judėjimų ir ataskaitoje neredaguojamas. Faktinis inventorizacijos likutis įvedamas atskirai, automatiškai nekopijuojamas; neįvestas spausdinant žymimas „Nepatikrinta“. Nulis yra galimas faktinis likutis.
- Aštuoni vietiniai testų rinkiniai praėjo. Oficialios 2027 m. formos, VET žyma ir kiti patikros plano punktai dar nebaigti. Bandomieji apskaitos duomenys nekeisti.

2026-12-27 – narkotinių vaistų apskaitos grupavimas: žurnalas ir suvestinė naudoja bendrą grupavimo funkciją pagal kortelės tapatybę, įraše užfiksuotą pavadinimą, žinomą farmacinę formą ir matavimo vienetą. Įtraukiamos korekcijos ir nuostoliai, nekeičiami sandėlio įrašai. 9 vietiniai testų rinkiniai praėjo. Dar reikia išsaugoti patvirtintus stiprumo ir formos duomenis kaip nekintamus partijos duomenis, patvirtinti VET kilmę bei oficialias 2027 m. formas; iš nežinomų duomenų nedaryti spėjimų.

2026-12-27 – naujai užpajamuotų narkotinių partijų tapatybės fiksavimas: išsaugomas pavadinimas, žinoma farmacinė forma, pavadinime atpažintas stiprumas, patvirtinto VMVT atitikmens registracijos duomenys ir VET požymis. Naujas įrašas neapjungiamas su senos struktūros partija; katalogo pakeitimai neperrašo naujai užfiksuotos tapatybės. Rankiniam atitikmeniui kilmė lieka nežinoma, VET automatiškai nepriskiriama. Vietiniai testai praėjo; dar reikia patikrinti oficialias 2027 m. formas, rankiniu būdu patvirtinamą kilmę bei trūkstamų duomenų įvedimą. Esami bandomieji duomenys nekeisti.

2026-12-27 – ketvirtinės narkotinių apyvartos suvestinės paruošimas: eilutės atskirtos pagal žinomą sandėlio pakuotę (įskaitant vidinės talpyklos duomenis, kai žinomi), pradiniai ir galutiniai likučiai skaičiuojami kiekvienai pakuotės grupei iš judėjimų; mėnesinis sutikrinimas nepakeistas. 9 vietiniai testų rinkiniai praėjo. V-1099 2 priedo oficiali pakuotės ir dozuočių interpretacija, ypač daugiadoziams flakonams, dar turi būti patvirtinta; negalima automatiškai prilyginti ml dozuotėms. Suvestinė aiškiai lieka juodraštis. Šaltinis: https://www.e-tar.lt/portal/lt/legalAct/f358f2b1ed5211f1a00ce3714d8fe201 . Sandėlio kiekiai ir bandomieji duomenys nekeisti.


2026-12-27 – Teisinė bazė 2027 m. ir PR #10 (atnaujinta pagal skyrių „Pirmiausia perskaityk“)
- PR #10 (narkotikų apskaitinis ir faktinis likutis, grupavimas pagal pakuotę, partijos tapatybė) sujungtas į main. Naujas failas 2027_atitikties_registras.md – aktų ir programos pataisų sąrašas su patikros būsenomis.
- Pagal pateiktą B1-457 suvestinę nuo 2024-11-14 (teisine_baze/B1-457_suvestine_2024-11-14.docx) patikrinta: metinė antimikrobinių ataskaita (6 priedas, xlsx) teikiama iki kiekvienų metų vasario 1 d.; 48.2 p. už 2026–2028 m. privalomos papildomos rūšys (antys/žąsys, avys, ožkos, pelekinės žuvys, arkliai, maistiniai triušiai), nuo 2029 m. – šunys, katės, kailiniai gyvūnai. 6 priedo 3 stulpelis „paskirta“ (pagal receptą) ir 4 „sunaudota“ (įskaitant tęstiniam gydymui perduotą, apskaitytą teikėjo žurnale) – skirtingi dalykai. Kompiuteriniai mėnesio žurnalai saugomi PDF byloje; vaistų žurnalas ≥ 5 m., kiti ≥ 3 m. Psichotropiniai – vaistų žurnale, narkotiniai – atskirame pagal V-753. Smulkiau: Funkciju_ir_teises_aktu_aprasymas.md.
- Nepatikrinta: ar yra naujesnė B1-457 redakcija; V-753 su V-1099, B1-119 ir oficialus XLSX šablonas (e-tar.lt ir vmvt.lrv.lt iš kūrimo aplinkos grąžina 403).
- Artimiausia: metinė ataskaita (terminas 2027-02-01): eilutės pagal preparatą, pakuotę, rūšį, kategoriją, vystymosi etapą; atskiri „paskirta“ ir „sunaudota“; antimikrobinės medžiagos pavadinimas pagal lapelį; xlsx. Po to – narkotikų VET žyma ir oficialios formos po V-1099 teksto gavimo.
- Kodas šiame įraše nekeistas; testų nepaleista iš naujo, išskyrus anksčiau pažymėtus 5 nepraėjusius (3 dėl aplinkos, 2 neištirti).


2026-12-27 – V-1099 projekto failas perskaitytas (kodas nekeistas)
- teisine_baze/ aplanke išsaugotas V-753 pakeitimo (V-1099) projekto failas. Įsigaliojimas jame 2027-03-01 (ankstesnis užrašas 2027-01-01) – patikrinti TAR.
- 1 priedas (narkotikų žurnalas): 11 skilčių kaip dabartiniame kode, bet su žyma „VET“, vienetu „dozuotė“, atskiru lapu pagal pavadinimą + formą + stiprumą. 2 priedas (ketvirčio apyvarta VVKT): atskiri stulpeliai gauta iš vaistinių / iš didmenininkų, išduota gydyti, nurašyta; kiekiai išorinėmis pakuotėmis. Veterinariniuose receptuose narkotinių išrašyti draudžiama.
- Nepatikrinta: galutinis TAR tekstas, V-753 III–IV skyriai, ml → dozuočių ir pakuočių konvertavimas daugiadoziams flakonams.

2026-12-27 – papildomi teisės aktų failai (kodas nekeistas)
- Pateikti ir perskaityti: B1-200 (B1-119) receptų/paraiškų taisyklės, B1-201 (B1-35), B1-562 (vet. medicininės atliekos), V-854. Failai: teisine_baze/. Išvados: Funkciju_ir_teises_aktu_aprasymas.md, 2027_atitikties_registras.md.
- Svarbiausia: narkotikų ketvirčio ataskaita iki kito mėnesio 15 d. (V-854 17 p.); psichotropikai pagal paraišką į žurnalą tą pačią dieną; pasibaigę vaistai – atliekos 18 02 07/08, nurašymas ≠ perdavimas ≠ sunaikinimas; paraiška tik to laikytojo, kurio darbuotojas gydytojas ją išrašė.
- Nepatikrinta: 5 vs 10 d. recepto/paraiškos galiojimo sąlyga, V-1099 galutinis tekstas (įsigaliojimas 2027-01-01 ar 03-01), V-753 suvestinė, 6 priedo XLSX.

2026-12-27 – Sprendimas: kuriant paraiškų importą kol kas taikyti 10 kalendorinių dienų galiojimą (5 d. sąlyga nepatikrinta).

2026-12-27 – Patikslinimas: paraiškos galiojimas (5 ar 10 d.) surašytas pačioje įkeliamoje paraiškoje – importuojant imti iš dokumento, nespėti; dienų skaičiavimas nepatikrintas.

2026-12-27 – metinės antimikrobinių ataskaitos 1 etapas (sujungta į main, kopija backup-before-annual-report-stage1-20261227)
- Atnaujinti js/annual-report.js ir vetas3.html pagal B1-457 46–48 p. ir 6 priedą: atskiros eilutės pagal preparatą/reg. Nr., pakuotę, gyvūno rūšį/kategoriją/etapą (įsk. 2026–2028 m. 48.2 rūšis: antys/žąsys, avys, ožkos, pelekinės žuvys, arkliai, maistiniai triušiai), atskiri 3 („paskirta“) ir 4 („sunaudota“) stulpeliai, 6 st. veiklioji medžiaga iš lapelio, sandėlio filtras ir vietinis .xlsx eksportas.
- Testai: tests/annual-report.test.cjs PASS, tests/drug-classification.test.cjs PASS, .xlsx ZIP/CRC/XML OK; 32/37 visų testų PASS (5 ankstesni nesusiję gedimai).
- Dar liko (2 etapas): gydymo formos kategorijos / recepto laukai, teikėjo rekvizitai nustatymuose, palyginimas su oficialia VMVT .xlsx forma (nepatikrinta).

2026-12-27 – metinės antimikrobinių ataskaitos 2 etapas (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-metines-ataskaitos-2-etapa)
- Pridėti paslaugų teikėjo rekvizitai nustatymuose (įtraukiami į kopijas ir 6 priedo .xlsx/spausdinimo antraštę), gyvūno kategorijos/etapo pasirinkimas bei tęstinio perdavimo žyma gydymuose (su B1-457 43.9 p. apsauga nuo narkotikų ir „tik vet. gydytojui“ perdavimo), receptinių paskyrimų (3 st., be nurašymo iš sandėlio) įvedimas ataskaitos kortelėje.
- Testai: annual-report, drug-classification, vial-treatment-integration, auto-backup, cloud-backup-first PASS; visa rinktinė 32/37 PASS.
- Nepatikrinta: oficialus VMVT .xlsx šablonas.

2026-12-27 – klasifikavimo pertvarkymo 2B etapas (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-klasifikavimo-2b)
- Kortelėje įdiegti 3 pagrindiniai receptiškumo statusai (receptinis, nereceptinis, netaikoma + nenustatyta) ir 3 atskirai redaguojami požymiai (tik veterinarijos gydytojui, narkotinis II sąr., psichotropinis III sąr.) su prieštarų tikrinimu ir originalaus VMVT teksto išsaugojimu. Esami 6 filtrai, istoriniai judėjimai ir papildų atskyrimas nuo biocidų išsaugoti.
- Testai: JS sintaksė OK, control-classification, drug-classification, annual-report PASS; visa rinktinė 32/37 PASS.
- Liko: gyvas naršyklės bandymas ir sąskaitų importo peržiūros suvienodinimas (3 etapas).

2026-12-27 – biocidų nuostolio ir vaistų žurnalo sumų pataisos (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-zurnalu-pataisas)
- Biocidų žurnale ir PDF rodomi atskiri nuostolio (nuostolis) ir korekcijos (korekcija) įrašai su priežastimi, kiekiu ir likučiu.
- Vaistų žurnaluose (ekrane ir PDF spausdinime) pasikartojantys tos pačios partijos gavimai nebedubliuoja mėnesio/laikotarpio sunaudojimo sumos; perkeltoms partijoms kelių mėn. PDF skaičiuojamas viso laikotarpio sunaudojimas.
- Testai: JS sintaksė OK, tests/medicine-ledgers-integrity.test.cjs PASS, visa rinktinė 33/38 PASS.

2026-12-27 – narkotikų ir psichotropikų 1 etapas pagal V-854 / V-1099 (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-narkotiku-v1099)
- Pridėtas V-854 17 p. terminas (iki kito mėn. 15 d., vvkt@vvkt.lt ir info@vmvt.lt) ir 13/14 p. tos pačios dienos priminimai (narkotikų nurašymai ir psichotropikų gavimas).
- 1 priedo žurnalo antraštėje ir naujame PDF spausdinime rodoma VET žyma (tik patvirtintai kilmei), stiprumas, forma ir dozuočių pastaba. 2 priedo ketvirčio juodraštyje atskirti gavimai iš vaistinių / didmenininkų, išduotas gydyti kiekis ir nurašytas kiekis.
- Testai: JS sintaksė OK, narc-v854-v1099, narc-accounting-groups, narc-report-factual PASS; visa rinktinė 34/39 PASS.
- Nepatikrinta: galutinis V-1099 TAR tekstas, V-753 III–IV skyriai, ml → dozuočių ir išorinių pakuočių konversija.

2026-12-27 – klasifikavimo pertvarkymo 3 etapas: sąskaitų importo peržiūra (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-klasifikavimo-3)
- Sąskaitų importo VMVT pasiūlyme, kontrolės požymių patikslinime ir rankinėje klasifikacijoje įdiegti 3 receptiškumo statusai (receptinis, nereceptinis, netaikoma) ir 3 atskiri požymiai (tik veterinarijos gydytojui, narkotinis II sąr., psichotropinis III sąr.) su prieštarų tikrinimu ir nepakeisto VMVT teksto (registryLegal) bei anksčiau patvirtintų požymių išsaugojimu. Išlaikytas vieno žingsnio patvirtinimas, 6 filtrai ir papildų atskyrimas nuo biocidų.
- Testai: JS sintaksė OK, tests/invoice-classification-stage3.test.cjs PASS, visi ankstesni sąskaitų ir klasifikavimo testai PASS; visa rinktinė 35/40 PASS (5 ankstesni nesusiję gedimai).
- Liko: gyvas naršyklės bandymas.

2026-12-27 – pasibaigę vaistai ir medicininės atliekos pagal VMVT B1-562 (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-b1562-atliekas)
- Pridėtas VMVT B1-562 medicininių atliekų žurnalas (js/medical-waste.js), atskiriantis 3 žingsnius: 1) nurašymas sandėlyje (laukiama perdavimo), 2) perdavimas atliekų tvarkytojui (kodas 18 02 07 / 18 02 08 ir kt., svoris kg, dokumento Nr. ir data), 3) sunaikinimas (patvirtintas sunaikinimo aktu).
- Pridėti atskiri pasibaigusių partijų nurašymai biocidams, psichotropikams (III sąr.) ir narkotikams (II sąr., tik kai nėra laukiančių rezervacijų, išsaugant V-1099 grupavimą), laikino laikymo ribų (6 mėn. / 1 m.) įspėjimai, kitų atliekų įvedimas ir spausdinamas B1-562 42 p. žurnalas.
- Testai: JS sintaksė OK, tests/medical-waste-b1562.test.cjs PASS, visa rinktinė 36/41 PASS (5 ankstesni nesusiję gedimai).
- Liko: gyvas naršyklės bandymas.

2026-12-27 – VVAIS paraiškų importas ir sutikrinimas su sąskaitomis (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-vvais-paraiskas)
- Pridėtas VVAIS paraiškų importas (js/paraiskos.js) su vietiniu PDF/OCR skaitymu be DI (invoice-reader.html automatiškai atpažįsta paslinktą VVAIS PDF šriftą), paraiškos galiojimo (5 ar 10 d.) skaitymu tik iš dokumento (nespėjant) ir 1:N / N:1 susiejimu su tiekėjo sąskaitomis pagal pirmines pakuotes.
- Paraiška niekada neprideda likučių į sandėlį (užpajamuojama vieną kartą iš sąskaitos), neleidžia viršyti faktiškai išduoto kiekio ir blokuoja susietos paraiškos trynimą. Realus PDF į GitHub neįkeltas.
- Testai: JS sintaksė OK, tests/vvais-paraiska.test.cjs PASS, visa rinktinė 37/42 PASS (5 ankstesni nesusiję gedimai).
- Liko: gyvas naršyklės bandymas ir dienų skaičiavimo taisyklės patikra.

2026-12-27 – mėnesinių PDF žurnalų archyvo kontrolė ir testų sutvarkymas (sujungta į main, atsarginė šaka backup-main-2026-12-27-pries-menesini-archyva)
- Pridėta mėnesinių PDF žurnalų archyvo ir saugojimo kontrolė (js/monthly-archive.js) visiems 5 žurnalams (gydomų gyvūnų 3 m., vaistų 5 m., biocidų 3 m., medicininių atliekų 5 m., narkotinių 5 m.) pagal B1-457 4 priedo 3–4 p. ir B1-562 43 p.
- Kiekvienam mėnesiui ir žurnalui skaičiuojamas duomenų kontrolinis kodas; jei po PDF išsaugojimo to mėnesio įrašai pakeičiami, programa iškart perspėja, kad PDF reikia perspausdinti. Pridėtas spausdinamas mėnesio bylos aprašas ir priminimo juosta.
- Pataisyti 2 pasenę testai (catalog-withdrawal-assist, r2-storage-checks), o gyvas data.gov.lt testas (vmvt-open-registry-live) pažymėtas kaip rankinis (LIVE_VMVT_TEST=1 / workflow_dispatch).
- Testai: JS sintaksė OK, 42/43 PASS. `invoice-vmvt-browser` praėjo įdiegus Chromium. `invoice-reader-browser` paliktas kaip aplinkos/CDN priklausomybė, nes testas negavo `pdfjs-dist@4.10.38` iš jsDelivr. Visi 9 2027 m. registro punktai sujungti į main.






NAUJAUSIA DARBO BŪSENA

Preparatų kortelės: VMVT rekvizitai pirmiausia išsaugomi pasirinktoje kortelėje, tada atidaromas to paties preparato EMA PDF. Nuskaitytus duomenis reikia peržiūrėti ir išsaugoti paspaudus „Išsaugoti preparato kortelę“; EMA PDF į R2 keliauja šiuo žingsniu. Po sėkmingo išsaugojimo eilė pereina prie kito preparato. Ranka įkeltas preparato PDF iškart matomas kortelėje. Varnelė „Lentelėje rodyti tik galvijų išlaukas“ filtruoja lentelės vaizdą; DI pasiūlymai išsaugo ir kitų rūšių duomenis.

VVAIS paraiškos: iš nustatymų paimami veterinaro rekvizitai, iš ūkio ir tiekėjo kortelių – gavėjo ir tiekėjo duomenys. Nuskaityti laukai peržiūrimi prieš išsaugojimą. Užpajamavimo žurnale rodomos susietos paraiškos ir yra nesusietų sąskaitų filtras. Paraiškos atskirai nepildo sandėlio. Sąskaitų failų R2 archyvas ir datų ZIP eksportas yra atskira funkcija nuo preparatų PDF ir nuo paslėpto seno VMVT ZIP paketo.

Kitas darbas: pertvarkyti DI išlaukų pasiūlymus ir jų peržiūrą; po to atskirai projektuoti gydymo žurnalo laukų pasiūlymus pagal preparato kortelę. Išsamus perdavimas ir patikrų ribos – kontekstas.md.

2026-12-29 – balso vedlys po visus 26 gydymo laukus (sujungta į main, atsarginė šaka backup-main-2026-12-29-pries-balso-laukus)
- Prie esamo atjungiamo balso skydelio (#t-voice-panel / js/voice-input.js) prijungtas vietinis balso vedlys (js/voice-treatment.js, saugi sąsaja js/treatments.js, paryškinimas css/app.css), veikiantis be išorinio DI (naršyklės lt-LT balsas + įgarsinimas + komandų laukelis).
- Leidžia judėti per visus 26 gydymo laukus (įsk. būklę, komentarą, temperatūrą, tešmens ketvirčius, kurso paros/kartai pasirinkimą, baigtį) arba 12 pagrindinių greituoju režimu; palaiko „toliau“, „atgal“, „pakartok“, „perskaityk viską“, „išvalyk“, „pridėti vaistą“, „pridėti gyvulį ...“, peršokimą į bet kurį lauką, lietuvišką fonetinę realių sandėlio partijų paiešką ir žymėjimą „🎤 Balsu“ juodraščiuose.
- Nurašymas vyksta tik atidarius peržiūrą ir paspaudus mygtuką arba pasakius tikslią frazę „patvirtinu ir nurašau“ (narkotikų atskira eilė išlaikyta).
- Testai: JS sintaksė OK, tests/voice-input.test.cjs PASS, tests/voice-treatment.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS (likę 4 – Playwright naršyklės testai). Liko gyvas bandymas telefone.

2026-12-29 – balso vedlio tempo, trumpų frazių ir stabilaus mikrofono pataisa (sujungta į main, atsarginė šaka backup-main-2026-12-29-pries-balso-tempo-pataisa)
- Pagal gyvą bandymą telefone išjungtas automatinis šuolis į kitą lauką (liko pasirenkama varnelė „Auto-toliau“): vedlys lieka laukelyje ir papildo sakinį iki komandos „toliau“ (arba „... toliau“ vienu įkvėpimu).
- Visi 26 raginimai sutrumpinti iki 1–3 žodžių be pavyzdžių; įjungtas nepertraukiamas klausymasis (continuous = true) su no-speech toleravimu ir Android TTS saugikliu, kad mikrofonas nebebūtų nuolat atjunginėjamas.
- Testai: JS sintaksė OK, 54/54 ne-naršyklės Node testai PASS.

2026-12-29 – gydymų juodraščių patvirtinimo saugiklis „tikrai taip“ (sujungta į main, atsarginė šaka backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu)
- Paspaudus „Patvirtinti žurnalui iki datos“ arba „Patvirtinti pažymėtus“, atsidaro patvirtinimo laukelis, kuriame prieš suteikiant VMVT numerius reikia įrašyti „tikrai taip“ ir paspausti „Patvirtinti galutinai“.
- Testai: JS sintaksė OK, tests/treatment-stage1.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS.

2026-12-29 – balso vedlio tešmens ketvirčių rinkimas skaičiais 1–4 (sujungta į main, atsarginė šaka backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu)
- Tešmens ketvirčių žingsnyje pridėtas rinkimas skaičiais pagal esamą tvarką nuo priekinio kairio: 1 = KP (kairys priekinis), 2 = DP (dešinys priekinis), 3 = KU (kairys užpakalinis), 4 = DU (dešinys užpakalinis).
- Atpažįstama „vienas, du“, „vienas trys“, „pirmas ir ketvirtas“, „13“, „1234“, sujungiami per pauzes pasakyti ketvirčiai (pvz., „1“, tada „3“ -> KP, KU), o lietuviškas „du“ visada reiškia 2 (DP), ne DU.
- Testai: JS sintaksė OK, tests/voice-treatment.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS.

2026-12-29 – balso vedlio 5 skaitmenys nuo galo, „visas numeris“ ir keli gyvūnai (sujungta į main, atsarginė šaka backup-main-2026-12-29-pries-juodrasciu-ir-balso-pataisu)
- Vedlys pagal nutylėjimą sako tik 5 paskutinius gyvulio numerio skaitmenis (po vieną skaitmenį, kad išliktų priekiniai nuliai; formoje lieka pilnas LT numeris).
- Pridėta komanda „visas numeris“ pilnam numeriui perskaityti (veikia ir pasirenkant iš kelių panašių gyvulių).
- Keli gyvūnai į bendrą gydymą įvedami viena fraze („4567 ir 8910“), per „pridėti gyvulį [Nr.]“ / „pridėk [Nr.]“ arba pasakius „pridėti gyvulį“ ir tada numerį.
- Testai: JS sintaksė OK, tests/voice-treatment.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS.

2026-12-29 – žodžiais diktuotų skaičių vertimas į skaitmenis (vedlys + diktafonas) ir apsauga nuo gyvulių ištrynimo (sujungta į main, atsarginė šaka backup-main-2026-12-30-pries-skaiciu-ir-dar-apsaugos)
- Abiejuose balso moduliuose (js/voice-treatment.js ir js/voice-input.js) žodžiais užrašyti skaičiai paverčiami skaitmenimis („penki penki“ -> 55, „penkiasdešimt penki šeši septyni“ -> 5567, „39 kablelis aštuoni“ -> 39,8, „penkiolika ml“ -> 15 ml).
- Vedlyje vienas žodis „dar“ su pauze nebeištrina sąrašo, o jau pridėti gyvuliai niekada neištrinami naujo numerio ar pašalinio žodžio be skaitmenų (pridėtos komandos „nuimk paskutinį“ ir „pakeisk [Nr.]“).
- Testai: JS sintaksė OK, tests/voice-treatment.test.cjs PASS, tests/voice-input.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS.

2026-12-30 – balso vedlio grupinio gydymo (kelių gyvūnų) atpažinimo pataisa (bandomoji šaka fix-multi-animal-voice, dar nesujungta į main)
- Įvedus kelis gyvūnus vedlys dabar atpažįsta daugiskaitos būkles ir baigtis (pvz. „kliniškai sveiki“, „klinikiškai sveiki“, „patenkinami“, „atlikti“, „gydomi“) ir parenka tikrąją grupės parinktį „Kliniškai sveiki“.
- Grupiniam gydymui automatiškai praleidžiamas paslėptas temperatūros laukas, o pasakyti tešmens ketvirčiai priskiriami visiems pasirinktiems gyvūnams.
- Testai: JS sintaksė OK, tests/voice-treatment.test.cjs PASS, 54/54 ne-naršyklės Node testai PASS. Laukia Vyto patvirtinimo sujungti į main.







