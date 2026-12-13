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
const location = { hash: "", search: "", origin: "http://localhost:5500", pathname: "/app.html", href: "http://localhost:5500/app.html" };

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
    URLSearchParams,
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
        "#help",
        "#privacy",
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

    if (PREFS) {
        // Comparing: every row shows a number in Price Difference, never the word "Reference".
        assert.ok(h.includes("Price Difference") && h.includes("Latest Prices Side by Side"), "the comparison column must be shown");
        assert.ok(h.includes("vs Philippines") && h.includes("vs Cebu"), "both rows must show their difference from the other place");
        assert.ok(!h.includes(">Reference<"), "no row may show only the word Reference");
    } else {
        assert.ok(!h.includes("Price Difference") && !h.includes("Reference"), "with one place there is no difference column");
    }
    assert.ok(!h.includes("Copy Link"), "Copy Link must be gone from the chart");
    assert.ok(h.includes('class="big val-actual"') && h.includes('class="big val-est"'), "actual and estimate numbers must have different colours");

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
    } else {
        const est = dashChart.config.data.datasets.find((d) => d.label === "Philippines estimate");
        assert.equal(est.borderColor, "#6D4AE0", "the estimate must be purple, not the actual-price colour");
    }

    // Month labels follow a steady pattern (every January for long periods).
    const tickCb = dashChart.config.options.scales.x.ticks.callback;
    assert.equal(tickCb(0, 0), "Jan 2018", "the first label must be Jan 2018");
    assert.equal(tickCb(0, 1), null, "Feb 2018 must not be labelled on a nine-year chart");
    assert.equal(tickCb(0, 12), "Jan 2019", "every January must be labelled");
    assert.equal(dashChart.config.options.elements.line.cubicInterpolationMode, "monotone", "lines must not overshoot between months");

    // A date range that ends before the latest month must not show the estimate (no jump to Dec 2026).
    sandbox.window.RICECAST.setRange("2023-05", "2026-05");
    const cut = charts.filter((c) => c.canvas.id === "c-dash").pop();
    const cutLabels = cut.config.data.labels;
    assert.equal(cutLabels[cutLabels.length - 1], "May 2026", "the chart must end at the range end, without the estimate");
    assert.ok(!cut.config.data.datasets.some((d) => /estimate/.test(d.label)), "no estimate line when the range ends earlier");
    sandbox.window.RICECAST.setRange(null, null);

    console.log("  ok  dashboard numbers, labels and chart datasets");

    // History checks
    go("#history");

    h = viewHtml();

    const yearRows = (html) => (html.match(/class="year-row"/g) || []).length;
    const placesShown = PREFS ? 2 : 1;

    assert.equal(yearRows(h), 9 * placesShown, "price records must list 2018 to 2026 for each selected place");
    assert.ok(h.includes("Download CSV") && h.includes("Price Records"), "history records and download must exist");
    assert.ok(!h.includes('id="tbl"') && !h.includes('id="yFrom"'), "the monthly table and the chart's own year selects must be gone");
    assert.ok(h.includes('id="fullRecords"') && h.includes("View Full Records") && h.includes('id="recordsDialog"') && h.includes('id="recordsPrint"'),
        "View Full Records, its pop-up and its Print button must exist");
    assert.ok(!h.includes('id="recordsCsv"'), "the records pop-up must not repeat Download CSV");
    assert.ok(h.indexOf("history-stats-grid") < h.indexOf("history-chart-card"), "Highest / Lowest / Average must come before the chart");
    assert.ok(h.includes('class="val-high"') && h.includes('class="val-low"'), "highest and lowest must have their own colours");

    // The date range in the top bar applies to the whole page.
    sandbox.window.RICECAST.setRange("2024-01", "2024-12");
    h = viewHtml();
    assert.equal(yearRows(h), placesShown, "only 2024 must be listed for the range Jan 2024 to Dec 2024");
    assert.ok(h.includes("Jan 2024 – Dec 2024"), "the chosen range must be shown");
    const histChart = charts.filter((c) => c.canvas.id === "c-hist").pop();
    assert.equal(histChart.config.data.labels.length, 12, "the chart must show the 12 months of the range");
    sandbox.window.RICECAST.setRange(null, null);

    console.log("  ok  history records follow the top-bar date range");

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

    const yearsChart = charts.find((c) => c.canvas.id === "c-years");
    assert.ok(
        yearsChart.config.data.labels.includes("2026 (partial)"),
        "2026 must be marked as a partial year on the chart"
    );
    assert.ok(!h.includes("For the yearly lowest"), "the extra notes must be gone");

    console.log("  ok  trends labels and partial-year flag");

    // Forecast checks
    go("#forecast");

    h = viewHtml();

    if (PREFS) {
        assert.ok(h.includes("How Last Month&#39;s Price works"), "the steps must explain the method actually used (Last Month's Price)");
    } else {
        assert.ok(h.includes("₱49.87"), "Philippines estimate must be ₱49.87");
        assert.ok(h.includes("<b>Random Forest</b>"), "Philippines method must be named");
        // the worked example uses the real numbers: ₱49.80 + ₱0.07 = ₱49.87, and the 300 trees
        assert.ok(h.includes("Ask 300 decision trees") && h.includes("₱0.07"), "the calculation must show the real change");
        assert.ok(/Change last month \(\w{3} \d{4} to \w{3} \d{4}\)/.test(h), "the inputs the method used must be listed");
    }

    assert.ok(h.includes("What does the likely range mean?") && h.includes("How was this estimate calculated?"),
        "the two explanations must be available as buttons");
    assert.ok((h.match(/<details class="explain">/g) || []).length === 2 && !h.includes('<details class="explain" open'),
        "the explanations must be closed until the visitor opens them");
    assert.ok(h.includes("8 in 10 chance"), "the likely range must be explained in plain words");
    assert.ok(!h.includes("What Each Method Expects"), "method comparison belongs on Forecast Accuracy, not here");
    assert.ok(!h.includes("fc-strip") && !h.includes("How accurate is this?"), "the method summary under the chart must be gone");

    ["Dec 2026", "Jan 2027", "Feb 2027"].forEach((m) =>
        assert.ok(h.includes(`: ${m}</span>`), `a forecast card for ${m} must be shown`));

    console.log("  ok  forecast values, likely range and step-by-step calculation");

    // Model page checks
    go("#model");

    h = viewHtml();

    assert.ok(
        !/R²|R2/.test(h),
        "the page must not show R-squared, which the pipeline does not compute"
    );

    // The model page shows the selected places: Philippines by default, Cebu once it is added.
    if (PREFS) {
        assert.ok(h.includes("Cebu · ") && h.includes("Last Month&#39;s Price</b> method used"), "Cebu must be shown with the method used");
    } else {
        assert.ok(h.includes("Philippines · ") && !h.includes("Cebu") && h.includes("<b>Random Forest</b> method used"),
            "only the Philippines must be shown by default, with its method");
    }
    assert.ok(!h.includes("No method beat") && !h.includes("made the best estimates") && !h.includes("A shorter bar is better"),
        "the long descriptions must be gone");
    assert.ok((h.match(/<details class="explain">/g) || []).length === 2, "The Methods We Compared and How We Tested must be closed dropdowns");
    assert.ok(h.includes("Simple Rules") && h.includes("Machine Learning") && h.includes("Guess = the latest price"),
        "methods must be grouped and say how they guess");

    assert.ok(
        h.includes("Selected") && h.includes("The Methods We Compared") && h.includes("300 decision trees"),
        "selected model must be marked and the methods explained"
    );
    assert.ok(h.includes("Random Forest Regression") && h.includes("Naive (last price)"), "technical names must still be listed");

    console.log("  ok  model page is honest and free of unsupported metrics");

    go("#help");
    h = viewHtml();
    assert.ok(!h.includes("Quick Start") && h.includes('<details class="explain" id="glossary">'), "Quick Start removed; glossary is a dropdown");
    go("#about");
    h = viewHtml();
    assert.ok(!h.includes("Who Made It") && !h.includes("scikit-learn") && h.includes("<h1>About</h1>"), "About must be titled About, without the team and tools box");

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
        // Labels are shown in title case: "Regular-Milled Rice, 1 kg"
        const label = String(c.label || "Regular-milled rice, 1 kg").replace(/(^|[\s-])([a-z])/g, (m, p, x) => p + x.toUpperCase()).replace(/\b1 Kg\b/, "1 kg");
        sel.value = k;
        (sel._ls.change || []).forEach((f) => f({ target: sel }));
        await settle();

        for (const v of views) {
            go(v);
            assertClean(viewHtml(), `${v} (${k})`);
        }

        go("#dashboard");
        h = viewHtml();
        assert.ok(h.includes(label), `dashboard must name ${label}`);
        const latest = c.locations.Philippines[c.locations.Philippines.length - 1].price;
        assert.ok(h.includes(RR_peso(latest)), `dashboard must show the latest ${k} price ${RR_peso(latest)}`);

        go("#history");
        assert.equal(yearRows(viewHtml()), 9 * placesShown, `${k}: price records must list every year`);

        go("#forecast");
        const fc = JSON.parse(fs.readFileSync(path.join(WEB, "data", "forecasts.json"), "utf8"));
        const fcPart = fc.commodities ? fc.commodities[k] : fc;
        const place = PREFS ? "Cebu" : "Philippines";
        const est = fcPart.locations[place].horizons[0].forecast;
        assert.ok(viewHtml().includes(RR_peso(est)), `${k}: forecast must show ${RR_peso(est)} for ${place}`);

        console.log(`  ok  ${label}: every page renders, latest ${RR_peso(latest)}, ${place} estimate ${RR_peso(est)}`);
    }

    // Next 3 Months: the chart follows the top-bar date range.
    go("#forecast");
    sandbox.window.RICECAST.setRange("2024-01", "2024-12");
    let fcChart = charts.filter((c) => c.canvas.id === "c-fc").pop();
    assert.equal(fcChart.config.data.labels.length, 12, "Next 3 Months chart must show only the chosen months");
    assert.equal(fcChart.config.data.datasets.length, 1, "no estimates when the range ends before the latest month");
    assert.ok(viewHtml().includes('data-state="range-note"'), "the page must explain why the estimates are hidden");
    sandbox.window.RICECAST.setRange("2025-01", null);
    fcChart = charts.filter((c) => c.canvas.id === "c-fc").pop();
    assert.equal(fcChart.config.data.labels[0], "Jan 2025", "the chart must start at the range start");
    assert.equal(fcChart.config.data.datasets.length, 4, "estimates are shown when the range reaches the latest month");
    sandbox.window.RICECAST.setRange(null, null);
    console.log("  ok  Next 3 Months chart follows the date range");

    // Send Feedback page and search.
    go("#feedback");
    let fh = viewHtml();
    assert.ok(fh.includes('id="feedbackForm"') && fh.includes('id="fbEmail"') && fh.includes('name="botcheck"'), "the feedback page must have the form, optional email and spam trap");
    go("#help");
    assert.ok(viewHtml().includes('href="#feedback"') && !viewHtml().includes('id="feedbackForm"'), "Help links to the feedback page instead of holding the form");
    const found = sandbox.window.RICECAST.searchItems();
    const has = (type, label) => found.some((x) => x.type === type && x.label === label);
    assert.ok(has("Page", "Send Feedback") && has("Place", "Cebu") && has("Glossary", "Actual price") && has("Action", "View Full Records"),
        "search must find pages, places, glossary words and actions");
    console.log("  ok  feedback page and search items");

    console.log("\nAll smoke checks passed.");
})().catch((e) => {
    console.error("\nSMOKE TEST FAILED:", e.message);
    process.exit(1);
});