"use strict";
/* =====================================================================
   VAISTAI (sąskaita -> peržiūra -> žurnalas ir likučiai)
   ===================================================================== */
const nk=s=>norm(s).toLowerCase().replace(/^\*+/,"").replace(/[^\p{L}\p{N}% ]+/gu," ").replace(/\s+/g," ").trim();
function parsePack(name){
  let m, last=null; const re=/(\d+(?:[.,]\d+)?)\s*(ml|l|g|kg)\b/gi;
  while((m=re.exec(name||""))) last=m;
  return last?{size:+last[1].replace(",","."),unit:last[2].toLowerCase()}:{size:"",unit:""};
}
const isoDate=v=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v||"")) return "";
  const d=new Date(v+"T00:00:00");
  const [y,m,day]=v.split("-").map(Number);
  return !isNaN(d.getTime())&&d.getFullYear()===y&&d.getMonth()+1===m&&d.getDate()===day?v:"";
};

/* --- 1. failas + užtamsinimas --- */
let inv={file:null,bitmap:null,rects:[],isPdf:false,mime:""};
const cv=$("cv"), ctx=cv.getContext("2d");
function redraw(extra){
  if(!inv.bitmap) return; ctx.drawImage(inv.bitmap,0,0,cv.width,cv.height); ctx.fillStyle="#000";
  for(const r of inv.rects) ctx.fillRect(r.x,r.y,r.w,r.h);
  if(extra){ ctx.fillStyle="rgba(0,0,0,.55)"; ctx.fillRect(extra.x,extra.y,extra.w,extra.h); }
}
$("inv").onchange = async e=>{
  const f=e.target.files[0]; if(!f) return;
  $("invname").textContent=f.name; $("invmsgs").textContent=""; $("review").classList.add("hidden");
  $("redwrap").classList.add("hidden"); $("pdfwrap").classList.add("hidden");
  inv={file:f,bitmap:null,rects:[],isPdf:/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name),mime:f.type};
  if(inv.isPdf){ $("pdfwrap").classList.remove("hidden"); return; }
  try{
    const bmp=await createImageBitmap(f); inv.bitmap=bmp;
    const k=Math.min(1,2000/Math.max(bmp.width,bmp.height)); cv.width=Math.round(bmp.width*k); cv.height=Math.round(bmp.height*k);
    redraw(); $("redwrap").classList.remove("hidden");
  }catch(err){ msg($("invmsgs"),"err","Nepavyko atidaryti paveikslo: "+err.message); }
};
let drag=null;
function pt(e){ const b=cv.getBoundingClientRect(); return {x:(e.clientX-b.left)*cv.width/b.width,y:(e.clientY-b.top)*cv.height/b.height}; }
cv.onpointerdown = e=>{ drag=pt(e); cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e=>{ if(!drag) return; const p=pt(e); redraw({x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)}); };
cv.onpointerup = e=>{ if(!drag) return; const p=pt(e); const r={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)}; drag=null; if(r.w>3&&r.h>3) inv.rects.push(r); redraw(); };
$("undo").onclick = ()=>{ inv.rects.pop(); redraw(); };

/* --- 2. skaitymas per DI --- */
const PROMPT = `Tai Lietuvos stambių gyvulių (galvijų) veterinarinių vaistų tiekėjo pardavimo sąskaita faktūra. Perskaityk ją ir grąžink TIK vieną JSON objektą, be jokio kito teksto ir be žymėjimo \`\`\`. Nieko nespėliok: jei reikšmės nematai arba nesi tikras dėl rūšies, palik "" arba null.
Schema:
{"supplier":"pardavėjo pavadinimas (jei užtamsintas, \\"\\")","supplier_company_code":"pardavėjo įmonės kodas, jei aiškiai matomas, kitu atveju \\"\\"","invoice_number":"sąskaitos numeris (jei nematyti, \\"\\")","invoice_date":"YYYY-MM-DD","totals":{"net":skaičius arba null,"vat":skaičius arba null,"gross":skaičius arba null},
"lines":[{"code":"tiekėjo prekės kodas","registry_number":"oficialus registracijos numeris tik jei aiškiai matomas, kitaip tuščias","name":"tik prekės pavadinimas BE serijos","serial":"serija arba partijos numeris, jei nėra \\"\\"","manufacture_date":"pagaminimo data YYYY-MM-DD arba null, jei nenurodyta","expiry":"YYYY-MM-DD arba null (jei data yra 3999 ar panaši užpildo data, null)","qty":skaičius,"unit":"matavimo vnt. kaip parašyta","unit_price":skaičius arba null,"line_net":"suma be PVM skaičius arba null","kind_guess":"viena iš tikslių rūšių arba \\"\\""}]}

Leidžiamos reikšmės laukui kind_guess (rašyk tiksliai taip, kaip nurodyta, arba palik ""):
- "antibiotikas": antimikrobiniai vaistai (pvz., amoksicilinas, penicilinas, ceftiofuras, enrofloksacinas, oksitetraciklinas, florfenikolis, tilozinas, linkomicinas, intramaminiai švirkštai su antibiotikais).
- "vakcina": vakcinos ir imuniniai serumai (pvz., Bovilis, Rispoval, Hiprabovis, Trichoben ir kt.).
- "psichotropinis": psichotropiniai vaistai (pvz., diazepamas, midazolamas, fenobarbitalis).
- "narkotinis": narkotiniai vaistai, kuriems reikalingas atskiras žurnalas (pvz., ketaminas, butorfanolis, fentanilis, metadonas).
- "hormoninis": reprodukcijos hormonai (pvz., prostaglandinas, dinoprostas, kloprostenolis, oksitocinas, gonadorelinas / GnRH, progesteronas, CIDR, PRID).
- "antiparazitinis (receptinis)": maistiniams galvijams skirti receptiniai vaistai nuo vidaus ir išorės parazitų (pvz., ivermektinas, doramektinas, eprinomektinas, moksidektinas, albendazolas, fenbendazolas, levamizolas, deltametrinas ir kt. su serija ir galiojimu).
- "receptinis": kiti receptiniai vaistai (pvz., ksilazinas / Xylazin / Sedaxylan, detomidinas; nesteroidiniai vaistai nuo uždegimo: meloksikamas, fluniksinas, ketoprofenas, karprofenas; kortikosteroidai: deksametazonas; kalcio, magnio, gliukozės infuziniai tirpalai, spasmolitikai).
- "antiparazitinis (nereceptinis)": nereceptiniai antiparazitiniai preparatai.
- "nereceptinis": nereceptiniai vaistai (paprasti tepalai tešmeniui, kamparo tepalas, purškalai žaizdoms be antibiotikų).
- "dezinfekcinis / biocidas": tvartų, įrangos dezinfekantai, tešmens mirkymo / plovimo priemonės prieš ir po melžimo (pvz., Virkon, Ecocid, jodo, chloro, pieno rūgšties tirpalai).
- "rodenticidas (nuo graužikų)": nuodai žiurkėms ir pelėms (jaukai, granulės, blokeliai, pastos).
- "insekticidas (nuo vabzdžių)": priemonės nuo musių, mašalų, uodų (masalai, purškalai tvartams).
- "papildas / mineralai": vitaminai, mikroelementai, selenas, kalcio boliusai, elektrolitai, mielių kultūros, pašarų papildai.
- "nagų priežiūra": nagų vonių tirpalai (vario sulfatas, cinko sulfatas, formalinas), nagų klijai, mediniai ar guminiai blokeliai, nagų tvarsčiai.
- "reprodukcija / sėklinimas": ilgosios rektalinės pirštinės, lubrikantai / geliai, sėklinimo pipetės, makšties aplikatoriai.
- "diagnostika / testai": mastito testai (CMT), ketonų ar šlapimo juostelės, greitieji veršelių viduriavimo testai, pieno inhibitorių testai, kraujo mėgintuvėliai.
- "ženklinimas": ausų įsagai, žymekliai, kreidelės, purškalai gyvuliams žymėti.
- "priemonė": vienkartinės ir darbo priemonės (švirkštai, adatos, vienkartinės pirštinės, tvarsčiai, vata, chirurginiai siūlai, skalpelio ašmenys).
- "įranga / instrumentas": daugkartiniai įrankiai (švirkštai-automatai, žnyplės, termometrai, zonduokliai, veršiavimosi virvės).

Taisyklės: qty, unit ir unit_price perrašyk tiksliai kaip sąskaitoje; jokių pakuočių, tūrio ar kainos perskaičiavimų nedaryk. Pavadinime išsaugok N24, N270 ir talpos žymas. Kai pavadinimas ir serija parašyti vienoje eilutėje (pvz. "NEATOX inj.tirp. 500ml || 012043"), atskirk juos. Pagaminimo datą nurodyk tik jei ji aiškiai parašyta dokumente; nesupainiok jos su galiojimo data. Skaičius rašyk su tašku. Kiekvieną sąskaitos eilutę išvardink atskirai, jokių eilučių nesujunk. Datas pakeisk į YYYY-MM-DD.`;

const GEMINI_KEYSTORE = "vet_gemini_key_v1";
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const b64=buf=>{ let s="",u=new Uint8Array(buf); for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
async function callClaude(content,max){
  const k=localStorage.getItem(KEYSTORE); if(!k) throw new Error("Nėra Claude rakto. Įvesk jį skiltyje „Ūkiai ir nustatymai“.");
  let r;
  try{
    r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":k,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},body:JSON.stringify({model:MODEL,max_tokens:max,messages:[{role:"user",content}]})});
  }catch(e){ throw new Error("Nepavyko pasiekti paslaugos. Patikrink interneto ryšį."); }
  let j; try{ j=await r.json(); }catch(e){ j=null; }
  if(!r.ok) throw new Error((j&&j.error&&j.error.message)?j.error.message:("Paslaugos klaida "+r.status));
  return (j.content||[]).filter(c=>c.type==="text").map(c=>c.text).join("");
}
async function callGemini(parts,max){
  const k=localStorage.getItem(GEMINI_KEYSTORE); if(!k) throw new Error("Nėra Gemini rakto. Įvesk jį skiltyje „Ūkiai ir nustatymai“.");
  let r;
  try{
    r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,{
      method:"POST",
      headers:{"content-type":"application/json","x-goog-api-key":k},
      body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{maxOutputTokens:max||4096}})
    });
  }catch(e){ throw new Error("Nepavyko pasiekti Google Gemini paslaugos. Patikrink interneto ryšį."); }
  let j; try{ j=await r.json(); }catch(e){ j=null; }
  if(!r.ok) throw new Error((j&&j.error&&j.error.message)?j.error.message:("Gemini klaida "+r.status));
  return (j?.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("");
}
async function readInvoice(){
  $("invmsgs").textContent=""; const info=inv.isPdf?$("readinfo2"):$("readinfo"); info.textContent="Skaitoma… tai gali užtrukti iki minutės.";
  $("read").disabled=$("readpdf").disabled=true;
  const provider=($("inv-ai-provider")&&$("inv-ai-provider").value)==="gemini"?"gemini":"claude";
  try{
    let text;
    if(provider==="gemini"){
      const mime=inv.isPdf?"application/pdf":"image/jpeg";
      const data64=inv.isPdf?b64(await inv.file.arrayBuffer()):cv.toDataURL("image/jpeg",0.92).split(",")[1];
      text=await callGemini([{inline_data:{mime_type:mime,data:data64}},{text:PROMPT}],8000);
    }else{
      let block;
      if(inv.isPdf) block={type:"document",source:{type:"base64",media_type:"application/pdf",data:b64(await inv.file.arrayBuffer())}};
      else block={type:"image",source:{type:"base64",media_type:"image/jpeg",data:cv.toDataURL("image/jpeg",0.92).split(",")[1]}};
      text=await callClaude([block,{type:"text",text:PROMPT}],8000);
    }
    function parseInvoiceJson(raw){
      let cleaned=raw.replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
      const candidates=[];
      for(let i=0;i<cleaned.length;i++){
        if(cleaned[i]!=="{") continue;
        let depth=0, inString=false, escaped=false;
        for(let j=i;j<cleaned.length;j++){
          const c=cleaned[j];
          if(inString){
            if(escaped) escaped=false;
            else if(c==="\\") escaped=true;
            else if(c==="\"") inString=false;
          }else{
            if(c==="\"") inString=true;
            else if(c==="{" ) depth++;
            else if(c==="}"){ depth--; if(depth===0){ candidates.push(cleaned.slice(i,j+1)); break; } }
          }
        }
        if(narcMigrationWarning) box.appendChild(el("div",narcMigrationWarning,"msg warn"));
      }
      candidates.push(cleaned);
      for(const candidate of candidates){
        try{
          const parsed=JSON.parse(candidate);
          if(parsed&&Array.isArray(parsed.lines)) return parsed;
        }catch(e){}
      }
      return null;
    }
    let data=parseInvoiceJson(text);
    if(!data){
      const repairPrompt=`Ankstesnis modelio atsakymas nebuvo teisingas JSON. Grąžink TIK vieną galiojantį JSON objektą pagal šią schemą, be paaiškinimų ir be Markdown: ${PROMPT}\n\nSugadintas atsakymas:\n${text.slice(0,12000)}`;
      const repair=provider==="gemini"
        ? await callGemini([{text:repairPrompt}],8000)
        : await callClaude([{type:"text",text:repairPrompt}],8000);
      data=parseInvoiceJson(repair);
    }
    if(!data) throw new Error("DI atsakymas nebuvo suprantamo JSON formato. Pabandyk dar kartą arba naudok aiškesnę PDF kopiją.");
    if(!Array.isArray(data.lines)||!data.lines.length) throw new Error("Sąskaitoje nerasta eilučių su vaistais.");
    startReview(data); info.textContent="";
  }catch(err){ info.textContent=""; msg($("invmsgs"),"err","Nepavyko perskaityti: "+err.message); }
  finally{ $("read").disabled=$("readpdf").disabled=false; }
}
$("read").onclick = readInvoice; $("readpdf").onclick = readInvoice;

/* --- 3. peržiūra --- */
let draft=null;
/* Local VMVT invoice identity. No network, DI, or inventory writes during review. */
function invoiceRegBase(value){
  const m=String(value||"").toUpperCase().match(/\b(?:LT|EU)\s*\/\s*\d+\s*\/\s*\d+\s*\/\s*\d+/);
  return m?m[0].replace(/\s/g,""):"";
}
function invoiceStrengths(value){
  return [...new Set((String(value||"").toLowerCase().replace(/,/g,".").match(/\d+(?:\.\d+)?\s*(?:mg\s*\/\s*(?:ml|g)|[µμu]g\s*\/\s*ml|(?:tv|iu)\s*\/\s*ml|mg|%)/g)||[]).map(x=>x.replace(/\s/g,"").replace(/[µμ]/g,"u")))].sort();
}
function invoiceStrengthConflict(left,right){
  const a=invoiceStrengths(left),b=invoiceStrengths(right);
  return a.length>0&&b.length>0&&a.join("|")!==b.join("|");
}
function invoiceRegAlias(line,supplierId){
  return JSON.stringify([supplierId||"",norm(line.code),norm(line.name).toLowerCase(),String(line.pack_size??""),norm(line.pack_unit).toLowerCase()]);
}
function invoiceRegSignature(row){return JSON.stringify([row.id,row.revision,row.code,row.name,row.form,row.ingredients,row.atcvet,row.status,row.legal]);}
function invoiceRegIdentity(card){
  return {id:String(card.registryId||card.preparationDescription?.record?.id||""),base:invoiceRegBase(card.regNumber||card.leafletData?.reg_number||card.preparationDescription?.record?.code),form:card.registryForm||card.leafletData?.pharmaceutical_form||card.preparationDescription?.record?.extension?.name||""};
}
function invoiceRegTarget(db,row,line){
  const base=invoiceRegBase(row.code),id=String(row.id||"");
  if(!base||!id)return {error:"Trūksta registro tapatybės."};
  const invoiceBase=invoiceRegBase(line.registry_number);if(invoiceBase&&invoiceBase!==base)return {error:"Sąskaitos registracijos numeris nesutampa."};
  if(invoiceStrengthConflict(line.name,row.name))return {error:"Nesutampa koncentracija; pasirink kitą preparatą."};
  const same=Object.entries(db.catalog).filter(([k,c])=>{
    const i=invoiceRegIdentity(c);return i.id===id||i.base===base;
  });
  const conflicts=same.filter(([k,c])=>{
    const i=invoiceRegIdentity(c);
    // Different registry IDs sharing a number are never merged without reconciliation.
    return (i.id&&i.id!==id)||(i.base&&i.base!==base);
  });
  if(conflicts.length||same.length>1)return {error:"Kelios arba nesutampančios registro kortelės; pirmiausia sutikrink jas kataloge."};
  const legacy=db.catalog[nk(line.name)],candidate=same[0]||(legacy?[nk(line.name),legacy]:null);
  if(candidate){
    const [key,c]=candidate,i=invoiceRegIdentity(c);
    if((i.id&&i.id!==id)||(i.base&&i.base!==base)||invoiceStrengthConflict(c.name+" "+(c.leafletData?.official_name||""),row.name)||invoiceStrengthConflict(c.registryInvoiceStrength||c.name,line.name)||(i.form&&row.form&&nk(i.form)!==nk(row.form)))return {error:"Esamos kortelės tapatybė, forma arba koncentracija nesutampa."};
    return {key,card:c};
  }
  return {key:"vmvt:"+id,card:null};
}
function invoiceRegFields(row){
  const atcvet=String(row.atcvet||"").trim().toUpperCase();
  const rxStatus=/tik\s+vet\.?\s*gydytoj/i.test(row.legal||"")?"tik_vet":rxStatusFromLegalText(row.legal);
  return {atcvet,rxStatus,pharmaGroup:pharmaGroupFromAtcvet(atcvet)||""};
}
function invoiceRegIssue(line,db){
  if(line._regManual===invoiceRegAlias(line,draft.supplier_id))return "";
  const selection=line._registry;
  if(!selection||selection.alias!==invoiceRegAlias(line,draft.supplier_id))return "patvirtink VMVT atitikmenį arba rankinę klasifikaciją";
  const row=selection.row,fields=invoiceRegFields(row);
  if(nk(row.status)!=="galioja")return "registracijos būsena nepatvirtinta";
  if(!fields.rxStatus)return "nežinomas receptinis statusas";
  if(!fields.pharmaGroup)return "nežinoma farmakologinė grupė";
  if(isPieceUnit(line.unit)&&!(Number(line.pack_size)>0))return "nurodyk pakuotės dydį (nepaversime nežinomo tūrio į kiekį)";
  return invoiceRegTarget(db,row,line).error||"";
}
// Keep supplier quantities and prices independent of stock quantities and costs.
function invoiceStockDefaults(name,rawUnit,card){
  const pk=parsePack(name), count=String(name).match(/\bN\s*(\d+)\b/i);
  const u=String(rawUnit||"").trim().toLowerCase();
  const integral=/intram|švirkšt|svirkst|tablet|kapsul|bolius/i.test(name);
  if(isPieceUnit(u)&&count){
    const n=Number(count[1]);
    return {pack_size:n,pack_unit:"vnt",stock_factor:n,container_size:pk.size,container_unit:pk.unit};
  }
  if(isPieceUnit(u)&&integral){
    return {pack_size:1,pack_unit:"vnt",stock_factor:1,container_size:pk.size,container_unit:pk.unit};
  }
  let pack_size=pk.size!==""?pk.size:card?.pack_size??"";
  let pack_unit=pk.unit||card?.pack_unit||"";
  if(pack_unit==="kg"){pack_size=Number(pack_size)*1000;pack_unit="g";}
  if(pack_unit==="l"){pack_size=Number(pack_size)*1000;pack_unit="ml";}
  if(isPieceUnit(u)){
    if(pack_size>0&&pack_unit)return {pack_size,pack_unit,stock_factor:pack_size,container_size:"",container_unit:""};
    return {pack_size:"",pack_unit:"vnt",stock_factor:"",container_size:"",container_unit:""};
  }
  const factor=u==="kg"||u==="l"?1000:1;
  const stockUnit=u==="kg"?"g":u==="l"?"ml":u;
  return {pack_size:pack_size||(stockUnit==="vnt"?1:""),pack_unit:stockUnit,stock_factor:factor,container_size:"",container_unit:""};
}
function invoiceNormalizePackage(line){
  const q=num(line.invoice_qty), f=num(line.stock_factor), n=num(line.line_net), p=num(line.invoice_unit_price);
  const valid=Number.isFinite(q)&&q>0&&Number.isFinite(f)&&f>0;
  line.qty=valid?Number((q*f).toFixed(3)):"";
  line.unit=String(line.pack_unit||"").toLowerCase().trim();
  line.unit_price=valid?(Number.isFinite(n)?n/line.qty:Number.isFinite(p)?p/f:""):"";
  if(line._stockResult){
    line._stockResult.textContent=valid&&line.unit?
      fmtQ(q)+" × "+fmtQ(f)+" = "+fmtQ(line.qty)+" "+line.unit+
      (line.container_size&&line.container_unit?" (po "+line.container_size+" "+line.container_unit+")":""):
      "Patikslink kiekį ir perskaičiavimą";
  }
}
function invoiceRegSelect(line,row,snapshot,manual=false){
  const target=invoiceRegTarget(loadM(),row,line);
  if(target.error)return target.error;
  const f=invoiceRegFields(row);
  if(nk(row.status)!=="galioja"||!f.rxStatus||!f.pharmaGroup)return "Registracija, grupė arba receptinis statusas nepatvirtintas."
  // Preserve controlled drug categories until separately reconciled.
  const protectedKind=[line.kind,target.card?.kind].find(k=>k==="narkotinis"||k==="psichotropinis");
  const kind=protectedKind||syncLegacyKindFromClassification(f.pharmaGroup,f.rxStatus,line.kind);
  line._registry={row,alias:invoiceRegAlias(line,draft.supplier_id),signature:invoiceRegSignature(row),checkedAt:snapshot.fetchedAt,source:snapshot.source};
  line._regManual=null;line.kind=kind;line.kind_src="VMVT";invoiceNormalizePackage(line);
  if(line._sel)line._sel.value=kind;
  return "";
}
let invoiceRegistrySnapshot=null,invoiceRegistryRequest=0;
function invoiceRegistryCandidates(line,records){
  const reg=invoiceRegBase(line.registry_number);
  if(reg)return records.filter(r=>invoiceRegBase(r.code)===reg);
  const name=nk(line.name), first=name.split(" ")[0];
  if(!first||first.length<2)return [];
  return records.filter(r=>{const n=nk(r.name);return n===name||n.startsWith(first+" ")||n===first;})
    .sort((a,b)=>Number(invoiceStrengthConflict(line.name,a.name))-Number(invoiceStrengthConflict(line.name,b.name))).slice(0,40);
}
function invoiceRegistryDraw(line){
  const box=line._regBox;if(!box)return;box.textContent="";
  const db=loadM(),snapshot=invoiceRegistrySnapshot,alias=invoiceRegAlias(line,draft.supplier_id);
  if(line._registry?.alias!==alias)line._registry=null;
  if(line._regManual!==alias)line._regManual=null;
  if(!line._registry&&!line._regManual&&!line._regNoAuto&&draft.supplier_id&&snapshot){
    const remembered=Object.values(db.catalog).flatMap(c=>Array.isArray(c.invoiceAliases)?c.invoiceAliases:[]).filter(a=>a.key===alias);
    const ids=[...new Set(remembered.map(a=>a.id))];
    if(ids.length===1){
      const row=snapshot.records.find(r=>r.id===ids[0]&&remembered.some(a=>a.id===r.id&&a.signature===invoiceRegSignature(r)));
      if(row){const target=invoiceRegTarget(db,row,line),f=invoiceRegFields(row),c=target.card;
        if(!target.error&&c&&extractCardAtcvet(c)===f.atcvet&&c.pharmaGroup===f.pharmaGroup&&(c.rxStatus===f.rxStatus||["narkotinis","psichotropinis"].includes(c.rxStatus)))invoiceRegSelect(line,row,snapshot);
      }
    }
  }
  if(line._registry){
    const r=line._registry.row,f=invoiceRegFields(r);
    box.appendChild(el("div",[r.name,r.code,r.atcvet,r.legal,r.status].filter(Boolean).join(" • "),"hint"));
    box.appendChild(el("div","VMVT patvirtinta • klinikinius duomenis tikrinti oficialiame PDF","hint"));
    const edit=el("button","Keisti atitikmenį","sec");edit.type="button";edit.onclick=()=>{line._registry=null;line._regNoAuto=true;invoiceRegistryDraw(line);checks();};box.appendChild(edit);return;
  }
  if(line._regManual){box.appendChild(el("div","Rankinė klasifikacija patvirtinta","hint"));const edit=el("button","Ieškoti VMVT","sec");edit.type="button";edit.onclick=()=>{line._regManual=null;invoiceRegistryDraw(line);checks();};box.appendChild(edit);return;}
  if(!snapshot)box.appendChild(el("div","Vietinis katalogas kraunamas arba nepasiekiamas","hint"));
  else {
    const select=el("select");select.appendChild(el("option","— pasirink VMVT preparatą —")).value="";
    const candidates=invoiceRegistryCandidates(line,snapshot.records);
    for(const r of candidates){const o=el("option",[r.name,r.code,r.form,r.legal,r.status].filter(Boolean).join(" • "));o.value=r.id;select.appendChild(o);}
    box.appendChild(select);
    const query=el("input");query.placeholder="Kitas pavadinimas / registracijos Nr.";box.appendChild(query);
    const search=el("button","Ieškoti","sec");search.type="button";search.onclick=()=>{const result=window.vetRegistryCatalog.search(snapshot.records,query.value,40);select.textContent="";select.appendChild(el("option","— pasirink VMVT preparatą —")).value="";for(const r of result.data){const o=el("option",[r.name,r.code,r.form,r.legal,r.status].filter(Boolean).join(" • "));o.value=r.id;select.appendChild(o);}};box.appendChild(search);
    const use=el("button","Patvirtinti VMVT","sec");use.type="button";use.onclick=()=>{
      const row=snapshot.records.find(r=>r.id===select.value);if(!row)return;
      const target=invoiceRegTarget(loadM(),row,line),f=invoiceRegFields(row);
      if(target.error){alert(target.error);return;}
      const old=target.card;
      const changes=old?["ATCvet: "+(extractCardAtcvet(old)||"—")+" → "+(f.atcvet||"—"),"Statusas: "+(old.rxStatus||"—")+" → "+(f.rxStatus||"—"),"Grupė: "+(old.pharmaGroup||"—")+" → "+f.pharmaGroup].join("\n"):"Nauja vaisto kortelė";
      if(!confirm("Patvirtink tikslų preparatą, koncentraciją, formą ir pakuotę:\n"+line.name+" → "+row.name+"\n"+row.code+"\n"+row.packs+"\n"+changes))return;
      const err=invoiceRegSelect(line,row,snapshot,true);if(err){alert(err);return;}invoiceRegistryDraw(line);checks();
    };box.appendChild(use);
  }
  const manual=el("button","Patvirtinti ranka (be VMVT)","sec");manual.type="button";manual.onclick=()=>{
    if(!line.kind||line.kind_src==="spėjimas"){alert("Pirmiausia ranka pasirink ir patvirtink rūšį.");return;}
    if(!confirm("VMVT tapatybė nepatvirtinta. Išsaugoti su rankine klasifikacija?"))return;
    line._regManual=alias;line._registry=null;invoiceRegistryDraw(line);checks();
  };box.appendChild(manual);
}
async function invoiceRegistryLoad(){
  const current=draft,token=++invoiceRegistryRequest;
  try{const snapshot=await window.vetRegistryCatalog?.getSnapshot();if(draft!==current||token!==invoiceRegistryRequest)return;invoiceRegistrySnapshot=snapshot;}
  catch{if(draft!==current||token!==invoiceRegistryRequest)return;invoiceRegistrySnapshot=null;}
  if(current){current.lines.forEach(invoiceRegistryDraw);checks();}
}
function invoiceRegistryCard(old,line){
  if(!line._registry)return {};
  const {row,alias,signature,source,checkedAt}=line._registry,f=invoiceRegFields(row);
  const protectedStatus=old.rxStatus==="narkotinis"||old.rxStatus==="psichotropinis"?old.rxStatus:line.kind==="narkotinis"?"narkotinis":line.kind==="psichotropinis"?"psichotropinis":"";
  const aliases=(Array.isArray(old.invoiceAliases)?old.invoiceAliases:[]).filter(a=>a.key!==alias);
  return {registryId:row.id,regNumber:row.code,registryStatus:row.status,registryForm:row.form,registryIndications:row.indications||"",registryOfficialName:row.name,registryInvoiceStrength:old.registryInvoiceStrength||invoiceStrengths(line.name).join(" "),registryPackageIds:row.packIds||"",registryCatalog:{source,checkedAt,revision:row.revision,atcvet:row.atcvet,legal:row.legal},atcvet:f.atcvet,rxStatus:protectedStatus||f.rxStatus,pharmaGroup:f.pharmaGroup,invoiceAliases:[...aliases,{key:alias,id:row.id,signature}]};
}

function startReview(d){
  invoiceRegistrySnapshot=null;
  const cat=loadM().catalog;
  const activeOwner = $("active-farm").value || VET_OWNER;
  draft={owner:activeOwner,fileName:inv.file?inv.file.name:"",supplier:d.supplier||"",supplier_code:d.supplier_company_code||"",supplier_id:"",number:d.invoice_number||"",invoice_date:d.invoice_date||"",received_at:todayStr(),totals:d.totals||{},
    lines:d.lines.map(l=>{
      const name=norm(l.name), c=cat[nk(name)];
      let kind="",src="";
      if(c&&c.kind){kind=c.kind;src="atsiminta";}
      else if(KINDS.includes(l.kind_guess)){kind=l.kind_guess;src="spėjimas";}
      else if(!norm(l.serial)){kind="priemonė";src="spėjimas";}
      const exp=/^3\d{3}-/.test(l.expiry||"")?"":(l.expiry||"");
      const rawUnit=l.unit||"";
       const line={code:norm(l.code),registry_number:norm(l.registry_number||""),name,serial:norm(l.serial),manufacture_date:isoDate(l.manufacture_date),expiry:exp,
         invoice_qty:l.qty,invoice_unit:rawUnit,invoice_unit_price:l.unit_price??"",line_net:l.line_net??"",
         invoice_original:{qty:l.qty,unit:l.unit||"",unit_price:l.unit_price??null,line_net:l.line_net??null},
         ...invoiceStockDefaults(name,rawUnit,c),kind,kind_src:src};
       invoiceNormalizePackage(line);return line;
    })};
  renderReview(); invoiceRegistryLoad(); $("review").classList.remove("hidden"); $("ok").checked=false; $("commit").disabled=true; $("commitinfo").textContent="";
  $("review").scrollIntoView({behavior:"smooth"});
}
function inputCell(tr,obj,field,cls,type){
  const td=el("td"), i=el("input"); i.type=type||"text"; if(cls) i.className=cls; i.value=obj[field]??"";
  i.oninput = ()=>{ const old=obj[field];obj[field]=i.value; if(field==="pack_size"&&num(old)===num(obj.stock_factor)){obj.stock_factor=i.value;if(obj._factorInput)obj._factorInput.value=i.value;} if(["code","name","pack_size","pack_unit"].includes(field)){obj._registry=null;obj._regManual=null;obj._regNoAuto=false;} checks(); }; if(["code","name","pack_size","pack_unit"].includes(field))i.onchange=()=>{invoiceRegistryDraw(obj);checks();}; td.appendChild(i); tr.appendChild(td); return i;
}
function renderReview(){
  const h=$("invhead"); h.textContent="";
  {
    const lab=el("label"); lab.appendChild(el("span","Kam priskirti vaistus (sandėlis)"));
    const s=el("select");
    s.appendChild(el("option","Mano (veterinaro) sandėlis")).value = VET_OWNER;
    for(const f of Object.values(loadA().farms)){
      const o=el("option","Ūkis: "+f.holder+(f.holding?" ("+f.holding+")":"")); o.value=f.id; s.appendChild(o);
    }
    s.value = draft.owner || VET_OWNER;
    s.onchange = ()=>{ draft.owner = s.value; checks(); };
    lab.appendChild(s); h.appendChild(lab);
  }
  {
    const lab=el("label"); lab.appendChild(el("span","Tiekėjas iš katalogo *"));
    const s=el("select"); s.id="invoice-supplier";
    s.appendChild(el("option","— pasirink tiekėją —")).value="";
    loadSuppliers().slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(item=>{
      const option=el("option",item.name+" (įm. k. "+item.company_code+")");
      option.value=item.id; s.appendChild(option);
    });
    s.value=draft.supplier_id||"";
    s.onchange=()=>{
      const selected=loadSuppliers().find(item=>item.id===s.value);
      draft.supplier_id=selected?selected.id:"";
      draft.supplier=selected?selected.name:"";
      draft.supplier_code=selected?selected.company_code:"";
      draft.lines.forEach(l=>{l._regNoAuto=false;invoiceRegistryDraw(l);}); checks();
    };
    lab.appendChild(s); h.appendChild(lab);
    h.appendChild(el("div",draft.supplier?`Sąskaitoje nuskaityta: ${draft.supplier}${draft.supplier_code?" (įm. k. "+draft.supplier_code+")":""}`:"Tiekėjas iš sąskaitos nenuskaitytas.","hint"));
    const add=el("button","Sukurti tiekėjo kortelę","sec"); add.type="button";
    const form=el("div"); form.className="hidden"; form.style.marginTop="8px";
    const fields=el("div"); fields.className="kv";
    const field=(id,label,value,type)=>{
      const wrapper=el("label"); wrapper.appendChild(el("span",label));
      const input=el("input"); input.id=id; input.value=value||""; if(type) input.type=type;
      wrapper.appendChild(input); fields.appendChild(wrapper);
    };
    field("invoice-supplier-name","Įmonės pavadinimas *",draft.supplier);
    field("invoice-supplier-code","Įmonės kodas *",draft.supplier_code);
    field("invoice-supplier-vat","PVM mokėtojo kodas","");
    field("invoice-supplier-address","Adresas","");
    field("invoice-supplier-phone","Telefono numeris","","tel");
    field("invoice-supplier-email","El. paštas","","email");
    field("invoice-supplier-notes","Kontaktinis asmuo / pastabos","");
    form.appendChild(fields);
    const buttons=el("div"); buttons.className="row"; buttons.style.marginTop="8px";
    const create=el("button","Išsaugoti ir pasirinkti tiekėją"); create.type="button";
    const close=el("button","Atšaukti","sec"); close.type="button";
    buttons.appendChild(create); buttons.appendChild(close); form.appendChild(buttons);
    add.onclick=()=>{ form.classList.toggle("hidden"); if(!form.classList.contains("hidden")) $("invoice-supplier-name").focus(); };
    close.onclick=()=>form.classList.add("hidden");
    create.onclick=()=>{
      const code=$("invoice-supplier-code").value;
      const existing=loadSuppliers().find(item=>supplierCodeKey(item.company_code)===supplierCodeKey(code));
      if(existing){
        msg($("invmsgs"),"warn",`Įmonės kodas jau priklauso tiekėjui „${existing.name}“. Pasirink šią kortelę tiekėjų sąraše.`);
        return;
      }
      try{
        const selected=saveSupplierRecord({
          name:$("invoice-supplier-name").value,company_code:code,
          vat_code:$("invoice-supplier-vat").value,address:$("invoice-supplier-address").value,
          phone:$("invoice-supplier-phone").value,email:$("invoice-supplier-email").value,
          notes:$("invoice-supplier-notes").value
        });
        draft.supplier_id=selected.id; draft.supplier=selected.name; draft.supplier_code=selected.company_code;
        renderReview();
        msg($("invmsgs"),"ok",`Tiekėjo kortelė „${selected.name}“ sukurta ir pasirinkta.`);
      }catch(e){ msg($("invmsgs"),"err","Nepavyko sukurti tiekėjo kortelės: "+e.message); }
    };
    h.appendChild(add); h.appendChild(form);
  }
  [["number","Sąskaitos Nr."],["invoice_date","Sąskaitos data","date"],["received_at","Gavimo (užpajamavimo) data","date"]].forEach(([f,l,t])=>{
    const lab=el("label"); lab.appendChild(el("span",l)); const i=el("input"); i.type=t||"text"; i.value=draft[f]||""; i.oninput = ()=>{draft[f]=i.value;checks();}; lab.appendChild(i); h.appendChild(lab);
  });
  { const lab=el("label"); lab.appendChild(el("span","Suma be PVM pagal sąskaitą (palik tuščią, jei nematyti)")); const i=el("input"); i.value=(draft.totals&&draft.totals.net)??""; i.oninput = ()=>{draft.totals=draft.totals||{}; draft.totals.net=i.value===""?null:num(i.value); checks();}; lab.appendChild(i); h.appendChild(lab); }
  const t=$("rtable"); t.textContent="";
  const hr=el("tr"); ["Kodas","Pavadinimas","Serija","Pagaminimo data","Galioja iki","Sąsk. kiekis","Sąsk. vnt.","Pak. dydis","Sandėlio vnt.","Sąsk. vnt. kaina (be PVM)","Suma (be PVM)","Sandėlio vnt. už sąsk. vnt.","Vieneto talpa","Talpos vnt.","Užpajamuojamas kiekis","Rūšis","VMVT susiejimas",""].forEach(x=>hr.appendChild(el("th",x)));
  const th=el("thead"); th.appendChild(hr); t.appendChild(th);
  const tb=el("tbody"); t.appendChild(tb);
  draft.lines.forEach((L,idx)=>{
    const tr=el("tr"); L._tr=tr;
    inputCell(tr,L,"code"); inputCell(tr,L,"name","w-name"); inputCell(tr,L,"serial"); inputCell(tr,L,"manufacture_date",null,"date"); inputCell(tr,L,"expiry",null,"date");
    inputCell(tr,L,"invoice_qty","w-num"); inputCell(tr,L,"invoice_unit"); inputCell(tr,L,"pack_size","w-num"); inputCell(tr,L,"pack_unit");
     inputCell(tr,L,"invoice_unit_price","w-num"); inputCell(tr,L,"line_net","w-num");
     L._factorInput=inputCell(tr,L,"stock_factor","w-num");inputCell(tr,L,"container_size","w-num");inputCell(tr,L,"container_unit");
     L._stockResult=el("td","","hint");tr.appendChild(L._stockResult);invoiceNormalizePackage(L);
    const td=el("td"), s=el("select"); s.appendChild(el("option","— pasirink —")).value="";
    KINDS.forEach(k=>{const o=el("option",k); o.value=k; s.appendChild(o);}); s.value=L.kind;
    s.onchange = ()=>{L.kind=s.value;L.kind_src="patvirtinta";L._registry=null;L._regManual=null;L._regNoAuto=true;invoiceRegistryDraw(L);checks();}; td.appendChild(s); tr.appendChild(td); L._sel=s;
    const regTd=el("td");L._regBox=regTd;tr.appendChild(regTd);invoiceRegistryDraw(L);
    const tdh=el("td","", "hint"); tr.appendChild(tdh); L._hint=tdh;
    tb.appendChild(tr);
  });
  checks();
}
function invoiceAlreadyRecorded(db, supplierId, supplierName, number){
  const invoiceNumber=key(number);
  if(!invoiceNumber) return false;
  const selected=loadSuppliers().find(s=>s.id===supplierId);
  const invoiceSupplier=key(supplierName);
  const invoiceCode=selected?supplierCodeKey(selected.company_code):"";
  return db.movements.some(m=>{
    if(!m.invoice||key(m.invoice.number)!==invoiceNumber) return false;
    if(supplierId&&m.invoice.supplier_id) return supplierId===m.invoice.supplier_id;
    const recordedCode=supplierCodeKey(m.invoice.supplier_code||"");
    if(invoiceCode&&recordedCode) return invoiceCode===recordedCode;
    const recordedSupplier=key(m.invoice.supplier);
    return !invoiceSupplier||!recordedSupplier||invoiceSupplier===recordedSupplier;
  });
}
function checks(){
  const box=$("invchecks"); box.textContent=""; let blockers=0;
  let sum=0, mismatch=[], hasNarc=false; const reviewDb=loadM();
  draft.lines.forEach((L,i)=>{
    invoiceNormalizePackage(L);
     const q=num(L.qty), p=num(L.invoice_unit_price), iq=num(L.invoice_qty), n=num(L.line_net); let cls="", hint=[];
     if(!norm(L.invoice_unit)||!["ml","g","vnt"].includes(L.unit)||!(num(L.pack_size)>0)||!(q>0)|| (L.unit==="vnt"&&(!Number.isInteger(q)||!Number.isInteger(num(L.pack_size))))){hint.push("patikslink sąskaitos ir sandėlio vienetus bei pakuotę");cls="bad";blockers++;}
    const regIssue=invoiceRegIssue(L,reviewDb);if(regIssue){hint.push(regIssue);cls="bad";blockers++;}
    if(!(q>0)){hint.push("kiekis");cls="bad";blockers++;}
    if(!norm(L.name)){hint.push("pavadinimas");cls="bad";blockers++;}
    if(!L.kind){hint.push("pasirink rūšį");cls="bad";blockers++;}
    else if(STRICT_KINDS.has(L.kind)&&(!norm(L.serial)||!L.expiry)){hint.push("trūksta serijos ar galiojimo");cls="bad";blockers++;}
    if(L.kind==="narkotinis"){ hasNarc=true; hint.push("VMVT: atskiras narkotinių preparatų žurnalas (1 priedas)"); if(!cls)cls="warn"; }
    if(L.kind_src==="spėjimas"&&L.kind&&!cls){cls="warn";hint.push("rūšis spėjama");}
    if(Number.isFinite(iq)&&Number.isFinite(p)&&Number.isFinite(n)&&Math.abs(iq*p-n)>0.020000001){mismatch.push(`${i+1}. ${L.name}`);cls="bad";blockers++;hint.push("sąskaitos kiekis × sąskaitos kaina ≠ suma");}
    if(L.expiry&&L.expiry<todayStr()){ hint.push("galiojimas pasibaigęs"); if(!cls)cls="warn"; }
    if(!isNaN(n)) sum+=n;
    L._tr.className=cls; L._hint.textContent=hint.join("; ");
  });
  sum=Math.round(sum*100)/100;
  const net=draft.totals&&draft.totals.net;
  if(net!==null&&net!==undefined&&net!==""&&!isNaN(+net)){
    if(Math.abs(sum-net)<=0.02) msg(box,"ok",`Eilučių suma be PVM (${sum.toFixed(2)}) sutampa su sąskaitos pabaiga (${(+net).toFixed(2)}).`);
    else { msg(box,"err",`Eilučių suma be PVM yra ${sum.toFixed(2)}, o sąskaitos pabaigoje ${(+net).toFixed(2)}. Greičiausiai kažkas perskaityta neteisingai, ištaisyk eilutes. Jei sąskaita tikrai tokia (pvz., yra nuolaida), ištaisyk sumą viršuje.`); blockers++; }
  } else msg(box,"warn","Sąskaitos pabaigos sumos nepavyko perskaityti, bendros sumos palyginti negaliu.");
  if(mismatch.length) msg(box,"err","Neatitinka kiekis × kaina = suma: "+mismatch.join("; "));
  if(hasNarc) msg(box,"warn","Dėmesio: sąskaitoje yra narkotinis preparatas. Jam privaloma vesti visiškai atskirą Narkotinių vaistinių preparatų apskaitos žurnalą (sunumeruotą, antspauduotą ir patvirtintą parašu).");
  const nG=draft.lines.filter(l=>l.kind_src==="spėjimas").length;
  if(nG) msg(box,"warn",`${nG} eilutėse rūšis tik spėjama (geltona). Patikrink ir pakeisk, jei reikia.`);
  const d=loadM();
  if(!draft.supplier_id||!loadSuppliers().some(s=>s.id===draft.supplier_id)){
    msg(box,"err","Pasirink tiekėją iš katalogo arba sukurk jo kortelę iš sąskaitos.");
    blockers++;
  }
  if(!norm(draft.number)){
    msg(box,"err","Įrašyk sąskaitos numerį – be jo sąskaitos patvirtinti negalima.");
    blockers++;
  }else if(draft.supplier_id&&invoiceAlreadyRecorded(d,draft.supplier_id,draft.supplier,draft.number)){
    msg(box,"err","Ši sąskaita (tas pats tiekėjas ir numeris) jau įrašyta. Dublikato patvirtinti negalima.");
    blockers++;
  }
  if(!draft.received_at){ msg(box,"err","Nurodyk gavimo datą."); blockers++; }
  draft._blockers=blockers; $("commit").disabled=!($("ok").checked&&blockers===0);
  return blockers;
}
$("ok").onchange = ()=>{ if(draft) checks(); };
$("cancel").onclick = ()=>{ draft=null; $("review").classList.add("hidden"); };
$("commit").onclick = ()=>{
  if(!draft||checks()) return;
  const db=loadM(), now=new Date().toISOString(); let nb=0,mb=0; const touched=new Set();
  const owner = draft.owner || VET_OWNER;
  if(!norm(draft.number)){
    msg($("invchecks"),"err","Įrašyk sąskaitos numerį – be jo sąskaitos patvirtinti negalima.");
    return;
  }
  if(invoiceAlreadyRecorded(db,draft.supplier_id,draft.supplier,draft.number)){
    msg($("invchecks"),"err","Ši sąskaita (tas pats tiekėjas ir numeris) jau įrašyta. Dublikato patvirtinti negalima.");
    return;
  }
  for(const L of draft.lines){
    const target=L._registry?invoiceRegTarget(db,L._registry.row,L):{key:nk(L.name)};
    if(target.error){msg($("invchecks"),"err",target.error);return;}
    const mk=target.key,q=num(L.qty),pkSignature=[String(L.pack_size||""),norm(L.pack_unit).toLowerCase(),norm(L.unit).toLowerCase()].join("|"),baseBk=[owner,mk,key(L.serial),L.expiry||""].join("|");
    let bk=L._registry?baseBk+"|pack|"+pkSignature:baseBk;
    let b=db.batches[bk];
    if(L._registry&&!b){ const legacy=db.batches[baseBk]; if(legacy&&String(legacy.pack_size||"")===String(L.pack_size||"")&&norm(legacy.pack_unit).toLowerCase()===norm(L.pack_unit).toLowerCase()&&norm(legacy.unit).toLowerCase()===norm(L.unit).toLowerCase()){bk=baseBk;b=legacy;} }
    if(b && L.manufacture_date && b.manufacture_date && b.manufacture_date!==L.manufacture_date){
      bk=bk+"|"+L.manufacture_date;
      b=db.batches[bk];
    }
    touched.add(mk);
    const existingCard=db.catalog[mk]||{};
    const derivedCl = typeof deriveClassification === "function" ? deriveClassification(L.kind, existingCard) : null;
    db.catalog[mk]={
      ...existingCard,
      name:existingCard.name||(L._registry?L._registry.row.name:L.name),kind:L.kind,pack_size:existingCard.pack_size??L.pack_size,pack_unit:existingCard.pack_unit||L.pack_unit,code:existingCard.code||L.code,
      pharmaGroup: existingCard.pharmaGroup || (derivedCl ? derivedCl.pharmaGroup : ""),
      rxStatus: existingCard.rxStatus || (derivedCl ? derivedCl.rxStatus : ""),
      atcvet: existingCard.atcvet || (derivedCl ? derivedCl.atcvet : ""),
      withdrawalRules:Array.isArray(existingCard.withdrawalRules)?existingCard.withdrawalRules:[],
      ...invoiceRegistryCard(existingCard,L),
      updated_at:existingCard.updated_at||now
    };
    if(b){ if(!b.manufacture_date&&L.manufacture_date)b.manufacture_date=L.manufacture_date; b.qty_left=Math.round((b.qty_left+q)*1000)/1000; b.qty_received=Math.round((b.qty_received+q)*1000)/1000; mb++; }
    else{ db.batches[bk]=b={id:bk,owner,med_key:mk,name:db.catalog[mk].name,code:L.code,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",unit:L.unit,pack_size:L.pack_size,pack_unit:L.pack_unit,qty_received:q,qty_left:q,created_at:now}; nb++; }
    db.movements.push({id:uid(),at:now,type:"užpajamavimas",owner,received_at:draft.received_at,batch:bk,med_key:mk,name:db.catalog[mk].name,invoice_name:L.name,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",qty:q,unit:L.unit,
      unit_price:Number.isFinite(num(L.unit_price))?num(L.unit_price):null,line_net:Number.isFinite(num(L.line_net))?num(L.line_net):null,
       invoice_original:L.invoice_original,invoice_qty:num(L.invoice_qty),invoice_unit:L.invoice_unit,invoice_unit_price:Number.isFinite(num(L.invoice_unit_price))?num(L.invoice_unit_price):null,stock_factor:num(L.stock_factor),container_size:L.container_size||null,container_unit:L.container_unit||"",invoice:{supplier:draft.supplier,supplier_id:draft.supplier_id,supplier_code:draft.supplier_code,number:draft.number,date:draft.invoice_date},source:"sąskaita: "+draft.fileName});
  }
  try{ persist(STORE_M,db); }catch(e){ msg($("invmsgs"),"err","Nepavyko išsaugoti: "+e.message); return; }
  const n=draft.lines.length; draft=null; $("review").classList.add("hidden");
  msg($("invmsgs"),"ok",`Įrašyta ${n} eilučių į „${ownerLabel(owner)}“: naujos partijos ${nb}, papildytos esamos ${mb}.`); renderM();renderBio();
  const emaPending=[...touched].filter(k=>db.catalog[k]?.registryId&&(!db.catalog[k].leafletData||!db.catalog[k].leafletPdf));
  if(emaPending.length&&typeof renderMedicineCards==="function"){
    const button=el("button","Papildyti EMA PDF ("+emaPending.length+")","sec");button.type="button";
    button.onclick=()=>{const live=loadM();const next=emaPending.find(k=>live.catalog[k]&&(!live.catalog[k].leafletData||!live.catalog[k].leafletPdf));if(!next){button.disabled=true;return;}
      if(medicineCardDirty&&!confirm("Atmesti neišsaugotus kortelės pakeitimus?"))return;
      medicineCardKey=next;medicineCardDirty=false;renderMedicineCards(live);$("medicine-card-section")?.scrollIntoView({block:"start"});};
    $("invmsgs").appendChild(button);
  }
  if(typeof prepMissing==="function"&&prepMissing(db).length){
    const button=el("button","Papildyti trūkstamus vaistų aprašus","sec");button.type="button";
    button.onclick=()=>{
      $("prep-details").open=true;
      $("medicine-card-section").scrollIntoView({block:"start"});
      $("prep-next").click();
    };
    $("invmsgs").appendChild(button);
  }
};


