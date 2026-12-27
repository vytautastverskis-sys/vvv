const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const bundleCode = fs.readFileSync(path.join(ROOT, "js/vmvt-bundle.js"), "utf8");
const DOC_ID = "11111111-2222-3333-4444-555555555555";

function createFakeIndexedDB() {
  const stores = { cards: new Map(), meta: new Map() };
  return {
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction(name) {
            const tx = {
              objectStore() {
                const map = stores[name];
                return {
                  get(k) {
                    const r = {};
                    queueMicrotask(() => { r.result = map.get(k); tx.oncomplete(); });
                    return r;
                  },
                  put(val, k) {
                    const key = name === "cards" ? val.id : k;
                    const r = {};
                    queueMicrotask(() => { map.set(key, val); tx.oncomplete(); });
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
}

(async () => {
  // Simulated private R2 store behind vmvt-open-registry bundle-* endpoints
  const r2 = new Map();
  const cachedPdfs = new Map();

  async function mockInvoke(body) {
    if (body instanceof FormData) {
      const type = body.get("type");
      const file = body.get("file");
      if (type === "bundle-card-put") {
        r2.set("card:" + body.get("id"), await file.text());
        return { ok: true };
      }
      if (type === "bundle-pdf-put") {
        const bytes = Buffer.from(await file.arrayBuffer());
        assert.equal(bytes.subarray(0, 5).toString("ascii"), "%PDF-");
        r2.set("pdf:" + body.get("id") + ":" + body.get("docId"), bytes);
        return { ok: true };
      }
      if (type === "bundle-index-put") {
        r2.set("index", await file.text());
        return { ok: true };
      }
      throw new Error("Unexpected FormData type: " + type);
    }
    if (body.type === "bundle-index-get") return JSON.parse(r2.get("index"));
    if (body.type === "bundle-card-get") return JSON.parse(r2.get("card:" + body.id));
    if (body.type === "bundle-pdf-get") return new Blob([r2.get("pdf:" + body.id + ":" + body.docId)], { type: "application/pdf" });
    throw new Error("Unexpected body type: " + body.type);
  }

  // Mock JSZip returning a synthetic vmvt_paketas.zip structure
  const fakePdfBytes = Buffer.from("%PDF-1.4\n% test bundle pdf\n%%EOF\n");
  const fakeZipEntries = {
    "suvestine.json": JSON.stringify({
      version: 1,
      items: [{
        id: "600000096472",
        name: "SHOTAPEN",
        code: "LT/2/02/1393/001",
        card_file: "korteles/600000096472.json",
        documents: [{ doc_id: DOC_ID, name: "SPC_LT.pdf", lang: "lt", date: "2026-01-10", file: `pdf/600000096472_${DOC_ID}.pdf` }]
      }]
    }),
    "korteles/600000096472.json": JSON.stringify({ id: "600000096472", name: "SHOTAPEN", code: "LT/2/02/1393/001" }),
    [`pdf/600000096472_${DOC_ID}.pdf`]: fakePdfBytes
  };

  function createEnv() {
    const idb = createFakeIndexedDB();
    const pdfStore = new Map();
    const ctx = vm.createContext({
      indexedDB: idb,
      Blob,
      FormData,
      console,
      URL,
      JSZip: {
        async loadAsync() {
          return {
            file(name) {
              if (!(name in fakeZipEntries)) return null;
              return {
                async async(mode) {
                  const val = fakeZipEntries[name];
                  if (mode === "string") return typeof val === "string" ? val : val.toString("utf8");
                  return val.buffer.slice(val.byteOffset, val.byteOffset + val.byteLength);
                }
              };
            }
          };
        }
      },
      vetSupabase: { auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) } },
      prepOpenInvoke: mockInvoke,
      prepDocumentKey: (rec, doc) => `${rec.id}:${doc.id}`,
      prepDocumentGet: async (k) => pdfStore.get(k) || null,
      prepCacheDocument: async (rec, doc, blob) => {
        const key = `${rec.id}:${doc.id}`;
        const bytes = Buffer.from(await blob.arrayBuffer());
        assert.equal(bytes.subarray(0, 5).toString("ascii"), "%PDF-");
        pdfStore.set(key, { key, blob });
        cachedPdfs.set(key, bytes);
      }
    });
    vm.runInContext(bundleCode, ctx);
    return { api: ctx.vetVmvtBundle, pdfStore };
  }

  // 1. PC imports ZIP -> saves locally & uploads to private R2
  const pc = createEnv();
  const fakeZipFile = { async arrayBuffer() { return new ArrayBuffer(8); } };
  const upRes = await pc.api.importZipFile(fakeZipFile);
  assert.equal(upRes.cardsSaved, 1);
  assert.equal(upRes.pdfsSaved, 1);
  assert.equal(upRes.uploadToCloud, true);
  assert.equal(upRes.cloudUploaded, 2, "1 card + 1 PDF uploaded");
  assert.equal(upRes.cloudFailed, 0);
  assert.ok(r2.has("index"));
  assert.ok(r2.has("card:600000096472"));
  assert.ok(r2.has(`pdf:600000096472:${DOC_ID}`));

  // 2. Phone downloads bundle from R2 -> saves card & PDF offline
  const phone = createEnv();
  const dlRes = await phone.api.downloadFromCloud();
  assert.equal(dlRes.cardsDownloaded, 1);
  assert.equal(dlRes.pdfsDownloaded, 1);
  assert.equal(dlRes.skipped, 0);
  const phoneCard = await phone.api.getLocalCard("600000096472");
  assert.equal(phoneCard.name, "SHOTAPEN");
  assert.ok(phone.pdfStore.has(`600000096472:${DOC_ID}`));

  // 3. Second download on phone skips already cached card & PDF
  const dlRes2 = await phone.api.downloadFromCloud();
  assert.equal(dlRes2.cardsDownloaded, 0);
  assert.equal(dlRes2.pdfsDownloaded, 0);
  assert.equal(dlRes2.skipped, 2);

  // 4. The retired bundle controls must stay out of the application.
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(!html.includes('id="vmvt-bundle-upload-btn"'));
  assert.ok(!html.includes('id="vmvt-bundle-download-btn"'));
  assert.ok(!html.includes('src="js/vmvt-bundle.js"'));

  console.log("PASS: VMVT ZIP bundle import saves locally, uploads cards/PDFs/index to private R2, downloads cleanly to second device, and skips cached items.");
})().catch(err => {
  console.error(err);
  process.exit(1);
});
