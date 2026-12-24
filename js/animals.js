"use strict";
/* =====================================================================
   GYVULIAI (Word ataskaita)
   ===================================================================== */
function loadJSZip(){
  if(window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise((res,rej)=>{
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload=()=>window.JSZip?res(window.JSZip):rej(new Error("Nepavyko užkrauti Word skaitytuvo."));
    s.onerror=()=>rej(new Error("Nepavyko pasiekti Word skaitytuvo (patikrink interneto ryšį)."));
    document.head.appendChild(s);
  });
}
const COLS = {"eil nr":"row_no","rūšis":"species","numeris":"number","vardas":"name","lytis":"sex","veislė":"breed","gimimo data":"birth_date","amžius":"age_months_in_report","paso serija numeris":"passport"};
const HEAD_LABELS = ["laikytojas","valda","banda","asmens/įmonės kodas","tipas","rūšis","laikytojo adresas","įregistravimo data išregistravimo data","bandos adresas"];
function cellText(tc){ const out=[]; for(const p of tc.getElementsByTagNameNS(W,"p")) out.push([...p.getElementsByTagNameNS(W,"t")].map(t=>t.textContent).join("")); return norm(out.join(" ")); }
function rowsOf(tbl){ return [...tbl.childNodes].filter(n=>n.localName==="tr").map(tr=>[...tr.childNodes].filter(n=>n.localName==="tc").map(cellText)); }
async function parseDocx(file){
  const Zip = await loadJSZip();
  const zip = await Zip.loadAsync(await file.arrayBuffer());
  const f = zip.file("word/document.xml"); if(!f) throw new Error("Tai nepanašu į Word (.docx) failą.");
  const doc = new DOMParser().parseFromString(await f.async("string"),"application/xml");
  const tables = [...doc.getElementsByTagNameNS(W,"tbl")].map(rowsOf);
  let animalsT=null, hdrIdx=-1;
  for(const t of tables){ const i=t.findIndex(r=>{const k=r.map(key);return k.includes("numeris")&&k.includes("gimimo data");}); if(i>=0){animalsT=t;hdrIdx=i;break;} }
  if(!animalsT) throw new Error("Faile neradau gyvulių lentelės (su stulpeliais „Numeris“ ir „Gimimo data“).");
  const headers=animalsT[hdrIdx].map(key);
  const fields=headers.map((h,i)=>COLS[h]||("extra:"+(animalsT[hdrIdx][i]||("stulpelis "+(i+1)))));
  const animals=[];
  for(const r of animalsT.slice(hdrIdx+1)){
    if(!/^\d+$/.test(r[0]||"")) continue;
    const a={extra:{}};
    fields.forEach((f,i)=>{const v=norm(r[i]); if(f.startsWith("extra:")){if(v)a.extra[f.slice(6)]=v;} else a[f]=v;});
    animals.push(a);
  }
  const header={}; let reportDate="";
  for(const t of tables){
    for(const r of t) for(let i=0;i<r.length-1;i++){const k=key(r[i]); if(HEAD_LABELS.includes(k)&&!(k in header)) header[k]=r[i+1];}
    if(t.length===1&&t[0].length===1&&/^\d{4}-\d{2}-\d{2}$/.test(t[0][0])) reportDate=t[0][0];
  }
  return {animals,header,reportDate};
}
function ageMonths(birth){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birth||""); if(!m) return "";
  const b=new Date(+m[1],+m[2]-1,+m[3]), n=new Date();
  const diffDays=(n.getTime()-b.getTime())/86400000;
  if(!Number.isFinite(diffDays) || diffDays<0) return "";
  const mo=Math.round((diffDays/30.4375)*10)/10;
  return String(mo);
}
const SHOW=[["number","Numeris"],["holder","Ūkis / Laikytojas"],["species","Rūšis"],["name","Vardas"],["sex","Lytis"],["breed","Veislė"],["birth_date","Gimimo data"],["_age","Amžius (mėn.)"],["passport","Paso serija ir Nr."]];
function fillTable(tbl,rows,flag){
  tbl.textContent=""; const thead=el("thead"),hr=el("tr");
  SHOW.forEach(([,h])=>hr.appendChild(el("th",h))); thead.appendChild(hr); tbl.appendChild(thead);
  const tb=el("tbody");
  for(const a of rows){ const tr=el("tr"); const c=flag?flag(a):""; if(c) tr.className=c;
    SHOW.forEach(([k])=>tr.appendChild(el("td",k==="_age"?ageMonths(a.birth_date):(a[k]||"")))); tb.appendChild(tr); }
  tbl.appendChild(tb);
}
let current=null;
$("file").onchange = async e=>{
  const f=e.target.files[0]; if(!f) return;
  $("fname").textContent=f.name; $("msgs").textContent=""; $("preview").classList.add("hidden"); current=null;
  try{
    const r=await parseDocx(f); r.fileName=f.name; current=r;
    const withNum=r.animals.filter(a=>a.number), seen={}, dups=new Set();
    withNum.forEach(a=>{ if(seen[a.number]) dups.add(a.number); seen[a.number]=1; });
    const noNum=r.animals.filter(a=>!a.number);
    $("head").textContent="";
    const lab={"laikytojas":"Laikytojas","valda":"Valda","banda":"Banda","asmens/įmonės kodas":"Asmens / įmonės kodas","tipas":"Tipas","rūšis":"Rūšis","laikytojo adresas":"Laikytojo adresas","įregistravimo data išregistravimo data":"Įregistravimo data","bandos adresas":"Bandos adresas"};
    for(const k of Object.keys(lab)) if(r.header[k]!==undefined){ const d=el("div"); d.appendChild(el("span",lab[k],"mut")); d.appendChild(document.createTextNode(r.header[k]||"–")); $("head").appendChild(d); }
    if(r.reportDate){ const d=el("div"); d.appendChild(el("span","Ataskaitos data","mut")); d.appendChild(document.createTextNode(r.reportDate)); $("head").appendChild(d); }
    $("checks").textContent="";
    msg($("checks"),"ok",`Perskaityta gyvulių: ${r.animals.length}. Su numeriu: ${withNum.length}.`);
    if(noNum.length) msg($("checks"),"warn",`${noNum.length} gyvuliai be numerio (pažymėti geltonai). Jie nebus išsaugoti, nes numeris yra gyvulio atpažinimo raktas.`);
    if(dups.size) msg($("checks"),"err",`Pasikartojantys numeriai: ${[...dups].join(", ")}. Išsaugoma tik paskutinė eilutė su tuo numeriu.`);
    if(!r.animals.length) msg($("checks"),"err","Lentelę radau, bet gyvulių eilučių joje nėra.");
    const previewRows = r.animals.map(a=>({...a, holder: r.header["laikytojas"]||""}));
    fillTable($("ptable"),previewRows,a=>!a.number?"warn":(dups.has(a.number)?"bad":""));
    $("save").disabled=!withNum.length; $("saveinfo").textContent=""; $("preview").classList.remove("hidden");
  }catch(err){ msg($("msgs"),"err","Nepavyko perskaityti failo: "+err.message); }
};
$("save").onclick = ()=>{
  if(!current) return;
  const db=loadA(), now=new Date().toISOString(); let added=0,updated=0;
  const holder = current.header["laikytojas"] || "Ūkis";
  const holding = current.header["valda"] || "";
  const fid = makeFarmId(holder, holding);
  const herd={farm_id:fid,holder,holding,herd:current.header["banda"]||"",holder_code:current.header["asmens/įmonės kodas"]||"",holder_address:current.header["laikytojo adresas"]||"",herd_address:current.header["bandos adresas"]||""};
  db.farms[fid] = { id: fid, holder, holding, herd: herd.herd, holder_code: herd.holder_code, holder_address: herd.holder_address, herd_address: herd.herd_address };
  for(const a of current.animals){
    if(!a.number) continue;
    const aKey = fid + "::" + a.number;
    const old=db.animals[aKey];
    const rec={...a,...herd,source:"ataskaita: "+current.fileName,report_date:current.reportDate,first_seen_at:old?old.first_seen_at:now,last_seen_at:now};
    delete rec.row_no; db.animals[aKey]=rec; old?updated++:added++;
  }
  try{ persist(STORE_A,db); }catch(e){ msg($("msgs"),"err","Nepavyko išsaugoti: "+e.message); return; }
  $("saveinfo").textContent=`Išsaugota ūkiui „${holder}“. Nauji: ${added}, atnaujinti: ${updated}.`;
  syncFarmSelectors();
  renderA();
};
function renderA(){
  const db = loadA();
  const all=Object.values(db.animals), q=norm($("q").value).toLowerCase(), ff=$("afarm-filter").value;
  const rows=all.filter(a=>(!ff || a.farm_id===ff) && (!q||SHOW.some(([k])=>String(a[k]||"").toLowerCase().includes(q)))).sort((a,b)=>a.number.localeCompare(b.number));
  $("count").textContent=all.length?`(${rows.length} iš ${all.length})`:""; $("sempty").classList.toggle("hidden",rows.length>0); $("stable").classList.toggle("hidden",!rows.length);
  if(rows.length) fillTable($("stable"),rows);
}
$("q").oninput = renderA;
$("afarm-filter").onchange = renderA;

