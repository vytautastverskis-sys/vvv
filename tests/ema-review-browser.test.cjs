const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => dialog.accept());
    await page.route("http://ema-test.local/", route => route.fulfill({ contentType: "text/html", body: "<div id='mount'></div>" }));
    await page.goto("http://ema-test.local/");
    await page.addScriptTag({ path: path.resolve("js/upd-api-documents.js") });
    await page.evaluate(() => {
      window.emaCalls = [];
      window.emaImports = [];
      const id = "600000100467", registration = "LT/2/01/1219", docId = "22222222-2222-2222-2222-222222222222";
      window.vetSupabase = {
        auth: { getSession: async () => ({ data: { session: { user: { id: "test" } } } }) },
        functions: { invoke: async (_name, { body }) => {
          window.emaCalls.push(body.type);
          return { data: body.type === "list"
            ? { ok: true, product: { id, registration, name: "Test" }, documents: [{ id: docId, title: "LT lapelis", version: "1", date: "2026-04-30" }] }
            : new Blob(["%PDF-1.7 synthetic"], { type: "application/pdf" }) };
        } }
      };
      window.vetEmaDocuments.mount(document.getElementById("mount"), {
        record: { id, code: registration, name: "Test" }, isCurrent: () => true,
        autoList: true, autoFirst: true, onImport: async (_file, _source, mode) => window.emaImports.push(mode)
      });
    });
    await page.locator("iframe[title='EMA PDF peržiūra']").waitFor();
    assert.deepEqual(await page.evaluate(() => window.emaCalls), ["list", "pdf"]);
    assert.deepEqual(await page.evaluate(() => window.emaImports), []);
    await page.getByRole("button", { name: "Atitinka – skaityti vietiniu skaitytuvu" }).click();
    assert.deepEqual(await page.evaluate(() => window.emaImports), ["reader"]);
    await page.getByRole("button", { name: "Atitinka – skaityti su DI" }).click();
    assert.deepEqual(await page.evaluate(() => window.emaImports), ["reader", "ai"]);
    assert.deepEqual(errors, []);
    console.log("PASS: Chromium EMA PDF preview and reader/AI choice after user confirmation.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
