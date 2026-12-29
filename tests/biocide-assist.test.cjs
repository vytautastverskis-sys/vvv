const assert=require("node:assert/strict");
const {calculate,validate,convert,search,validProfile,formatScenarioInfo,evaluateRegistryStatus,cleanSearchName,bestRegistryQuery,regMatches,normalizeScenarioDefaults,generateScheduledBiocideEntries,commitScheduledBiocideEntries}=require("../js/biocide-assist.js");
const s={purpose:"Bandomasis objektas",quote:"Sintetinis dokumento pavyzdys",page:1,mode:"dilution",basis:"l vandens",productUnit:"ml",min:20,max:40,per:10};
assert.equal(calculate(s,{amount:20,rate:30},"ml").stock,60);
assert.equal(calculate(s,{amount:20,rate:30},"l").stock,0.06);
assert.equal(calculate(s,{amount:20,rate:30},"l").scope,"");
assert.throws(()=>calculate(s,{amount:20,rate:41},"ml"),/ribose/);
assert.throws(()=>calculate(s,{amount:20,rate:30},"g"),/Nesuderinami/);
assert.throws(()=>calculate({...s,basis:"%"},{amount:20,rate:30},"ml"));
assert.throws(()=>calculate({...s,min:null},{amount:20,rate:30},"ml"));
const c={...s,mode:"coverage",basis:"l tirpalo",coverage:0.3,scopeUnit:"m²"};
let r=calculate(c,{amount:100,rate:20,byScope:true},"ml");assert.equal(r.stock,60);assert.equal(r.scope,"100 m²");
r=calculate(c,{amount:30,rate:20,byScope:false},"ml");assert.equal(r.stock,60);assert.equal(r.scope,"");
const tab={...s,productUnit:"vnt.",min:2,max:2,whole:true};
assert.equal(calculate(tab,{amount:20,rate:2},"vnt.").stock,4);
assert.throws(()=>calculate(tab,{amount:12,rate:2},"vnt."),/neviršyk talpos/);
assert.throws(()=>calculate({...tab,whole:false},{amount:20,rate:2},"vnt."));
assert.throws(()=>calculate({...s,mode:"manual"},{amount:20,rate:2},"ml"));
assert.equal(calculate({...s,mode:"direct",basis:"m²"},{amount:20,rate:30},"ml").scope,"20 m²");
assert.throws(()=>convert(1,"ml","kg"));
assert.equal(search([{id:"1",name:"Bandomas",description:"Paviršiai",authorizations:[{number:"TEST1"}]}],"test1").length,1);
assert.ok(!validProfile({verified:false},"2026-12-29"));
assert.ok(!validProfile({verified:true,registration:"T",source:"file",version:"v",validUntil:"2026-12-28",scenarios:[s]},"2026-12-29"));
assert.ok(validProfile({verified:true,registration:"T",source:"file",version:"v",validUntil:"2026-12-29",scenarios:[s]},"2026-12-29"));
assert.match(formatScenarioInfo(s),/vandens kiekio pagrindas/);
assert.match(formatScenarioInfo(s),/PDF p\. 1/);
assert.match(formatScenarioInfo(c),/galutinio tirpalo tūrio pagrindas/);
assert.match(formatScenarioInfo(c),/Išeiga: 0\.3 l tirpalo \/ m²/);
const regSample={at:new Date().toISOString(),records:[{id:"10",authorizations:[{number:"TEST42",active:"1",to:"2027-01-01"}]}]};
assert.equal(evaluateRegistryStatus({},{registration:"TEST42"},null,"2026-12-29").code,"unknown_no_catalog");
assert.equal(evaluateRegistryStatus({},{registration:"TEST42"},regSample,"2026-12-29").code,"unlinked");
assert.equal(evaluateRegistryStatus({biocideRegistry:{id:"99",authorization:"TEST42"}},{registration:"TEST42"},regSample,"2026-12-29").ok,false);
assert.equal(evaluateRegistryStatus({biocideRegistry:{id:"10",authorization:"TEST42"}},{registration:"TEST42"},regSample,"2027-02-01").ok,false);
assert.equal(evaluateRegistryStatus({biocideRegistry:{id:"10",authorization:"TEST42"}},{registration:"test 42"},regSample,"2026-12-29").ok,true);
assert.equal(cleanSearchName("Farm Extra 20 l"),"Farm Extra");
assert.equal(cleanSearchName("Farm Extra šarminis ploviklis 28kg"),"Farm Extra");
assert.equal(cleanSearchName("Virkon S (1 kg)"),"Virkon S");
assert.equal(bestRegistryQuery([{id:"1",name:"Farm Extra",description:"",authorizations:[]}],"Farm Extra kažkoks aprašymas 28kg"),"Farm Extra");
assert.equal(regMatches("PNO4600","(10-14 17.5Mr)BPR-123(A-04PNO4600-25-1)"),true);
assert.equal(regMatches("PNO4600","PNO9999"),false);
// Documented density volume <-> mass conversion (e.g. Farm Extra ml norm -> kg stock)
const farmEx={...s,min:50,max:100,per:10,basis:"l vandens",productUnit:"ml"};
assert.throws(()=>calculate(farmEx,{amount:100,rate:50},"kg"),/tankį/i);
const dRes=calculate(farmEx,{amount:100,rate:50},"kg",{densityGPerMl:1.2});
assert.equal(dRes.product,500);
assert.equal(dRes.stock,0.6);
assert.equal(dRes.densityUsed,1.2);
const dRev=calculate({...s,productUnit:"g",min:600,max:600,per:10},{amount:10,rate:600},"l",{densityGPerMl:1.2});
assert.equal(dRev.stock,0.5);
// Auto-whole default for piece/tablet biocides
const tabSc={productUnit:"vnt.",whole:false};
normalizeScenarioDefaults(tabSc);
assert.equal(tabSc.whole,true);
const mlSc={productUnit:"ml",whole:false};
normalizeScenarioDefaults(mlSc);
assert.equal(mlSc.whole,false);
// Periodic biocide schedule generation & commit
const tpls=[
  {id:"t_alk",name:"Šarminis",owner:"vet",batchId:"b_alk",med_key:"k_alk",productName:"Farm Extra",unit:"kg",purpose:"Linijos plovimas",scope:"100 l",qty:0.275,user:"Dr. Vytas",schedule:"every2_odd",timesPerDay:1},
  {id:"t_acid",name:"Rūgštinis",owner:"vet",batchId:"b_acid",med_key:"k_acid",productName:"Acid Wash",unit:"kg",purpose:"Linijos plovimas",scope:"100 l",qty:0.25,user:"Dr. Vytas",schedule:"every2_even",timesPerDay:1},
  {id:"t_man",name:"Rankinis",owner:"vet",batchId:"b_alk",med_key:"k_alk",productName:"Farm Extra",unit:"kg",purpose:"Rankinis",qty:0.5,user:"Dr. Vytas",schedule:"manual",timesPerDay:1}
];
const gen=generateScheduledBiocideEntries(tpls,"2026-12-01","2026-12-04");
assert.equal(gen.length,4);
assert.deepEqual(gen.map(e=>`${e.date}:${e.templateId}`),["2026-12-01:t_alk","2026-12-02:t_acid","2026-12-03:t_alk","2026-12-04:t_acid"]);
const mockDb={
  batches:{
    b_alk:{id:"b_alk",owner:"vet",med_key:"k_alk",name:"Farm Extra",kind:"dezinfekcinis / biocidas",qty_left:10,unit:"kg"},
    b_acid:{id:"b_acid",owner:"vet",med_key:"k_acid",name:"Acid Wash",kind:"dezinfekcinis / biocidas",qty_left:10,unit:"kg"}
  },
  movements:[]
};
const cRes=commitScheduledBiocideEntries(mockDb,gen);
assert.equal(cRes.ok,true);
assert.equal(cRes.count,4);
assert.equal(mockDb.batches.b_alk.qty_left,9.45);
assert.equal(mockDb.batches.b_acid.qty_left,9.5);
assert.equal(mockDb.movements.length,4);
// Insufficient stock blocks commit cleanly
mockDb.batches.b_alk.qty_left=0.1;
assert.equal(commitScheduledBiocideEntries(mockDb,gen).ok,false);
console.log("PASS: verified rules, separate volume bases, direct/coverage calculation, stock units, documented density conversion, auto-whole defaults, periodic biocide schedule generation/commit, tablet rounding guard, manual mode, expiry, scenario formatting, registry status, regMatches and smart search cleanup.");
