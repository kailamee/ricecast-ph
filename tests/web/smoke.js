// Smoke test: runs the real website scripts in a Node sandbox.
// Checks default place selection, page rendering, forecast values,
// data notices, and formatting.
//
// Run:
//   node tests/web/smoke.js
//   node tests/web/smoke.js --live
//   node tests/web/smoke.js --stale
//   node tests/web/smoke.js --cebu-first

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const WEB = path.join(__dirname, "..", "..", "web");
const args = new Set(process.argv.slice(2));
const LIVE = args.has("--live");
const STALE = args.has("--stale");
const PREFS = args.has("--cebu-first")
    ? ["Cebu", "Philippines"]
    : null;

/* ---------- Minimal DOM ---------- */

const els = {};

function el(id) {
    if (!els[id]) {
        els[id] = {
            id,
            innerHTML: "",
            value: "",
            disabled: false,
            dataset: {},
            _attrs: {},
            _ls: {},
            classList: {
                _s: new Set(),
                add(c) { this._s.add(c); },
                remove(c) { this._s.delete(c); },
                toggle(c, f) {
                    const on = f === undefined ? !this._s.has(c) : !!f;
                    on ? this._s.add(c) : this._s.delete(c);
                    return on;
                },
                contains(c) { return this._s.has(c); },
            },
            setAttribute(k, v) { this._attrs[k] = String(v); },
            getAttribute(k) {
                return k in this._attrs ? this._attrs[k] : null;
            },
            removeAttribute(k) { delete this._attrs[k]; },
            addEventListener(t, f) {
                (this._ls[t] = this._ls[t] || []).push(f);
            },
            appendChild() { },
            remove() { },
            click() { },
            focus() { },
            closest() { return null; },
        };
    }

    return els[id];
}

const document = {
    title: "",
    querySelector(sel) {
        return el(sel.replace(/^#/, ""));
    },
    getElementById(id) {
        return el(id);
    },
    querySelectorAll() {
        return [];
    },
    createElement() {
        return el("created-" + Math.random());
    },
    addEventListener() { },
    body: el("body"),
};

/* ---------- Local storage ---------- */

const storage = {};

if (PREFS) {
    storage["ricecast.places"] = JSON.stringify(PREFS);
}

const localStorage = {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => {
        storage[k] = String(v);
    },
};

/* ---------- Browser stubs ---------- */

const hashListeners = [];
const location = { hash: "" };

const windowStub = {
    addEventListener(t, f) {
        if (t === "hashchange") hashListeners.push(f);
    },
    scrollTo() { },
    matchMedia: () => ({
        matches: false,
        addEventListener() { },
    }),
};

/* ---------- Chart stub ---------- */

const charts = [];

class ChartStub {
    constructor(canvas, config) {
        this.config = config;
        this.canvas = canvas;
        charts.push(this);
    }

    destroy() {
        this.destroyed = true;
    }
}

ChartStub.defaults = {
    font: {},
    color: "",
};

/* ---------- Simulated Supabase rows ---------- */

/* Returns the rows of one kind of rice, like the real database filtered by commodity. */
const supabaseRows = (commodityName) => {
    const prices = JSON.parse(
        fs.readFileSync(
            path.join(WEB, "data", "prices.json"),
            "utf8"
        )
    );

    const rows = [];
    const part = prices.commodities
        ? Object.values(prices.commodities).find((c) => c.commodity === commodityName)
        : (commodityName === prices.commodity ? prices : null);

    if (!part) return rows;

    Object.entries(part.locations).forEach(([loc, list]) => {
        list.forEach((x) => {
            rows.push({
                location: loc,
                price_date: x.date,
                price: x.price,
            });
        });
    });

    return rows;
};

/* ---------- Fetch simulation ---------- */

async function fakeFetch(url) {
    if (url.includes("supabase.co")) {
        const m = url.match(/[?&]commodity=eq\.([^&]+)/);
        assert.ok(m, "the Supabase query must ask for one kind of rice (commodity=eq.)");
        const commodityName = decodeURIComponent(m[1]);

        if (!LIVE) {
            throw new TypeError("network down");
        }

        return {
            ok: true,
            status: 200,
            json: async () => supabaseRows(commodityName),
        };
    }

    const file = path.join(WEB, url);

    if (!fs.existsSync(file)) {
        return {
            ok: false,
            status: 404,
            json: async () => {
                throw new Error("404");
            },
        };
    }

    const data = JSON.parse(
        fs.readFileSync(file, "utf8")
    );

    if (STALE && url.endsWith("forecasts.json")) {
        data.locations.Philippines.previous_month = "2026-10";
        if (data.commodities && data.commodities.regular) {
            data.commodities.regular.locations.Philippines.previous_month = "2026-10";
        }
    }

    return {
        ok: true,
        status: 200,
        json: async () => data,
    };
}

/* ---------- Sandbox ---------- */

const sandbox = {
    console,
    window: null,
    document,
    localStorage,
    location,
    Chart: ChartStub,
    fetch: fakeFetch,
    Blob: class {
        constructor(p) {
            this.p = p;
        }
    },
    URL: {
        createObjectURL: () => "blob:x",
        revokeObjectURL() { },
    },
    setTimeout,
    Promise,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Number,
    String,
    Map,
    Set,
    Intl,
    encodeURIComponent,
    Error,
    TypeError,
};

sandbox.window = Object.assign(windowStub, {
    document,
    localStorage,
    location,
    Chart: ChartStub,
    fetch: fakeFetch,
});

sandbox.window.window = sandbox.window;

Object.assign(sandbox, windowStub, {
    window: sandbox.window,
});

const ctx = vm.createContext(sandbox);

const runFile = (f) =>
    vm.runInContext(
        fs.readFileSync(path.join(WEB, f), "utf8"),
        ctx,
        { filename: f }
    );

/* ---------- Helpers ---------- */

const tick = () =>
    new Promise((resolve) => setTimeout(resolve, 0));

async function settle() {
    for (let i = 0; i < 20; i++) {
        await tick();
    }
}

function go(hash) {
    location.hash = hash;
    charts.length = 0;
    hashListeners.forEach((f) => f());
}

function viewHtml() {
    return el("view").innerHTML;
}

function assertClean(html, where) {
    [
        "NaN",
        "undefined",
        "[object Object]",
        "null</",
        ">null<",
    ].forEach((bad) => {
        assert.ok(
            !html.includes(bad),
            `${where}: found "${bad}" in rendered output`
        );
    });
}

const RR_peso = (v) => "₱" + Number(v).toFixed(2);

/* ---------- Run tests ---------- */

(async () => {
    runFile("js/config.js");
    runFile("js/logic.js");
    runFile("js/data.js");
    runFile("js/app.js");

    await settle();

    const mode = [
        LIVE ? "live" : "saved",
        STALE ? "stale" : "fresh",
        PREFS ? "cebu-first" : "default",
    ].join(", ");

    console.log(`\nSmoke test (${mode})`);

    // Default place selection
    const chipHtml = el("places").innerHTML;

    if (PREFS) {
        assert.ok(
            /data-id="Cebu" aria-pressed="true"/.test(chipHtml),
            "Cebu should be selected from saved preference"
        );

        assert.equal(
            el("headline").value,
            "Cebu",
            "Cebu should be the headline when first in the saved list"
        );
    } else {
        assert.ok(
            /data-id="Philippines" aria-pressed="true"/.test(chipHtml),
            "Philippines must be the default selection"
        );

        assert.ok(
            !/data-id="Cebu" aria-pressed="true"/.test(chipHtml),
            "Cebu must not be selected by default"
        );

        assert.ok(
            el("addPlace").innerHTML.includes('value="Cebu"'),
            "Cebu should be available in Add Place"
        );
    }

    console.log("  ok  default place selection");

    // Data source and freshness notices
    const dash = viewHtml();

    if (LIVE) {
        assert.ok(
            !dash.includes("Saved copy in use"),
            "live mode must not show the saved-copy notice"
        );
    } else {
        assert.ok(
            dash.includes("Saved copy in use"),
            "saved mode must show the saved-copy notice"
        );
    }

    if (STALE) {
        assert.ok(
            dash.includes("Forecast out of date for Philippines"),
            "stale forecast must be flagged"
        );
    } else {
        assert.ok(
            !dash.includes("Forecast out of date"),
            "fresh forecast must not be flagged"
        );
    }

    console.log("  ok  data source and forecast freshness notices");

    // Every view renders without formatting errors
    const views = [
        "#dashboard",
        "#history",
        "#trends",
        "#forecast",
        "#model",
        "#about",
    ];

    for (const v of views) {
        go(v);

        const html = viewHtml();

        assertClean(html, v);

        assert.ok(
            html.length > 500,
            `${v} rendered almost nothing`
        );

        console.log(
            `  ok  ${v} renders (${html.length} characters, ${charts.length} chart(s))`
        );
    }

    // Dashboard checks
    go("#dashboard");

    let h = viewHtml();

    const headline = PREFS ? "Cebu" : "Philippines";

    assert.ok(
        h.includes(`${headline}: Latest Price`),
        "dashboard KPI title must name the headline place"
    );

    assert.ok(
        h.includes("₱49.80") || h.includes("₱49.37"),
        "latest price must be shown"
    );

    assert.ok(
        h.includes("Forecast for Dec 2026"),
        "forecast month label must be Dec 2026"
    );

    assert.ok(
        h.includes("Gap vs Philippines"),
        "gap column must be labeled against the reference"
    );

    if (PREFS) {
        assert.ok(
            h.includes("Cebu") && h.includes("Gap vs Philippines"),
            "Cebu compare row must render"
        );
    }

    assert.ok(
        h.includes("Print Report"),
        "print button must exist"
    );

    const dashChart = charts.find(
        (c) => c.canvas.id === "c-dash"
    );

    assert.ok(
        dashChart,
        "dashboard chart must be created"
    );

    const labels = dashChart.config.data.labels;

    assert.equal(
        labels[labels.length - 1],
        "Dec 2026",
        "dashboard chart must extend to the forecast month"
    );

    const names = dashChart.config.data.datasets.map(
        (d) => d.label
    );

    assert.ok(
        names.includes("Philippines estimate"),
        "Philippines estimate must be plotted"
    );

    if (PREFS) {
        assert.ok(
            names.includes("Cebu estimate") && names.includes("Cebu"),
            "Cebu line and estimate must be plotted"
        );
    }

    console.log("  ok  dashboard numbers, labels and chart datasets");

    // History checks
    go("#history");

    h = viewHtml();

    const tableHtml = el("tbl").innerHTML;

    const rowCount =
        (tableHtml.match(/<tr>/g) || []).length - 1;

    assert.equal(
        rowCount,
        107,
        "history table must list all 107 months for the full range"
    );

    assert.ok(
        h.includes("Newest First") && h.includes("Download CSV"),
        "history controls must exist"
    );

    console.log("  ok  history table lists 107 months");

    // Trends checks
    go("#trends");

    h = viewHtml();

    assert.ok(
        h.includes("Increasing"),
        "Cebu trend should read Increasing"
    );

    assert.ok(
        h.includes("Relatively Stable"),
        "Philippines trend should read Relatively Stable"
    );

    assert.ok(
        h.includes("11 months") && h.includes("Partial year"),
        "2026 must be flagged as a partial year"
    );

    console.log("  ok  trends labels and partial-year flag");

    // Forecast checks
    go("#forecast");

    h = viewHtml();

    if (PREFS) {
        assert.ok(
            h.includes("Naive (last price)"),
            "Cebu selected model must be the last-price baseline"
        );
    } else {
        assert.ok(
            h.includes("₱49.87"),
            "Philippines estimate must be ₱49.87"
        );

        assert.ok(
            h.includes("Random Forest Regression"),
            "Philippines selected model must be named"
        );
    }

    assert.ok(
        h.includes("80% range") || h.includes("80% Range"),
        "80% range must be shown"
    );

    console.log("  ok  forecast values and model name");

    // Model page checks
    go("#model");

    h = viewHtml();

    assert.ok(
        !/R²|R2/.test(h),
        "the page must not show R-squared, which the pipeline does not compute"
    );

    assert.ok(
        h.includes("No model beat the last-price baseline for Cebu"),
        "Cebu baseline statement must be shown"
    );

    assert.ok(
        h.includes("Selected"),
        "selected model must be marked"
    );

    console.log("  ok  model page is honest and free of unsupported metrics");

    // Kind of rice (commodity) selector
    const prices = JSON.parse(fs.readFileSync(path.join(WEB, "data", "prices.json"), "utf8"));
    const kinds = prices.commodities ? Object.keys(prices.commodities) : ["regular"];
    const sel = el("commoditySelect");

    assert.ok(
        kinds.every((k) => sel.innerHTML.includes(`value="${k}"`)),
        "the Commodity dropdown must list every kind of rice in the data"
    );

    for (const k of kinds.slice().reverse()) {
        const c = prices.commodities ? prices.commodities[k] : prices;
        const label = c.label || "Regular-milled rice, 1 kg";
        sel.value = k;
        (sel._ls.change || []).forEach((f) => f({ target: sel }));
        await settle();

        for (const v of views) {
            go(v);
            assertClean(viewHtml(), `${v} (${k})`);
        }

        go("#dashboard");
        h = viewHtml();
        assert.ok(h.includes(label.charAt(0).toLowerCase() + label.slice(1)), `dashboard must name ${label}`);
        const latest = c.locations.Philippines[c.locations.Philippines.length - 1].price;
        assert.ok(h.includes(RR_peso(latest)), `dashboard must show the latest ${k} price ${RR_peso(latest)}`);

        go("#history");
        const rowsShown = (el("tbl").innerHTML.match(/<tr>/g) || []).length - 1;
        assert.equal(rowsShown, 107, `${k}: history table must list 107 months`);

        go("#forecast");
        const fc = JSON.parse(fs.readFileSync(path.join(WEB, "data", "forecasts.json"), "utf8"));
        const fcPart = fc.commodities ? fc.commodities[k] : fc;
        const place = PREFS ? "Cebu" : "Philippines";
        const est = fcPart.locations[place].horizons[0].forecast;
        assert.ok(viewHtml().includes(RR_peso(est)), `${k}: forecast must show ${RR_peso(est)} for ${place}`);

        console.log(`  ok  ${label}: every page renders, latest ${RR_peso(latest)}, ${place} estimate ${RR_peso(est)}`);
    }

    console.log("\nAll smoke checks passed.");
})().catch((e) => {
    console.error("\nSMOKE TEST FAILED:", e.message);
    process.exit(1);
});