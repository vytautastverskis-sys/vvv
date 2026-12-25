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
"lines":[{"code":"tiekėjo prekės kodas","name":"tik prekės pavadinimas BE serijos","serial":"serija arba partijos numeris, jei nėra \\"\\"","manufacture_date":"pagaminimo data YYYY-MM-DD arba null, jei nenurodyta","expiry":"YYYY-MM-DD arba null (jei data yra 3999 ar panaši užpildo data, null)","qty":skaičius,"unit":"matavimo vnt. kaip parašyta","unit_price":skaičius arba null,"line_net":"suma be PVM skaičius arba null","kind_guess":"viena iš tikslių rūšių arba \\"\\""}]}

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

Taisyklės: kai pavadinimas ir serija parašyti vienoje eilutėje (pvz. "NEATOX inj.tirp. 500ml || 012043"), atskirk juos. Pagaminimo datą nurodyk tik jei ji aiškiai parašyta dokumente; nesupainiok jos su galiojimo data. Skaičius rašyk su tašku. Kiekvieną sąskaitos eilutę išvardink atskirai, jokių eilučių nesujunk. Datas pakeisk į YYYY-MM-DD.`;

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
function startReview(d){
  const cat=loadM().catalog;
  const activeOwner = $("active-farm").value || VET_OWNER;
  draft={owner:activeOwner,fileName:inv.file?inv.file.name:"",supplier:d.supplier||"",supplier_code:d.supplier_company_code||"",supplier_id:"",number:d.invoice_number||"",invoice_date:d.invoice_date||"",received_at:todayStr(),totals:d.totals||{},
    lines:d.lines.map(l=>{
      const name=norm(l.name), c=cat[nk(name)], pk=parsePack(name);
      let kind="",src="";
      if(c&&c.kind){kind=c.kind;src="atsiminta";}
      else if(KINDS.includes(l.kind_guess)){kind=l.kind_guess;src="spėjimas";}
      else if(!norm(l.serial)){kind="priemonė";src="spėjimas";}
      const exp=/^3\d{3}-/.test(l.expiry||"")?"":(l.expiry||"");
      const rawUnit=l.unit||"vnt";
      const pack_size=c&&c.pack_size!==undefined&&c.pack_size!==""?c.pack_size:pk.size;
      const pack_unit=c&&c.pack_unit?c.pack_unit:pk.unit;
      let qty=l.qty, unit=rawUnit, unit_price=l.unit_price??"";
      const psNum=Number(pack_size), qNum=Number(qty);
      if(typeof isPieceUnit==="function" && isPieceUnit(rawUnit) && Number.isFinite(psNum) && psNum>0 && isMeasureUnit(pack_unit) && Number.isFinite(qNum) && qNum>0){
        qty=Number((qNum*psNum).toFixed(3));
        unit=String(pack_unit).toLowerCase();
        const upNum=Number(unit_price);
        if(Number.isFinite(upNum) && upNum>0) unit_price=Number((upNum/psNum).toFixed(4));
      }
      return {code:norm(l.code),name,serial:norm(l.serial),manufacture_date:isoDate(l.manufacture_date),expiry:exp,qty,unit,
        pack_size,pack_unit,unit_price,line_net:l.line_net??"",kind,kind_src:src};
    })};
  renderReview(); $("review").classList.remove("hidden"); $("ok").checked=false; $("commit").disabled=true; $("commitinfo").textContent="";
  $("review").scrollIntoView({behavior:"smooth"});
}
function inputCell(tr,obj,field,cls,type){
  const td=el("td"), i=el("input"); i.type=type||"text"; if(cls) i.className=cls; i.value=obj[field]??"";
  i.oninput = ()=>{ obj[field]=i.value; checks(); }; td.appendChild(i); tr.appendChild(td); return i;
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
      checks();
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
  const hr=el("tr"); ["Kodas","Pavadinimas","Serija","Pagaminimo data","Galioja iki","Kiekis","Vnt.","Pak. dydis","Pak. vnt.","Kaina (be PVM)","Suma (be PVM)","Rūšis",""].forEach(x=>hr.appendChild(el("th",x)));
  const th=el("thead"); th.appendChild(hr); t.appendChild(th);
  const tb=el("tbody"); t.appendChild(tb);
  draft.lines.forEach((L,idx)=>{
    const tr=el("tr"); L._tr=tr;
    inputCell(tr,L,"code"); inputCell(tr,L,"name","w-name"); inputCell(tr,L,"serial"); inputCell(tr,L,"manufacture_date",null,"date"); inputCell(tr,L,"expiry",null,"date");
    inputCell(tr,L,"qty","w-num"); inputCell(tr,L,"unit"); inputCell(tr,L,"pack_size","w-num"); inputCell(tr,L,"pack_unit");
    inputCell(tr,L,"unit_price","w-num"); inputCell(tr,L,"line_net","w-num");
    const td=el("td"), s=el("select"); s.appendChild(el("option","— pasirink —")).value="";
    KINDS.forEach(k=>{const o=el("option",k); o.value=k; s.appendChild(o);}); s.value=L.kind;
    s.onchange = ()=>{L.kind=s.value;L.kind_src="patvirtinta";checks();}; td.appendChild(s); tr.appendChild(td); L._sel=s;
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
  let sum=0, mismatch=[], hasNarc=false;
  draft.lines.forEach((L,i)=>{
    const q=num(L.qty), p=num(L.unit_price), n=num(L.line_net); let cls="", hint=[];
    if(!(q>0)){hint.push("kiekis");cls="bad";blockers++;}
    if(!norm(L.name)){hint.push("pavadinimas");cls="bad";blockers++;}
    if(!L.kind){hint.push("pasirink rūšį");cls="bad";blockers++;}
    else if(STRICT_KINDS.has(L.kind)&&(!norm(L.serial)||!L.expiry)){hint.push("trūksta serijos ar galiojimo");cls="bad";blockers++;}
    if(L.kind==="narkotinis"){ hasNarc=true; hint.push("VMVT: atskiras narkotinių preparatų žurnalas (1 priedas)"); if(!cls)cls="warn"; }
    if(L.kind_src==="spėjimas"&&L.kind&&!cls){cls="warn";hint.push("rūšis spėjama");}
    if(!isNaN(q)&&!isNaN(p)&&!isNaN(n)&&Math.abs(q*p-n)>0.02){mismatch.push(`${i+1}. ${L.name}`);cls="bad";hint.push("kiekis × kaina ≠ suma");}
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
  const db=loadM(), now=new Date().toISOString(); let nb=0,mb=0;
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
    const mk=nk(L.name), q=num(L.qty), baseBk=[owner,mk,key(L.serial),L.expiry||""].join("|");
    let bk=baseBk;
    let b=db.batches[bk];
    if(b && L.manufacture_date && b.manufacture_date && b.manufacture_date!==L.manufacture_date){
      bk=baseBk+"|"+L.manufacture_date;
      b=db.batches[bk];
    }
    const existingCard=db.catalog[mk]||{};
    const derivedCl = typeof deriveClassification === "function" ? deriveClassification(L.kind, existingCard) : null;
    db.catalog[mk]={
      ...existingCard,
      name:L.name,kind:L.kind,pack_size:L.pack_size,pack_unit:L.pack_unit,code:L.code,
      pharmaGroup: existingCard.pharmaGroup || (derivedCl ? derivedCl.pharmaGroup : ""),
      rxStatus: existingCard.rxStatus || (derivedCl ? derivedCl.rxStatus : ""),
      atcvet: existingCard.atcvet || (derivedCl ? derivedCl.atcvet : ""),
      withdrawalRules:Array.isArray(existingCard.withdrawalRules)?existingCard.withdrawalRules:[],
      updated_at:existingCard.updated_at||now
    };
    if(b){ if(!b.manufacture_date&&L.manufacture_date)b.manufacture_date=L.manufacture_date; b.qty_left=Math.round((b.qty_left+q)*1000)/1000; b.qty_received=Math.round((b.qty_received+q)*1000)/1000; mb++; }
    else{ db.batches[bk]=b={id:bk,owner,med_key:mk,name:L.name,code:L.code,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",unit:L.unit,pack_size:L.pack_size,pack_unit:L.pack_unit,qty_received:q,qty_left:q,created_at:now}; nb++; }
    db.movements.push({id:uid(),at:now,type:"užpajamavimas",owner,received_at:draft.received_at,batch:bk,name:L.name,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",qty:q,unit:L.unit,
      unit_price:num(L.unit_price)||null,line_net:num(L.line_net)||null,invoice:{supplier:draft.supplier,supplier_id:draft.supplier_id,supplier_code:draft.supplier_code,number:draft.number,date:draft.invoice_date},source:"sąskaita: "+draft.fileName});
  }
  try{ persist(STORE_M,db); }catch(e){ msg($("invmsgs"),"err","Nepavyko išsaugoti: "+e.message); return; }
  const n=draft.lines.length; draft=null; $("review").classList.add("hidden");
  msg($("invmsgs"),"ok",`Įrašyta ${n} eilučių į „${ownerLabel(owner)}“: naujos partijos ${nb}, papildytos esamos ${mb}.`); renderM();renderBio();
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

