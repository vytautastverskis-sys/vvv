const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class Element {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.style = {}; this.dataset = {}; this.disabled = false; this.open = false; this._text = ""; }
  appendChild(child) { this.children.push(child); return child; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(""); }
  setAttribute() {}
  addEventListener() {}
  click() { return this.onclick?.(); }
  findAll(tag) { return this.children.flatMap(child => [...(child.tagName === tag.toUpperCase() ? [child] : []), ...child.findAll(tag)]); }
}

(async () => {
  const document = { createElement: tag => new Element(tag, document) };
  const calls = [], imported = [];
  const id = "600000100467", registration = "LT/2/01/1219", docId = "22222222-2222-2222-2222-222222222222";
  const ctx = vm.createContext({
    document, Blob, File, URL: { createObjectURL: () => "blob:synthetic", revokeObjectURL() {} },
    confirm: () => true,
    vetSupabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: "test" } } } }) },
      functions: { invoke: async (_name, { body }) => {
        calls.push(body.type);
        return { data: body.type === "list"
          ? { ok: true, product: { id, registration, name: "Test" }, documents: [{ id: docId, title: "LT lapelis", version: "1", date: "2026-04-30" }] }
          : new Blob(["%PDF-1.7 synthetic"], { type: "application/pdf" }) };
      } }
    }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync("js/upd-api-documents.js", "utf8"), ctx);
  const container = document.createElement("div");
  ctx.vetEmaDocuments.mount(container, {
    record: { id, code: registration, name: "Test" }, isCurrent: () => true,
    autoList: true, autoFirst: true, onImport: async (_file, _source, mode) => imported.push(mode)
  });
  for (let i = 0; i < 30 && !container.findAll("iframe").length; i++) await new Promise(resolve => setTimeout(resolve, 1));
  assert.deepEqual(calls, ["list", "pdf"]);
  assert.equal(container.findAll("iframe")[0].src, "blob:synthetic");
  assert.equal(imported.length, 0, "PDF review must not import automatically");
  const buttons = container.findAll("button");
  const reader = buttons.find(button => button.textContent.includes("vietiniu skaitytuvu"));
  const ai = buttons.find(button => button.textContent.includes("skaityti su DI"));
  assert.ok(reader && ai);
  await reader.click();
  await ai.click();
  assert.deepEqual(imported, ["reader", "ai"]);
  console.log("PASS: EMA queue opens first PDF for review and imports only after selected reader or AI action.");
})().catch(error => { console.error(error); process.exitCode = 1; });
