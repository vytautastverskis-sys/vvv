const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

const ROOT = path.join(__dirname, "..");
const SCRIPT = path.join(ROOT, "vmvt_parsiuntejas.py");
const DOC_LT = "11111111-2222-3333-4444-555555555555";
const DOC_EN = "66666666-7777-8888-9999-000000000000";
const DOC_BAD = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

(async () => {
  let requests = 0;
  const server = http.createServer((req, res) => {
    requests++;
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/api/med" && u.searchParams.get("q") === "PENSTREP 400") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: [{ id: "600000000002", name: "PENSTREP 400" }] }));
      return;
    }
    if (u.pathname === "/api/med" && u.searchParams.get("q") === "AMBIGUOUS") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        data: [
          { id: "600000000003", name: "AMBIGUOUS 10%" },
          { id: "600000000004", name: "AMBIGUOUS 20%" }
        ]
      }));
      return;
    }
    if (u.pathname === "/api/med/600000096472") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        id: "600000096472",
        name: "SHOTAPEN",
        code: "LT/2/02/1393/001",
        documents: [
          { id: DOC_LT, name: "SPC_LT.pdf", lang: "lt", date: "2026-01-10" },
          { id: DOC_EN, name: "SPC_EN.pdf", lang: "en", date: "2026-01-10" },
          { id: DOC_BAD, name: "BROKEN.pdf", lang: "lt", date: "2026-01-10" }
        ]
      }));
      return;
    }
    if (u.pathname === "/api/med/600000000002") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        id: "600000000002",
        name: "PENSTREP 400",
        code: "LT/2/02/9999/001",
        documents: []
      }));
      return;
    }
    if (u.pathname === `/doc/600000096472/${DOC_LT}`) {
      res.writeHead(200, { "Content-Type": "application/pdf" });
      res.end(Buffer.from("%PDF-1.4\n% synthetic test pdf\n%%EOF\n"));
      return;
    }
    if (u.pathname === `/doc/600000096472/${DOC_BAD}`) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html>Not a PDF</html>");
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vmvt-dl-test-"));

  try {
    const inputPath = path.join(tmpDir, "vet_kopija_test.json");
    const outDir = path.join(tmpDir, "out");
    fs.writeFileSync(inputPath, JSON.stringify({
      meds: {
        catalog: {
          shotapen: { name: "SHOTAPEN", preparationDescription: { record: { id: "600000096472" } } },
          penstrep: { name: "PENSTREP 400" },
          amb: { name: "AMBIGUOUS" }
        },
        batches: {}
      }
    }), "utf8");

    // First run
    await execFileAsync("python3", [
      SCRIPT, inputPath, "--out", outDir, "--delay", "0", "--only-lt", "--base-url", baseUrl
    ]);

    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, "suvestine.json"), "utf8"));
    assert.equal(manifest.total_targets, 3);
    assert.equal(manifest.cards_ok, 2);
    assert.equal(manifest.pdfs_ok, 1, "Only valid LT PDF should be saved");
    assert.equal(manifest.needs_review.length, 2, "Ambiguous match and invalid non-PDF should be flagged");
    assert.ok(fs.existsSync(path.join(outDir, "korteles/600000096472.json")));
    assert.ok(fs.existsSync(path.join(outDir, `pdf/600000096472_${DOC_LT}.pdf`)));
    assert.ok(!fs.existsSync(path.join(outDir, `pdf/600000096472_${DOC_EN}.pdf`)), "Non-LT PDF must be skipped with --only-lt");
    assert.ok(!fs.existsSync(path.join(outDir, `pdf/600000096472_${DOC_BAD}.pdf`)), "Invalid non-PDF must not be saved");
    assert.ok(fs.existsSync(path.join(outDir, manifest.zip_file)), "ZIP bundle must be created");

    // Second run (resume): already-downloaded card & valid PDF must not be re-fetched
    const reqsBefore = requests;
    await execFileAsync("python3", [
      SCRIPT, inputPath, "--out", outDir, "--delay", "0", "--only-lt", "--base-url", baseUrl
    ]);
    const manifest2 = JSON.parse(fs.readFileSync(path.join(outDir, "suvestine.json"), "utf8"));
    assert.equal(manifest2.skipped_existing, 3, "2 cards + 1 valid PDF should be skipped on resume");
    assert.equal(requests - reqsBefore, 3, "Only uncached name lookups and failed PDF retry should hit server on resume");

    console.log("PASS: VMVT batch downloader extracts from backup JSON, fetches cards & LT PDFs, skips ambiguous/invalid PDFs, resumes cleanly, and builds ZIP bundle.");
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
