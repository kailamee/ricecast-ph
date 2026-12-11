// Checks the redesigned landing page (web/index.html + web/js/overview.js).
// Run:  node tests/web/overview_smoke.js
//
// 1. Every "Go to Dashboard" button links to app.html.
// 2. Feature and method card titles use Title Case.
// 3. overview.js shows the latest Philippines and Cebu prices from the database
//    (the database reply is simulated from web/data/prices.json, the same PSA data).
// 4. If the database cannot be reached, the page says so instead of showing wrong numbers.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const WEB = path.join(__dirname, "..", "..", "web");
const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");

/* ---------- Static checks on index.html ---------- */

const buttons = html.match(/<a[^>]*class="primary-button"[^>]*>\s*Go to Dashboard/g) || [];
assert.ok(buttons.length >= 1, "index.html must contain a \"Go to Dashboard\" button");
buttons.forEach((b) => assert.ok(b.includes('href="app.html"'), "every Go to Dashboard button must link to app.html"));
console.log(`ok  ${buttons.length} "Go to Dashboard" button(s), all linking to app.html`);

["priceChart", "chart-loading", "ph-price", "ph-date", "cebu-price", "cebu-date"].forEach((id) => {
    assert.ok(html.includes(`id="${id}"`), `index.html must have the element #${id} that overview.js uses`);
});
console.log("ok  all elements used by overview.js exist in index.html");

assert.ok(html.includes('src="images/logo.png"'), "the existing logo must be used");
assert.ok(/PSA OpenSTAT/.test(html), "the data source must be named");

const titles = (html.match(/<h3>[^<]+<\/h3>/g) || []).map((x) => x.slice(4, -5).trim());
assert.ok(titles.length >= 4, "at least four feature cards expected");
const small = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with", "from"]);
titles.forEach((t) => {
    t.split(/\s+/).forEach((w, i) => {
        if (i > 0 && small.has(w)) return;
        assert.equal(w[0], w[0].toUpperCase(), `"${w}" in "${t}" should be capitalized`);
    });
});
console.log("ok  card titles use Title Case:", titles.join(" | "));

/* ---------- Run overview.js in a small fake browser ---------- */

const saved = JSON.parse(fs.readFileSync(path.join(WEB, "data", "prices.json"), "utf8"));
const records = [];
Object.entries(saved.locations).forEach(([location, rows]) => {
    rows.forEach((r) => records.push({ location, price_date: r.date, price: r.price }));
});
const lastOf = (loc) => saved.locations[loc][saved.locations[loc].length - 1];

function fakeElement() {
    const cls = new Set();
    return {
        textContent: "",
        classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    };
}

async function runOverview(online) {
    const els = {};
    const charts = [];
    const errors = [];
    const sandbox = {
        console: { log() { }, warn() { }, error: (...a) => errors.push(a.join(" ")) },
        setTimeout, Promise, JSON, Math, Object, Array, Number, String, Map, Set, Date, Error, TypeError,
        document: { getElementById: (id) => els[id] || (els[id] = fakeElement()) },
        Chart: function (canvas, cfg) { charts.push(cfg); },
        fetch: async (url) => {
            if (!online) throw new TypeError("offline");
            assert.ok(url.includes("/rest/v1/rice_historical_prices"), "overview.js must read the historical prices table");
            assert.ok(url.includes("commodity=eq." + encodeURIComponent("Rice, Regular-Milled, 1 KG")),
                "overview.js must ask for regular-milled rows only");
            return { ok: true, status: 200, json: async () => records };
        },
    };
    sandbox.window = sandbox;
    const ctx = vm.createContext(sandbox);
    ["js/config.js", "js/overview.js"].forEach((f) =>
        vm.runInContext(fs.readFileSync(path.join(WEB, f), "utf8"), ctx, { filename: f }));
    for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 0));
    return { els, charts, errors };
}

(async () => {
    // Online: latest prices and chart.
    const on = await runOverview(true);
    const ph = lastOf("Philippines");
    const cebu = lastOf("Cebu");
    const peso = (p) => "₱" + Number(p).toFixed(2);

    assert.equal(on.els["ph-price"].textContent, peso(ph.price), "Philippines latest price must show");
    assert.equal(on.els["cebu-price"].textContent, peso(cebu.price), "Cebu latest price must show");
    assert.equal(on.els["ph-date"].textContent, "Nov 2026", "Philippines latest month must show");
    assert.equal(on.els["cebu-date"].textContent, "Nov 2026", "Cebu latest month must show");
    assert.equal(on.charts.length, 1, "one preview chart must be drawn");

    const ds = on.charts[0].data.datasets;
    assert.equal(ds.map((d) => d.label).join(","), "Philippines,Cebu", "chart must have Philippines and Cebu lines");
    ds.forEach((d) => assert.equal(d.data.filter((v) => v !== null).length, 107, `${d.label} must plot 107 months`));
    assert.ok(on.els["chart-loading"].classList.contains("hidden"), "loading message must be hidden once the chart is drawn");
    assert.equal(on.errors.length, 0, "no console errors when the database answers");
    console.log(`ok  latest prices shown (Philippines ${peso(ph.price)}, Cebu ${peso(cebu.price)}, Nov 2026), chart has 107 months per place`);

    // Offline: an honest message, no numbers.
    const off = await runOverview(false);
    assert.equal(off.els["chart-loading"].textContent, "Historical prices are temporarily unavailable.",
        "offline mode must say prices are unavailable");
    assert.equal(off.els["ph-price"].textContent, "", "no price may be shown when the database is unreachable");
    assert.equal(off.charts.length, 0, "no chart may be drawn when the database is unreachable");
    console.log("ok  database unreachable: page says prices are unavailable and shows no numbers");

    console.log("\nLanding page checks passed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });