const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8");
const nodes=new Map();
class Element {
  constructor(tag="div"){this.tagName=tag.toUpperCase();this.value="";this.children=[];this.style={};this.dataset={};this._text="";this._classes=new Set();this.classList={add:(...c)=>c.forEach(x=>this._classes.add(x)),remove:(...c)=>c.forEach(x=>this._classes.delete(x)),contains:c=>this._classes.has(c),toggle:(c,force)=>{const add=force===undefined?!this._classes.has(c):force;add?this._classes.add(c):this._classes.delete(c);return add;}};}
  set value(v){this._value=String(v??"");}
  get value(){return this._value||"";}
  set textContent(v){this._text=String(v??"");this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
  set className(v){this._classes=new Set(String(v).split(/\s+/));}
  get className(){return [...this._classes].join(" ");}
  get options(){return this.children.filter(c=>c.tagName==="OPTION");}
  appendChild(c){this.children.push(c);return c;}
  scrollIntoView(){}
  querySelectorAll(){return [];}
  querySelector(){return null;}
  addEventListener(){}
  remove(){}
  click(){if(!this.disabled)this.onclick?.();}
}
for(const match of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){
 const e=new Element(match[1]);const cls=match[0].match(/class="([^"]+)"/);if(cls)e.className=cls[1];nodes.set(match[2],e);
}
const ls=new Map(), alerts=[];
const ctx=vm.createContext({console,alert:m=>alerts.push(m),confirm:()=>true,localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,String(v)),removeItem:k=>ls.delete(k)},document:{getElementById:id=>nodes.get(id)||null,createElement:t=>new Element(t),createTextNode:t=>{const e=new Element();e.textContent=t;return e;},querySelectorAll:()=>[]},setTimeout:()=>0,clearTimeout:()=>{},navigator:{onLine:false}});
ctx.window=ctx;
const run=s=>vm.runInContext(s,ctx);
const load=name=>run(fs.readFileSync(path.join(root,"js",name+".js"),"utf8"));
load("app-core");load("withdrawals");load("opened-vials");load("treatments");
// The UI layout is not being simulated; only the real form and approval handlers and journal renderer.
run('renderM=()=>{};renderT=()=>{};renderTreatMedRows=()=>{};renderMultiAnimalPicker=()=>{};syncTreatForm=()=>{};syncFarmSelectors=()=>{};function renderA(){};function renderBio(){}');
load("narcotics");
run(`
  const batches={},catalog={};
  for(const [id,kind,owner] of [['regular','receptinis','vet'],['narc','narkotinis','vet'],['foreign','receptinis','other']]){
    batches[id]={id,med_key:id,name:'Test '+id,serial:'TEST',owner,kind,expiry:'2099-06-30',unit:'ml',pack_size:100,pack_unit:'ml',qty_left:100,qty_received:100};
    catalog[id]={name:'Test '+id,kind,openShelfLife:{unit:'hours',value:2},withdrawalRules:[]};
  }
  localStorage.setItem(STORE_M,JSON.stringify({batches,catalog,movements:[]}));
  localStorage.setItem(STORE_A,JSON.stringify({farms:{f:{id:'f',holder:'Test farm'},other:{id:'other',holder:'Other farm'}},animals:{}}));
  localStorage.setItem(VETSTORE,'Test Doctor');
  function draftRows(ids){
    $('t-farm').value='f';$('t-animal-num').value='Test animal';$('t-diag').value='Test diagnosis';$('t-vet').value='Test Doctor';
    $('t-date').value=todayStr();$('t-dose-time').value=currentLocalTimeValue();
    tMedRows=ids.map(batchId=>({batchId,qty:'10',vialChoice:'auto',vialOpenedAt:'',courseDays:'1',intervalHours:'24',route:'',withdrawalRulesDraft:null}));
    $('t-to-review').onclick();
  }
`);
run("draftRows(['foreign'])");
assert.match(nodes.get("t-msgs").textContent,/nepriklauso/);
assert.equal(run("tDraft"),null);
run("draftRows(['regular','narc'])");
assert.ok(run("tDraft"),nodes.get("t-msgs").textContent);
run("$('t-commit').onclick()");
assert.equal(run("loadM().batches.regular.qty_left"),90,JSON.stringify(alerts));
assert.equal(run("loadM().batches.narc.qty_left"),100);
assert.equal(run("loadN().pending.length"),1);
assert.equal(run("loadT().treatments.length"),1);
const walk=e=>[e,...e.children.flatMap(walk)];
const pendingButton=label=>walk(nodes.get("narc-withdrawals-tbl")).find(e=>e.tagName==="BUTTON"&&e.textContent===label);
const reject=pendingButton("Nepatvirtinti");
assert.ok(reject);reject.click();
assert.equal(run("loadN().pending[0].status"),"editing");
assert.equal(run("loadM().batches.regular.qty_left"),90);
assert.equal(run("loadM().batches.narc.qty_left"),100);
nodes.get("t-narc-edit-qty").value="12";
nodes.get("t-narc-edit-save").click();
assert.equal(run("loadN().pending[0].status"),"pending",nodes.get("t-narc-edit-msg").textContent);
assert.equal(run("loadN().pending[0].qty"),12);
assert.equal(run("loadM().batches.regular.qty_left"),90);
assert.equal(run("loadM().batches.narc.qty_left"),100);
const approve=pendingButton("Patvirtinti");
assert.ok(approve);approve.click();
assert.equal(run("loadN().pending.length"),0,JSON.stringify(alerts));
assert.equal(run("loadM().batches.narc.qty_left"),88);
assert.equal(run("loadM().batches.narc.openedVials[0].opened_at"),run("loadT().treatments[0].firstDoseAt"));
approve.click(); // old button cannot write twice
assert.equal(run("loadM().batches.narc.qty_left"),88);
console.log("PASS: real form handlers — foreign-owner rejection, treatment confirmation, narcotic rejection/edit and separate approval, actual opening time, stale repeat approval (mock DOM, no cloud).");
