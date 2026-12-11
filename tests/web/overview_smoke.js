// Checks the landing page: one "Open Dashboard" button, and live cards render from the data.
// Run:  node tests/web/overview_smoke.js
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const WEB = path.join(__dirname, "..", "..", "web");

const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
const buttons = (html.match(/>Open Dashboard</g) || []).length;
assert.equal(buttons, 1, `index.html must contain exactly one "Open Dashboard" button, found ${buttons}`);
assert.ok(/class="btn pri big-btn" href="app.html">Open Dashboard</.test(html), "the one button must link to app.html");
const heroIdx = html.indexOf("Open Dashboard");
assert.ok(html.slice(heroIdx, heroIdx + 200).includes("How It Works"), "How It Works must sit beside the Open Dashboard button");
console.log("ok  exactly one Open Dashboard button, beside How It Works");

const feats = (html.match(/<h3>[^<]+<\/h3>/g) || []).map((x) => x.slice(4, -5));
assert.equal(feats.length, 4, "four feature cards expected");
feats.forEach((t) => {
  const small = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with", "from"]);
  const words = t.split(" ");
  words.forEach((w, i) => {
    if (i > 0 && small.has(w)) return;
    assert.equal(w[0], w[0].toUpperCase(), `"${w}" in "${t}" should be capitalized`);
  });
});
console.log("ok  feature titles use Title Case:", feats.join(" | "));

const ov = { innerHTML: "" };
const els = { live: ov };
const sandbox = { console, setTimeout, Promise, JSON, Math, Object, Array, Number, String, Map, Set, Intl, Date, Error, TypeError, Boolean,
  document: { getElementById: (id) => els[id] || (els[id] = { innerHTML: "" }) },
  localStorage: { getItem: () => null, setItem() {} },
  fetch: async (url) => {
    if (url.includes("supabase.co")) throw new TypeError("offline");
    const f = path.join(WEB, url);
    const d = JSON.parse(fs.readFileSync(f, "utf8"));
    return { ok: true, status: 200, json: async () => d };
  } };
sandbox.window = sandbox; const ctx = vm.createContext(sandbox);
const run = (f) => vm.runInContext(fs.readFileSync(path.join(WEB, f), "utf8"), ctx, { filename: f });
run("js/config.js"); run("js/logic.js"); run("js/data.js"); run("js/overview.js");
(async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 0));
  const out = ov.innerHTML;
  assert.ok(out.includes("₱49.80") && out.includes("₱49.37"), "latest prices must show");
  assert.ok(out.includes("Estimate for Dec 2026"), "estimate month must show");
  assert.ok(out.includes("Showing the saved copy"), "offline mode must say a saved copy is shown");
  assert.ok(!/NaN|undefined/.test(out), "no NaN or undefined on the landing page");
  console.log("ok  landing cards show latest prices and the Dec 2026 estimate (saved copy notice shown)");
  console.log("\nLanding page checks passed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
