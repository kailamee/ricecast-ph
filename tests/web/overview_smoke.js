// Checks the public home page (web/index.html + web/js/overview.js).
// Run:  node tests/web/overview_smoke.js
//
// 1. index.html has the elements overview.js uses, links to the dashboard, and the real logo.
// 2. Every translated text has an English and a Filipino version.
// 3. Latest prices, estimates, record count and accuracy figure come from the data, for each kind of rice.
// 4. The language switch changes the page text.
// 5. If the database cannot be reached, the saved copy is used and the page says so.
// 6. If nothing can be loaded, the page says prices are unavailable and shows no numbers.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const WEB = path.join(__dirname, "..", "..", "web");
const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
const js = fs.readFileSync(path.join(WEB, "js", "overview.js"), "utf8");

/* ---------- 1. static checks ---------- */
["priceChart", "chart-loading", "priceRows", "kindSwitch", "langBtn", "langMenu", "menuBtn", "siteNav",
    "csvBtn", "faqMae", "sourceNote", "legalDialog"].forEach((id) =>
    assert.ok(html.includes(`id="${id}"`), `index.html must have #${id}`));
assert.ok(/href="app\.html"/.test(html), "index.html must link to the dashboard");
const inner = [...html.matchAll(/href="app\.html([^"]*)"/g)].map((m) => m[1]).filter((rest) => rest !== "");
assert.equal(inner.length, 0, `the home page must open the dashboard itself, not pages inside it: app.html${inner[0]}`);
assert.ok(!/href="app\.html#/.test(js), "overview.js must not link to pages inside the dashboard");
const navHtml = html.slice(html.indexOf('id="siteNav"'), html.indexOf("</nav>", html.indexOf('id="siteNav"')));
assert.ok(!/app\.html/.test(navHtml), "the header menu must only scroll this page (Open Dashboard is in the hero)");
assert.ok(!/href="#prices"/.test(navHtml), "the header menu must not repeat Prices (they are on the home part)");
assert.equal((html.match(/<details name="faq">/g) || []).length, 5, "FAQ answers must open one at a time");
assert.ok(!/See full price history/.test(html), "the extra dashboard button in the price card must be gone");
assert.ok(!/Cebu/.test(html + js), "the home page must not name a particular place other than the national default; places are chosen in the dashboard");
assert.ok(!/Source code on GitHub/.test(html), "the footer must not show the source code link");
assert.ok(html.includes('id="siteTop"'), "the green bar and header must be one sticky block");
assert.ok(html.includes('src="images/logo.png"'), "the real logo must be used");
assert.ok(!/capstone|academic project|\bBSIT\b|student project/i.test(html + js), "the public page must not describe itself as a school project");
console.log("ok  index.html elements, dashboard link and logo");

/* ---------- 2. translations ---------- */
const keys = [...new Set([...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map((m) => m[1]))];
keys.forEach((k) => {
    const n = (js.match(new RegExp(`[\\s{,]${k}:`, "g")) || []).length;
    assert.ok(n >= 2, `text "${k}" needs an English and a Filipino version in overview.js (found ${n})`);
});
console.log(`ok  ${keys.length} texts have English and Filipino versions`);

/* ---------- a small fake page ---------- */
const prices = JSON.parse(fs.readFileSync(path.join(WEB, "data", "prices.json"), "utf8"));
const forecasts = JSON.parse(fs.readFileSync(path.join(WEB, "data", "forecasts.json"), "utf8"));
const peso = (v) => "₱" + Number(v).toFixed(2);

function makePage(mode) {
    const listeners = {};
    const make = (props = {}) => {
        const own = {};
        const cls = new Set();
        return Object.assign({
            textContent: "", innerHTML: "", hidden: false, disabled: false, href: "", dataset: {}, _attrs: {},
            classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, f) => (f ? cls.add(c) : cls.delete(c)) },
            setAttribute(k, v) { this._attrs[k] = String(v); }, getAttribute(k) { return this._attrs[k]; },
            addEventListener(t, f) { (own[t] = own[t] || []).push(f); }, _fire(t, e) { (own[t] || []).forEach((f) => f(e)); },
            closest() { return null; }, contains() { return false; }, focus() {}, click() {}, remove() {},
        }, props);
    };
    const byId = {};
    const id = (name) => byId[name] || (byId[name] = make());

    const i18n = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => make({ dataset: { i18n: m[1] } }));
    const aria = [...html.matchAll(/data-i18n-aria="([^"]+)"/g)].map((m) => make({ dataset: { i18nAria: m[1] } }));
    const kindBtns = ["regular", "well-milled", "special"].map((k) => make({ dataset: { kind: k } }));
    const langBtns = ["en", "fil"].map((l) => make({ dataset: { lang: l } }));
    kindBtns.forEach((b) => { b.closest = () => b; });
    langBtns.forEach((b) => { b.closest = () => b; });
    const groups = { ".js-latest": [make(), make(), make()], ".js-coverage": [make(), make()], ".js-records": [make()] };
    id("langMenu").hidden = true;

    const document = {
        documentElement: make(),
        body: make({ appendChild() {} }),
        getElementById: id,
        querySelector: (s) => (s.startsWith("#") ? id(s.slice(1)) : null),
        querySelectorAll: (s) => ({
            "[data-i18n]": i18n, "[data-i18n-aria]": aria, "#kindSwitch [data-kind]": kindBtns, "#langMenu [data-lang]": langBtns,
        })[s] || groups[s] || [],
        createElement: () => make(),
        addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    };

    const store = {};
    const charts = [];
    const sandbox = {
        console: { log() {}, warn() {}, error() {} },
        setTimeout, Promise, JSON, Math, Object, Array, Number, String, Map, Set, Date, Error, TypeError, encodeURIComponent,
        document,
        localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
        Blob: class { constructor(p) { this.p = p; } },
        URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
        Chart: function (canvas, cfg) { this.cfg = cfg; this.destroy = () => {}; charts.push(cfg); },
        fetch: async (url) => {
            if (url.includes("supabase.co")) {
                if (mode !== "live") throw new TypeError("offline");
                const m = url.match(/commodity=eq\.([^&]+)/);
                assert.ok(m, "each database request must ask for one kind of rice");
                const name = decodeURIComponent(m[1]);
                const part = Object.values(prices.commodities).find((c) => c.commodity === name);
                const rows = [];
                Object.entries(part.locations).forEach(([loc, list]) => list.forEach((x) => rows.push({ location: loc, price_date: x.date, price: x.price })));
                return { ok: true, status: 200, json: async () => rows };
            }
            if (mode === "nothing") return { ok: false, status: 404, json: async () => ({}) };
            const file = path.join(WEB, url);
            if (!fs.existsSync(file)) return { ok: false, status: 404, json: async () => ({}) };
            return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
        },
    };
    sandbox.addEventListener = () => {};
    sandbox.scrollY = 0;
    sandbox.window = sandbox;
    const ctx = vm.createContext(sandbox);
    ["js/config.js", "js/overview.js"].forEach((f) =>
        vm.runInContext(fs.readFileSync(path.join(WEB, f), "utf8"), ctx, { filename: f }));
    return { id, i18n, kindBtns, langBtns, groups, charts };
}

const settle = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0)); };
const last = (kind, place) => { const l = prices.commodities[kind].locations[place]; return l[l.length - 1].price; };
const est = (kind, place) => forecasts.commodities[kind].locations[place].horizons[0].forecast;

(async () => {
    /* ---------- 3. live data ---------- */
    const p = makePage("live");
    await settle();
    let rows = p.id("priceRows").innerHTML;
    assert.ok(rows.includes(peso(last("regular", "Philippines"))), "regular-milled national price must show");
    assert.ok(!rows.includes("Cebu"), "the home page shows the Philippines only; other places are compared in the dashboard");
    assert.ok(rows.includes(peso(est("regular", "Philippines"))), "regular-milled estimate must show");
    assert.equal(p.groups[".js-latest"][0].textContent, "Nov 2026", "latest month must show");
    const recordCount = Object.values(prices.commodities).reduce((n, c) => n + Object.values(c.locations).reduce((m, rows) => m + rows.length, 0), 0);
    assert.equal(p.groups[".js-records"][0].textContent, recordCount.toLocaleString("en-US"), "record count must come from the data");
    assert.equal(p.id("faqMae").textContent, "₱0.54", "accuracy figure must come from model_metrics.json");
    assert.equal(p.id("csvBtn").disabled, false, "CSV button must be enabled once data loads");
    assert.ok(p.id("sourceNote").hidden, "no saved-copy note when the database answers");
    assert.ok(p.charts.length >= 1, "the price chart must be drawn");

    for (const kind of ["special", "well-milled"]) {
        p.id("kindSwitch")._fire("click", { target: p.kindBtns.find((b) => b.dataset.kind === kind) });
        rows = p.id("priceRows").innerHTML;
        assert.ok(rows.includes(peso(last(kind, "Philippines"))) && !rows.includes("Cebu"), `${kind} national price must show, Philippines only`);
        assert.ok(rows.includes(peso(est(kind, "Philippines"))), `${kind} estimate must show`);
    }
    console.log("ok  latest prices, estimates, record count, accuracy ₱0.54, kind switch for all 3 kinds of rice");

    /* ---------- 4. language switch ---------- */
    p.id("langMenu")._fire("click", { target: p.langBtns[1] });
    const h1 = p.i18n.find((e) => e.dataset.i18n === "h1a");
    assert.equal(h1.textContent, "Alamin ang presyo ng bigas.", "Filipino must replace the headline");
    assert.equal(p.groups[".js-latest"][0].textContent, "Nob 2026", "months must follow the language");
    p.id("langMenu")._fire("click", { target: p.langBtns[0] });
    assert.equal(h1.textContent, "Know what rice costs.", "English must come back");
    console.log("ok  English / Filipino switch");

    /* ---------- 5. database down: saved copy ---------- */
    const s = makePage("offline");
    await settle();
    assert.ok(s.id("priceRows").innerHTML.includes(peso(last("regular", "Philippines"))), "saved copy must still show prices");
    assert.equal(s.id("sourceNote").hidden, false, "the page must say the saved copy is in use");
    console.log("ok  database unreachable: saved copy shown with a notice");

    /* ---------- 6. nothing loads ---------- */
    const n = makePage("nothing");
    await settle();
    assert.equal(n.id("priceRows").innerHTML, "", "no prices may be shown when nothing loads");
    assert.ok(/unavailable/i.test(n.id("chart-loading").textContent), "the page must say prices are unavailable");
    console.log("ok  nothing loads: page says prices are unavailable");

    console.log("\nLanding page checks passed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
