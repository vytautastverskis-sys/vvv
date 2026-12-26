const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(root, "js/registry-catalog.js"), "utf8");
const ctx = vm.createContext({ TextEncoder, console, AbortController, setTimeout, clearTimeout });
vm.runInContext(code, ctx);
const api = ctx.vetRegistryCatalog;

const mkRaw = (n, name) => ({
  _type: "datasets/gov/vmvt/medikamentai/Medikamentas",
  _id: "00000000-0000-0000-0000-" + String(n).padStart(12, "0"),
  _revision: "11111111-1111-1111-1111-111111111111",
  med_id: String(600000000000 + n),
  medikamento_pavadinimas: name || (n === 1 ? "SHOTAPEN" : "TEST " + n),
  med_registracijos_numeris: "LT/2/02/1393/" + n,
  registracijos_statusas: "Galioja",
  vaisto_forma: "Injekcinė suspensija",
  vaisto_klasifikacija: "Receptinis",
  pakuociu_id: "LT/2/02/1393/" + n,
  pakuociu_pavadinimai: "100 ml",
  pakuociu_kiekiai: "1",
  pakuociu_vienetai: "Flakonas",
  atcvet_kodas: n === 1 ? "QJ01RA01" : "QJ01AA06",
  veiklioji_medziaga: "TEST SUBSTANCE",
  gyvunu_rusys: "Galvijas",
  indikacijos: "TEST",
  naudojimo_budas: "Į raumenis",
  islauka: "Mėsai 10 d.",
  med_registracijos_data: "2026-01-01",
  med_registruotojas: "TEST PHARMA",
  med_reg_salis: "Lietuva",
  med_reg_salies_kodas: "LT"
});

const mkPageRow = (n, name) => ({
  rowId: "00000000-0000-0000-0000-" + String(n).padStart(12, "0"),
  revision: "22222222-2222-2222-2222-222222222222",
  id: String(700000000000 + n),
  name: name || ("EDGE VAISTAS " + n),
  code: "LT/2/20/2600/" + n,
  status: "Galioja",
  form: "Injekcinis tirpalas",
  legal: "Receptinis",
  packIds: "LT/2/20/2600/" + n,
  packs: "100 ml",
  packQuantities: "1",
  packUnits: "flakonas",
  atcvet: n === 1 ? "QJ01MA90" : "QJ01XX01",
  ingredients: "Enrofloksacinas",
  registrationDate: "2025-05-01",
  holder: "EDGE PHARMA", species:"Galvijas", indications:"TEST", routes:"Į raumenis", withdrawalText:"TEST", country:"Lietuva",countryCode:"LT"
});

let stored = null;
let writes = 0;
ctx.indexedDB = {
  open() {
    const req = {};
    queueMicrotask(() => {
      req.result = {
        close() {},
        transaction(_name, _mode) {
          const tx = {
            objectStore() {
              return {
                get() {
                  const r = {};
                  queueMicrotask(() => { r.result = stored; tx.oncomplete(); });
                  return r;
                },
                put(value) {
                  const r = {};
                  queueMicrotask(() => { stored = structuredClone(value); writes++; tx.oncomplete(); });
                  return r;
                }
              };
            }
          };
          return tx;
        }
      };
      req.onsuccess();
    });
    return req;
  }
};

(async () => {
  // 1. Direct browser fetch path
  const rawRows = Array.from({ length: 1005 }, (_, i) => mkRaw(i + 1));
  const rawJson = JSON.stringify({ _data: rawRows });
  let invokeCalled = 0;
  const directMeta = await api.refreshOnline({
    fetchFn: async (url) => {
      assert.ok(url.includes("get.data.gov.lt"));
      return { ok: true, status: 200, text: async () => rawJson };
    },
    invokeFn: async () => { invokeCalled++; throw Error("should not be called"); }
  });
  assert.equal(directMeta.method, "direct");
  assert.equal(directMeta.count, 1005);
  assert.equal(invokeCalled, 0);
  assert.equal(writes, 1);
  const directHit = (await api.lookup("SHOTAPEN")).data[0];
  assert.equal(directHit.atcvet, "QJ01RA01");
  assert.equal(directHit.holder, "TEST PHARMA");

  // 2. Direct fetch fails (e.g. CORS/network) -> falls back to Edge Function catalog-page
  const p1 = Array.from({ length: 500 }, (_, i) => mkPageRow(i + 1, i === 0 ? "ENROTRON EDGE" : undefined));
  const p2 = Array.from({ length: 500 }, (_, i) => mkPageRow(i + 501));
  const p3 = [mkPageRow(1001, "PENSTREP EDGE")];
  const progressLog = [];
  const edgeMeta = await api.refreshOnline({
    fetchFn: async () => { throw new TypeError("Failed to fetch (CORS)"); },
    invokeFn: async ({ type, page }) => {
      assert.equal(type, "catalog-page");
      const data = page === 1 ? p1 : page === 2 ? p2 : p3;
      return { version: 1, source: "https://data.gov.lt/datasets/5343/", license: "CC BY 4.0", page, data, next: data.length === 500 };
    },
    progress: (n) => progressLog.push(n)
  });
  assert.equal(edgeMeta.method, "edge");
  assert.equal(edgeMeta.count, 1001);
  assert.deepEqual(progressLog, [500, 1000, 1001]);
  assert.equal(writes, 2);
  const edgeHit = (await api.lookup("ENROTRON EDGE")).data[0];
  assert.equal(edgeHit.atcvet, "QJ01MA90");
  assert.equal(edgeHit.ingredients, "Enrofloksacinas");
  assert.equal(edgeHit.holder, "EDGE PHARMA");

  // 3. Both paths fail -> rejects AND preserves previous IndexedDB snapshot untouched
  await assert.rejects(
    api.refreshOnline({
      fetchFn: async () => { throw Error("offline"); },
      invokeFn: async () => { throw Error("edge offline"); }
    }),
    /edge offline/
  );
  assert.equal(writes, 2);
  assert.equal((await api.lookup("ENROTRON EDGE")).total, 1);

  // 4. Unexpectedly shrunken online response -> rejects AND preserves previous IndexedDB snapshot
  await assert.rejects(
    api.refreshOnline({
      fetchFn: async () => { throw Error("cors"); },
      invokeFn: async () => ({ version: 1, source: "https://data.gov.lt/datasets/5343/", license: "CC BY 4.0", page: 1, data: [mkPageRow(1)], next: false })
    }),
    /sumažėjo/
  );
  assert.equal(writes, 2);
  assert.equal((await api.lookup("ENROTRON EDGE")).total, 1);

  // A stale or incomplete server deployment must never overwrite the complete catalogue.
  const incomplete = p1.map(({species,...row})=>row);
  await assert.rejects(api.refreshOnline({
    fetchFn:async()=>{throw Error("cors");},
    invokeFn:async({page})=>{
      const data=page===1?incomplete:page===2?p2:p3;
      return {version:1,source:"https://data.gov.lt/datasets/5343/",license:"CC BY 4.0",page,data,next:data.length===500};
    }
  }),/nepilnus/);
  assert.equal(writes,2);
  assert.equal((await api.lookup("ENROTRON EDGE")).data[0].species,"Galvijas");

  const now=Date.now(),day=86400000,hour=3600000;
  const snapshot=age=>({records:[{}],fetchedAt:new Date(now-age).toISOString()});
  assert.equal(api.shouldAutoRefresh(null,now,-Infinity),true);
  assert.equal(api.shouldAutoRefresh(snapshot(day-1),now,-Infinity),false);
  assert.equal(api.shouldAutoRefresh(snapshot(day),now,-Infinity),true);
  assert.equal(api.shouldAutoRefresh(snapshot(day),now,now-hour+1),false);
  assert.equal(api.shouldAutoRefresh(snapshot(day),now,now-hour),true);
  assert.equal(api.shouldAutoRefresh(null,now,-Infinity,false,true),false);
  assert.equal(api.shouldAutoRefresh(null,now,-Infinity,true,false),false);

  // 5. UI button and Edge Function optional fields check
  const html = fs.readFileSync(path.join(root, "vetas3.html"), "utf8");
  assert.equal(html.split('id="registry-catalog-online-refresh"').length, 2);
  const edgeSrc = fs.readFileSync(path.join(root, "supabase/functions/vmvt-open-registry/index.ts"), "utf8");
  for (const field of ["atcvet_kodas", "veiklioji_medziaga", "med_registracijos_data", "med_registruotojas"]) {
    assert.ok(edgeSrc.includes(field), "Edge function must include " + field);
  }

  console.log("PASS: online catalog refresh (direct fetch, edge fallback with ATCvet, preserves existing IndexedDB on failure/shrink)");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
