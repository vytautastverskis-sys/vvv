const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { stripTypeScriptTypes } = require("node:module");
const crypto = require("node:crypto").webcrypto;

const ROOT = path.join(__dirname, "..");

// Synthetic Drupal 11 UPD HTML replicating exact official medicines.health.europa.eu structure
function makeUpdHtml() {
  const wp = (tissue, val, unit = "", alert = "") => `
    <li>
      <div class="paragraph paragraph--type--upd-withdrawal-period paragraph--view-mode--default">
        <div class="field upd-withdrawal-period__field-upd-tissue-ref">
          <div class="field__items"><div class="field__item">
            <div class="taxonomy-term upd-tissue default">
              <div class="field upd-tissue__field-upd-term-name"><div class="row"><div class="field__items"><div class="field__item">${tissue}</div></div></div></div>
            </div>
          </div></div>
        </div>
        <div class="field upd-withdrawal-period__field-upd-withdrawal-value">
          <div class="field__items"><div class="field__item">${val}</div></div>
        </div>
        ${unit ? `<div class="field upd-withdrawal-period__field-upd-period-unit">
          <div class="field__items"><div class="field__item">
            <div class="taxonomy-term upd-units default">
              <div class="field upd-units__field-upd-term-name"><div class="row"><div class="field__items"><div class="field__item">${unit}</div></div></div></div>
            </div>
          </div></div>
        </div>` : ""}
        ${alert ? `<div class="mt-2 alert alert-warning" role="alert"><svg><use xlink:href="#warn"/></svg><div>${alert}</div></div>` : ""}
      </div>
    </li>`;

  const sp = (speciesName, wpHtml) => `
    <li class="list-item__upd_species">
      <div class="upd-items-list-title">
        <div class="taxonomy-term upd-species default">
          <div class="field upd-species__field-upd-term-name"><div class="row"><div class="field__items"><div class="field__item">${speciesName}</div></div></div></div>
        </div>
      </div>
      <ul>${wpHtml}</ul>
    </li>`;

  return `<!DOCTYPE html><html lang="lt"><head><title>SynthVet 100 mg/ml | UPD</title></head><body>
    <div class="field products__extra-field-upd-products-medicine-name"><div class="field__item">SynthVet 100 mg/ml injekcinis tirpalas</div></div>
    <div class="field products__extra-field-upd-products-auth-number"><div class="field__item">Šios informacijos apie šį preparatą nėra.</div></div>
    <div class="field upd-pharmaceutical-form__field-upd-term-name"><div class="field__item">Injekcinis tirpalas</div></div>
    <div class="field products__extra-field-upd-products-atc-vet"><div class="field__item">QJ01MA90</div></div>
    <div class="field products__extra-field-upd-products-species-by-route label-display-inline">
      <div class="row"><div class="field__items"><div class="field__item">
        <ul class="list-items-count-3">
          <li>
            <div class="upd-items-list-title">Leisti į veną</div>
            <ul>
              ${sp("Galvijai", wp("Skerdiena ir subproduktai", "5", "d.") + wp("Pienas", "72", "val."))}
            </ul>
          </li>
          <li>
            <div class="upd-items-list-title">Leisti po oda</div>
            <ul>
              ${sp("Galvijai", wp("Skerdiena ir subproduktai", "12", "d.") + wp("Pienas", "0", "val.") + wp("Kepenys", "7", "d.") + wp("Kepenys", "14", "d."))}
              ${sp("Žirgas", wp("Skerdiena ir subproduktai", "no withdrawal period", "", "Do not use in horses producing meat and milk for human consumption."))}
              ${sp("Žuvys", wp("Mėsa", "500", "laipsniadieniai"))}
            </ul>
          </li>
        </ul>
      </div></div></div>
    </div>
    <div class="field products__extra-field-upd-products-responsible-authority"><div class="field__item">VMVT</div></div>
  </body></html>`;
}

// 1. Test Edge Function upd-card endpoint, parsing, safety invariants, R2 caching, and errors
const edgeSrc = fs.readFileSync(path.join(ROOT, "supabase/functions/vmvt-open-registry/index.ts"), "utf8").replace(/^import .*;$/gm, "");
let handle;
let authenticated = true;
let updHttpStatus = 200;
let upstreamHits = 0;
const r2Objects = new Map();
const r2Prefix = "https://" + "b".repeat(32) + ".eu.r2.cloudflarestorage.com/vet-registry/";
const env = {
  R2_ENDPOINT: r2Prefix.split("/vet-registry")[0],
  R2_REGISTRY_ACCESS_KEY_ID: "synthetic-key",
  R2_REGISTRY_SECRET_ACCESS_KEY: "synthetic-secret"
};

const edgeCtx = vm.createContext({
  Deno: { serve: (f) => (handle = f), env: { get: (k) => env[k] } },
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: authenticated ? { id: "44444444-4444-4444-8444-444444444444" } : null } }) }
  }),
  AwsClient: class { async sign(url, init) { return new Request(url, init); } },
  fetch: async (req) => {
    const url = typeof req === "string" ? req : req.url;
    if (url.startsWith("https://medicines.health.europa.eu/veterinary/lt/")) {
      upstreamHits++;
      if (updHttpStatus !== 200) return new Response("err", { status: updHttpStatus });
      return new Response(makeUpdHtml(), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    assert.ok(url.startsWith(r2Prefix), "Unexpected URL: " + url);
    if (req.method === "PUT") {
      r2Objects.set(url, await req.text());
      return new Response(null, { status: 200 });
    }
    return r2Objects.has(url) ? new Response(r2Objects.get(url), { status: 200 }) : new Response(null, { status: 404 });
  },
  Request, Response, Blob, File, FormData, AbortSignal, TextDecoder, Uint8Array, crypto, console
});
vm.runInContext(stripTypeScriptTypes(edgeSrc), edgeCtx);

const callEdge = (body) => handle(new Request("https://example.test", {
  method: "POST",
  headers: {
    authorization: "Bearer synthetic-token",
    origin: "https://vytautastverskis-sys.github.io",
    "Content-Type": "application/json"
  },
  body: JSON.stringify(body)
}));

// 2. Load client assist + withdrawals modules
const assistCtx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/catalog-withdrawal-assist.js"), "utf8"), assistCtx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/withdrawals.js"), "utf8"), assistCtx);
const assist = assistCtx.vetCatalogWithdrawalAssist;

(async () => {
  // First fetch hits EU UPD once and caches in R2 + memory
  let res = await callEdge({ type: "upd-card", id: "600000099999" });
  assert.equal(res.status, 200);
  const card = await res.json();
  assert.equal(upstreamHits, 1);
  assert.equal(r2Objects.size, 1);
  assert.equal(card.name, "SynthVet 100 mg/ml injekcinis tirpalas");
  assert.equal(card.code, "", "Placeholder text must be cleaned to empty string");
  assert.equal(card.form, "Injekcinis tirpalas");
  assert.equal(card.atcvet, "QJ01MA90");

  // Verify parsed routes, species normalization, hours/days, explicit 0, prohibition, ambiguity, and unknown unit
  const findW = (sp, rt, prod) => card.withdrawals.find((w) => w.species === sp && w.route === rt && w.production === prod);

  const ivMeat = findW("Galvijas", "Leisti į veną", "Skerdiena ir subproduktai");
  assert.equal(ivMeat.duration, 5);
  assert.equal(ivMeat.unit, "days");
  assert.equal(ivMeat.status, "known");

  const ivMilk = findW("Galvijas", "Leisti į veną", "Pienas");
  assert.equal(ivMilk.duration, 72);
  assert.equal(ivMilk.unit, "hours");

  const scMeat = findW("Galvijas", "Leisti po oda", "Skerdiena ir subproduktai");
  assert.equal(scMeat.duration, 12);
  assert.equal(scMeat.unit, "days");

  const scZeroMilk = findW("Galvijas", "Leisti po oda", "Pienas");
  assert.equal(scZeroMilk.duration, 0, "Explicit 0 hours must stay 0");
  assert.equal(scZeroMilk.unit, "hours");

  const ambiguousLiver = findW("Galvijas", "Leisti po oda", "Kepenys");
  assert.equal(ambiguousLiver.duration, null, "Conflicting duplicate durations must become null, never guessed");
  assert.equal(ambiguousLiver.status, "ambiguous");

  const prohibitedHorse = findW("Arklys", "Leisti po oda", "Skerdiena ir subproduktai");
  assert.equal(prohibitedHorse.duration, null, "no withdrawal period + prohibition must NEVER become 0");
  assert.equal(prohibitedHorse.status, "prohibited");

  const unknownFish = findW("Žuvys", "Leisti po oda", "Mėsa");
  assert.equal(unknownFish.duration, null, "Unrecognized degree-days unit must remain null");
  assert.equal(unknownFish.status, "unknown");

  // Second fetch serves from cache without hitting EU UPD again
  res = await callEdge({ type: "upd-card", id: "600000099999" });
  assert.equal(res.status, 200);
  const cachedCard = await res.json();
  assert.equal(cachedCard.cached, true);
  assert.equal(upstreamHits, 1);

  // forceRefresh bypasses cache
  res = await callEdge({ type: "upd-card", id: "600000099999", forceRefresh: true });
  assert.equal(res.status, 200);
  assert.equal(upstreamHits, 2);

  // Error statuses: 404, 429, 401
  updHttpStatus = 404;
  res = await callEdge({ type: "upd-card", id: "600000088888" });
  assert.equal(res.status, 404);

  updHttpStatus = 429;
  res = await callEdge({ type: "upd-card", id: "600000077777" });
  assert.equal(res.status, 429);

  authenticated = false;
  res = await callEdge({ type: "upd-card", id: "600000099999" });
  assert.equal(res.status, 401);

  // Client draft builder: cattleOnly default filters out horse & fish while preserving all cattle routes
  const cattleDraft = Array.from(assist.buildUpdWithdrawalDraft(card, { cattleOnly: true }));
  assert.equal(cattleDraft.length, 5);
  assert.ok(cattleDraft.every((r) => r.species === "Galvijas"));

  const allDraft = Array.from(assist.buildUpdWithdrawalDraft(card, { cattleOnly: false }));
  assert.equal(allDraft.length, 7);
  assert.equal(allDraft.find((r) => r.species === "Arklys").duration, null);

  // Direct ID/URL extractor
  assert.equal(assist.extractDirectUpdId("600000096472"), "600000096472");
  assert.equal(assist.extractDirectUpdId("https://medicines.health.europa.eu/veterinary/lt/600000047448"), "600000047448");

  // Singular/plural species matching in withdrawals.js ("Galvijai" <-> "Galvijas", "Žirgas" <-> "Arklys")
  const matched = Array.from(assistCtx.matchingWithdrawalRules({ withdrawalRules: cattleDraft }, "Galvijai", "Leisti į veną"));
  assert.equal(matched.length, 2);
  assert.equal(matched.find((r) => r.production === "Pienas").duration, 72);

  console.log("PASS: EU UPD endpoint parses routes/species/tissues/hours/days/0, protects prohibitions & ambiguities as null, caches in R2, handles 404/429/401, filters cattle rules, and matches singular/plural species.");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
