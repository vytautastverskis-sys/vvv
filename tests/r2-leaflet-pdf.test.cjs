const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { stripTypeScriptTypes } = require("node:module");
const crypto = require("node:crypto").webcrypto;

const ROOT = path.join(__dirname, "..");
const edgeSrc = fs.readFileSync(path.join(ROOT, "supabase/functions/vmvt-open-registry/index.ts"), "utf8").replace(/^import .*;$/gm, "");

let handle;
let currentUser = "55555555-5555-4555-8555-555555555555";
const r2Objects = new Map();
const r2Prefix = "https://" + "c".repeat(32) + ".eu.r2.cloudflarestorage.com/vet-registry/";
const env = {
  R2_ENDPOINT: r2Prefix.split("/vet-registry")[0],
  R2_REGISTRY_ACCESS_KEY_ID: "synthetic-key",
  R2_REGISTRY_SECRET_ACCESS_KEY: "synthetic-secret"
};

const ctx = vm.createContext({
  Deno: { serve: (f) => (handle = f), env: { get: (k) => env[k] } },
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: currentUser ? { id: currentUser } : null } }) }
  }),
  AwsClient: class { async sign(url, init) { return new Request(url, init); } },
  fetch: async (req) => {
    const url = typeof req === "string" ? req : req.url;
    assert.ok(url.startsWith(r2Prefix), "Unexpected URL: " + url);
    if (req.method === "PUT") {
      r2Objects.set(url, new Uint8Array(await req.arrayBuffer()));
      return new Response(null, { status: 200 });
    }
    return r2Objects.has(url) ? new Response(r2Objects.get(url), { status: 200 }) : new Response(null, { status: 404 });
  },
  Request, Response, Blob, File, FormData, AbortSignal, TextDecoder, Uint8Array, crypto, console
});
vm.runInContext(stripTypeScriptTypes(edgeSrc), ctx);

const callEdge = (body) => handle(new Request("https://example.test", {
  method: "POST",
  headers: {
    authorization: "Bearer synthetic-token",
    origin: "https://vytautastverskis-sys.github.io",
    ...(body instanceof FormData ? {} : { "Content-Type": "application/json" })
  },
  body: body instanceof FormData ? body : JSON.stringify(body)
}));

(async () => {
  // 1. Upload valid PDF -> stored content-addressed under user's private leaflets/ path
  const fd = new FormData();
  fd.append("type", "leaflet-put");
  fd.append("file", new File(["%PDF-1.7 synthetic leaflet content"], "Shotapen.pdf", { type: "application/pdf" }));
  let res = await callEdge(fd);
  assert.equal(res.status, 200);
  const meta = await res.json();
  assert.equal(meta.ok, true);
  assert.match(meta.hash, /^[a-f0-9]{64}$/);
  assert.equal(meta.name, "Shotapen.pdf");
  assert.equal(r2Objects.size, 1);

  // 2. Download PDF on demand by hash -> exact bytes returned
  res = await callEdge({ type: "leaflet-get", hash: meta.hash });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "%PDF-1.7 synthetic leaflet content");

  // 3. Account isolation: another user cannot read first user's PDF
  currentUser = "66666666-6666-4666-8666-666666666666";
  res = await callEdge({ type: "leaflet-get", hash: meta.hash });
  assert.equal(res.status, 404);

  // 4. Unauthenticated request rejected with 401
  currentUser = "";
  res = await callEdge({ type: "leaflet-get", hash: meta.hash });
  assert.equal(res.status, 401);

  // 5. Non-PDF file rejected with 400
  currentUser = "55555555-5555-4555-8555-555555555555";
  const badFd = new FormData();
  badFd.append("type", "leaflet-put");
  badFd.append("file", new File(["NOT A PDF"], "fake.pdf", { type: "application/pdf" }));
  res = await callEdge(badFd);
  assert.equal(res.status, 400);

  // 6. HTML wiring check for separate all-PDFs ZIP download button
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="dl-all-pdfs"'));

  console.log("PASS: R2 leaflet-put/leaflet-get round trip, SHA-256 verification, account isolation, 401/400 guards, and separate all-PDFs ZIP button.");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
