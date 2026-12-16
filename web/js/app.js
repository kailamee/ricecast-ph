/* RICECAST-PH dashboard. Calculations live in logic.js and data loading in data.js. */
(function () {
    "use strict";
    const RR = window.RR;
    const C = window.CONFIG;
    const $ = (s) => document.querySelector(s);
    const esc = RR.esc;

    const PREF_KEY = "ricecast.places";
    const MAX_PLACES = 3;               // places shown on the chart at the same time
    const REF_KEY = "ricecast.reference";
    const SIDE_KEY = "ricecast.sidebarCollapsed";
    const COMMODITY_KEY = "ricecast.commodity";
    const TOUR_KEY = "ricecast.tourAsked";
    /* Places, the comparison and "guide already asked" last for this visit only (session storage),
       so every visit from the home page starts on the Philippines with the guide question.
       Changing the language reloads the page within the same visit, so nothing resets then. */
    const visit = (() => {
        try { if (window.sessionStorage) return window.sessionStorage; } catch (e) { /* blocked */ }
        return localStorage;
    })();
    const NAV = [
        ["dashboard", "Dashboard"],
        ["history", "Price History"],
        ["trends", "Price Changes"],
        ["markets", "Where to Buy Cheaper"],
        ["forecast", "Next 3 Months"],
        ["model", "Forecast Accuracy"],
        ["about", "About"],
        ["help", "Help and Glossary"],
        ["privacy", "Privacy and Terms"],
        ["feedback", "Send Feedback"],
    ];
    // Actual prices use each place's own colour (green for the Philippines). Estimates use purple.
    const EST = "#6D4AE0";
    const EST_BAND = "rgba(109, 74, 224, 0.16)";
    const EST_ZONE = "rgba(109, 74, 224, 0.07)";

    /* The forecasting methods: [method name, one-line meaning, type, plain name (simple rules only)].
       Types: "Simple rule" (a fixed formula, nothing is learned), "Statistical" (a formula whose
       settings are fitted to past prices), "Machine learning" (learns patterns from past months). */
    const METHOD = {
        "Naive (last price)": ["Naive", "Guess = the latest price", "Simple rule", "Last month's price"],
        "Naive with drift": ["Naive with Drift", "Guess = latest price + the average monthly change since 2018", "Simple rule", "Last month's price + the usual change"],
        "Seasonal naive (same month last year)": ["Seasonal Naive", "Guess = the price in the same month one year earlier", "Simple rule", "Same month last year"],
        "Exponential smoothing (damped trend)": ["Damped-Trend Exponential Smoothing", "Guess = recent prices, weighted most on the latest months, following their direction", "Statistical"],
        "Linear Regression": ["Linear Regression", "Guess = latest price + the change from one straight-line formula", "Machine learning"],
        "Random Forest Regression": ["Random Forest Regression", "Guess = latest price + the average change from 300 decision trees", "Machine learning"],
    };
    const methodName = (m) => (METHOD[m] ? METHOD[m][0] : m);
    const methodNote = (m) => (METHOD[m] ? METHOD[m][1] : "");
    const methodType = (m) => (METHOD[m] ? METHOD[m][2] : "");
    const methodPlain = (m) => (METHOD[m] && METHOD[m][3] ? METHOD[m][3] : "");
    // Small grey line under a simple rule's name, e.g. "Last month's price".
    const plainLine = (m) => (methodPlain(m) ? `<small class="plain-name">${esc(methodPlain(m))}</small>` : "");
    // Type tag after the name: Simple rule (grey), Statistical (blue) or Machine learning (purple).
    const typeChip = (m) => {
        const t = methodType(m);
        if (!t) return "";
        return `<span class="type-chip${t === "Machine learning" ? " ml" : t === "Statistical" ? " stat" : ""}">${esc(t)}</span>`;
    };

    /* How each method finds the change from one month to the next (Next 3 Months page). */
    const METHOD_HOW = {
        "Random Forest Regression": "It looks at how the price moved over the last 1, 2 and 3 months, the direction over the last 3 and 6 months, and the time of year. It then finds similar situations in past years (from January 2018) and uses the changes that followed them.",
        "Linear Regression": "It uses the same recent price movements and time of year, and fits one straight-line rule to past years to estimate the next change.",
        "Naive (last price)": "It assumes the price does not change, so the expected change is ₱0.00 each month.",
        "Naive with drift": "It adds the average monthly change over all past months to the latest price.",
        "Exponential smoothing (damped trend)": "It takes a weighted average of past prices, with the most weight on recent months, and lets the recent trend fade over time.",
        "Seasonal naive (same month last year)": "It uses the price of the same month one year earlier.",
    };
    // Feedback goes to CONFIG.FEEDBACK_EMAIL if you add one in config.js; otherwise to a GitHub issue form.
    const FEEDBACK_URL = "https://github.com/kailamee/ricecast-ph/issues/new";
    const TITLES = Object.fromEntries(NAV);
    const mq = window.matchMedia("(max-width: 860px)");

    const S = { data: null, places: [], reference: null, from: null, to: null, sort: "desc", query: "", charts: [], range: { from: null, to: null } };
    /* ---------- lookups ---------- */
    const locOf = (id) => S.data.locations.find((l) => l.id === id);
    const rowsOf = (id) => S.data.series[id] || [];
    const fcOf = (id) => (S.data.forecasts && S.data.forecasts.locations[id]) || null;
    const primary = () => S.places[0];

    /* The place that gaps are measured against. Chosen with "Compare Against" (default: Philippines). */
    const refLoc = () => {
        let id = S.reference;
        if (!id) {
            try { id = visit.getItem(REF_KEY); } catch (e) { id = null; }
        }
        const saved = S.data.locations.find((l) => l.id === id);
        if (saved) return saved;

        return S.data.locations.find((l) => l.reference) ||
            S.data.locations.find((l) => String(l.label).trim().toLowerCase() === "philippines") ||
            S.data.locations.find((l) => String(l.id).trim().toLowerCase() === "philippines") ||
            S.data.locations[0] || null;
    };

    /* The kind of rice shown on every page, in title case, e.g. "Regular-Milled Rice, 1 kg". */
    const cLabel = () => (S.data && S.data.commodity ? S.data.commodity.label : "Regular-Milled Rice, 1 kg");
    const cText = cLabel;

    const allMonths = () => RR.unionMonths(Object.values(S.data.series));
    // Language: RCLANG (js/lang.js) translates the page; charts use LANG.tr and LANG.month directly.
    const LANG = window.RCLANG || { tr: (s) => s, month: (s) => s, get: () => "en" };
    const monthText = (key) => LANG.month(RR.monthLabel(key + "-01"));
    const cls = RR.dirClass;

    /* ---------- preferences ---------- */
    function loadPlaces() {
        const ids = S.data.locations.map((l) => l.id);
        let saved = [];
        try { saved = JSON.parse(visit.getItem(PREF_KEY)) || []; } catch (e) { saved = []; }

        let list = [...new Set(saved.filter((id) => ids.includes(id)))];

        if (!list.length) {
            list = [...new Set((C.DEFAULT_SELECTION || []).filter((id) => ids.includes(id)))];
        }

        if (!list.length && ids.length) list = [ids[0]];
        S.places = list.slice(0, MAX_PLACES);
    }

    function setPlaces(list) {
        const available = new Set(S.data.locations.map((place) => place.id));
        const clean = [...new Set(list.filter((id) => available.has(id)))].slice(0, MAX_PLACES);
        if (!clean.length) return;

        S.places = clean;

        try {
            visit.setItem(PREF_KEY, JSON.stringify(S.places));
        } catch (e) {
            /* storage blocked: keep going */
        }

        renderPlaceControls();
        render();
    }

    /* Fills the "Commodity" dropdown in the top bar with the kinds of rice in the data. */
    function renderCommodityControl() {
        const el = $("#commoditySelect");
        if (!el || !S.data) return;
        const list = S.data.commodities || [];
        el.innerHTML = list.map((c) =>
            `<option value="${esc(c.key)}"${c.key === S.data.commodity.key ? " selected" : ""}>${esc(c.label)}</option>`
        ).join("");
        el.value = S.data.commodity.key;
        el.disabled = list.length < 2;
    }

    /* Loads another kind of rice and redraws the page. Places, dates and the reference stay as they are. */
    async function switchCommodity(key) {
        if (!key || (S.data && S.data.commodity && S.data.commodity.key === key)) return;
        const viewEl = $("#view");
        try {
            S.data = await RR.load(key);
        } catch (e) {
            if (viewEl) viewEl.innerHTML = `<div class="note err" data-state="error"><b>This kind of rice could not be loaded.</b><br>${esc(e.message)}</div>`;
            return;
        }
        try { localStorage.setItem(COMMODITY_KEY, S.data.commodity.key); } catch (e) { /* storage blocked */ }
        // Keep "Where to Buy Cheaper" on the same kind of rice as the top bar.
        if (["regular", "well-milled", "special"].includes(S.data.commodity.key)) MK.kind = S.data.commodity.key;
        setPlacesQuietly();
        renderCommodityControl();
        renderPlaceControls();
        renderSideData();
        render();
    }

    /* Keeps the selected places that exist in the newly loaded data. */
    function setPlacesQuietly() {
        const available = new Set(S.data.locations.map((place) => place.id));
        const kept = S.places.filter((id) => available.has(id));
        if (kept.length) S.places = kept;
        else loadPlaces();
    }

    function renderPlaceControls() {
        const placesEl = $("#places");
        const addEl = $("#addPlace");
        const headlineEl = $("#headline"); // Optional: some toolbar layouts omit this control.
        const referenceEl = $("#refSel");

        if (placesEl) {
            placesEl.innerHTML = S.places.map((id) => {
                const place = locOf(id);
                if (!place) return "";

                return `<button type="button" class="chip" data-id="${esc(id)}" aria-pressed="true" ` +
                    `title="Remove ${esc(place.label)}">` +
                    `<i style="background:${esc(place.color)}"></i>${esc(place.label)}` +
                    `<span class="x" aria-hidden="true">×</span></button>`;
            }).join("");
        }

        const remaining = S.data.locations.filter((place) => !S.places.includes(place.id));

        if (addEl) {
            addEl.innerHTML = `<option value="">Choose a place…</option>` +
                remaining.map((place) =>
                    `<option value="${esc(place.id)}">${esc(place.label)}</option>`
                ).join("");

            addEl.value = "";
            addEl.disabled = remaining.length === 0;
        }

        // The first selected place is the headline location by default.
        // Populate a separate Headline dropdown only when it exists in app.html.
        if (headlineEl) {
            headlineEl.innerHTML = S.places.map((id) =>
                `<option value="${esc(id)}">${esc(locOf(id).label)}</option>`
            ).join("");

            headlineEl.value = primary();
            headlineEl.disabled = S.places.length < 2;
        }

        const reference = refLoc();

        if (referenceEl) {
            referenceEl.innerHTML = S.data.locations.map((place) =>
                `<option value="${esc(place.id)}"${reference && reference.id === place.id ? " selected" : ""}>` +
                `${esc(place.label)}</option>`
            ).join("");

            if (reference) {
                S.reference = reference.id;
                referenceEl.value = reference.id;
            }
        }
    }

    /* ---------- sidebar: hide on desktop, drawer on mobile ---------- */
    function setCollapsed(c) {
        const shell = $("#shell");
        const sideToggle = $("#sideToggle");
        const navBtn = $("#navBtn");

        if (shell) shell.classList.toggle("collapsed", c);
        if (sideToggle) sideToggle.setAttribute("aria-expanded", String(!c));
        if (navBtn) navBtn.setAttribute("aria-expanded", String(!c));

        try {
            localStorage.setItem(SIDE_KEY, c ? "1" : "0");
        } catch (e) {
            /* ignore */
        }
    }

    function closeDrawer() {
        const side = $("#side");
        const scrim = $("#scrim");
        const navBtn = $("#navBtn");

        if (side) side.classList.remove("open");
        if (scrim) scrim.classList.remove("show");
        if (navBtn) navBtn.setAttribute("aria-expanded", "false");
    }

    function wireShell() {
        let sidebarSaved = "0";

        try {
            sidebarSaved = localStorage.getItem(SIDE_KEY) || "0";
        } catch (e) {
            /* storage blocked */
        }

        if (!mq.matches && sidebarSaved === "1") setCollapsed(true);

        const sideToggle = $("#sideToggle");
        const navBtn = $("#navBtn");
        const side = $("#side");
        const scrim = $("#scrim");

        if (sideToggle) {
            sideToggle.addEventListener("click", () => setCollapsed(true));
        }

        if (navBtn) {
            navBtn.addEventListener("click", () => {
                if (mq.matches) {
                    const open = side ? side.classList.toggle("open") : false;
                    if (scrim) scrim.classList.toggle("show", open);
                    navBtn.setAttribute("aria-expanded", String(open));
                } else {
                    setCollapsed(false);
                }
            });
        }

        if (scrim) scrim.addEventListener("click", closeDrawer);

        if (side) {
            side.addEventListener("click", (e) => {
                if (mq.matches && e.target.closest("#nav a, .back")) closeDrawer();
            });
        }

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") closeDrawer();
        });

        if (typeof mq.addEventListener === "function") {
            mq.addEventListener("change", closeDrawer);
        }
    }

    /* ---------- charts ---------- */
    function destroyCharts() {
        S.charts.forEach((c) => c.destroy());
        S.charts = [];
    }

    function chart(id, config) {
        const el = document.getElementById(id);
        if (!el || typeof Chart === "undefined") return;
        S.charts.push(new Chart(el, config));
    }

    /* Month labels at a steady pattern: every January for long periods, every 6 or 3 months
       for shorter ones, and every month for a year or less. keys are "YYYY-MM". */
    function monthTicks(keys) {
        const n = keys.length;
        const step = n > 48 ? 12 : n > 24 ? 6 : n > 12 ? 3 : 1;
        return {
            autoSkip: false,
            maxRotation: 0,
            callback: (v, i) => {
                const k = keys[i];
                if (!k) return null;
                return (+k.slice(5, 7) - 1) % step === 0 ? monthText(k) : null;
            },
        };
    }

    /* Shorter date labels for the small charts in Compare Kinds of Rice, so they do not overlap.
       Long ranges: the year only ("2018"), every `everyYears` years. Short ranges: a few month labels. */
    function smallChartTicks(keys, everyYears, maxLabels) {
        if (keys.length > 36) {
            const first = +keys[0].slice(0, 4);
            return {
                autoSkip: false,
                maxRotation: 0,
                callback: (v, i) => {
                    const k = keys[i];
                    if (!k || k.slice(5, 7) !== "01") return null;
                    return (+k.slice(0, 4) - first) % everyYears === 0 ? k.slice(0, 4) : null;
                },
            };
        }
        return {
            autoSkip: true,
            maxTicksLimit: maxLabels,
            maxRotation: 0,
            callback: (v, i) => (keys[i] ? monthText(keys[i]) : null),
        };
    }

    /* Light purple background behind the estimate months, labelled "Estimate". */
    function estimateZone(fromIndex) {
        return {
            id: "estimateZone",
            beforeDatasetsDraw(ch) {
                const x = ch.scales.x, area = ch.chartArea;
                if (!x || !area || fromIndex < 0) return;
                const left = x.getPixelForValue(fromIndex);
                const ctx = ch.ctx;
                ctx.save();
                ctx.fillStyle = EST_ZONE;
                ctx.fillRect(left, area.top, area.right - left, area.bottom - area.top);
                ctx.fillStyle = EST;
                ctx.font = "600 11px Inter, system-ui, sans-serif";
                ctx.textAlign = "right";
                ctx.fillText(LANG.tr("Estimate"), area.right - 4, area.top + 12);
                ctx.restore();
            },
        };
    }

    function lineOptions(yTitle, keys) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: {
                    position: "bottom",
                    labels: { usePointStyle: true, boxWidth: 8, padding: 16 }
                },
                tooltip: {
                    filter: (item) => item.parsed.y !== null,
                    callbacks: {
                        label: (c) => `${c.dataset.label}: ${RR.peso(c.parsed.y)}`
                    },
                },
            },
            scales: {
                y: {
                    title: { display: true, text: LANG.tr(yTitle) },
                    grid: { color: "#E4ECE5" },
                    ticks: { callback: (v) => "₱" + v }
                },
                x: {
                    grid: { display: false },
                    ticks: keys ? monthTicks(keys) : { maxTicksLimit: 10, maxRotation: 0 }
                },
            },
            elements: { line: { cubicInterpolationMode: "monotone" } },
            // room on the right so the last estimate marker is never cut in half
            layout: { padding: { right: 16, top: 4 } },
        };
    }

    /* Price lines for the selected places. Optional forecast markers for the next month. */
    function priceChartConfig(ids, o) {
        // o.from / o.to accept "YYYY" (whole year) or "YYYY-MM" (one month)
        const fromKey = o.from ? (o.from.length === 4 ? o.from + "-01" : o.from) : null;
        const toKey = o.to ? (o.to.length === 4 ? o.to + "-12" : o.to) : null;
        const inRange = (d) =>
            (!fromKey || d.slice(0, 7) >= fromKey) &&
            (!toKey || d.slice(0, 7) <= toKey);

        const series = ids.map((id) => ({
            id,
            loc: locOf(id),
            rows: rowsOf(id).filter((r) => inRange(r.d))
        }));

        const months = RR.unionMonths(series.map((s) => s.rows));
        // The estimate is shown only when the chosen period reaches the latest month.
        // Otherwise it would sit right after an earlier month and look like a sudden jump.
        const withFc = o.forecast
            ? ids.filter((id) => fcOf(id) && (!toKey || toKey >= fcOf(id).previous_month))
            : [];

        withFc.forEach((id) => {
            const k = fcOf(id).horizons[0].date.slice(0, 7);
            if (!months.includes(k)) months.push(k);
        });

        months.sort();

        const datasets = series.map((s) => {
            const map = RR.indexByMonth(s.rows);

            return {
                label: LANG.tr(s.loc.label),
                data: months.map((m) => (map.has(m) ? map.get(m) : null)),
                borderColor: s.loc.color,
                backgroundColor: s.loc.color,
                borderWidth: 2.5,
                pointRadius: 0,
                pointHoverRadius: 4,
                spanGaps: false,
            };
        });

        // One place: the estimate is purple. Several places: each estimate keeps its place colour
        // (dashed), and the purple background marks the estimate months.
        withFc.forEach((id) => {
            const f = fcOf(id);
            const h = f.horizons[0];
            const fk = h.date.slice(0, 7);
            const pk = f.previous_month;
            const pm = f.previous_price;
            const col = withFc.length > 1 ? locOf(id).color : EST;

            datasets.push({
                label: LANG.tr(locOf(id).label + " estimate"),
                data: months.map((m) => (m === fk ? h.forecast : m === pk ? pm : null)),
                borderColor: col,
                backgroundColor: "#fff",
                borderDash: [6, 5],
                borderWidth: 2.5,
                pointStyle: "rectRot",
                pointRadius: months.map((m) => (m === fk ? 7 : 0)),
                pointBorderWidth: 2.5,
                pointBorderColor: col,
                clip: 12,
                spanGaps: true,
            });
        });

        const zoneFrom = withFc.length ? months.indexOf(fcOf(withFc[0]).previous_month) : -1;

        return {
            type: "line",
            data: { labels: months.map(monthText), datasets },
            options: lineOptions("PHP per kg", months),
            plugins: zoneFrom >= 0 ? [estimateZone(zoneFrom)] : []
        };
    }

    /* ---------- Dashboard: Compare Kinds of Rice (this chart has its own filters) ----------
       Places and kinds are chosen with the buttons on the card; the date range comes from the top bar.
       One place: one chart, one line per kind. Two places: two charts side by side with the same
       price scale, so they can be compared fairly without six lines on one chart. */
    const KIND_COLORS = { regular: "#2F6DB5", "well-milled": "#D08A2E", special: "#0E8A8A" };
    const KC_KEY = "ricecast.kindCompare";
    const kindCharts = [];

    function kindCompareState(kinds, places) {
        let st = null;
        try { st = JSON.parse(visit.getItem(KC_KEY)); } catch (e) { st = null; }
        const okK = (st && Array.isArray(st.kinds) ? st.kinds : []).filter((k) => kinds.includes(k));
        const okP = (st && Array.isArray(st.places) ? st.places : []).filter((p) => places.includes(p));
        const ref = refLoc() ? refLoc().id : places[0];
        return {
            kinds: okK.length ? okK : kinds.slice(),
            places: okP.length ? okP.slice(0, MAX_PLACES) : [places.includes(ref) ? ref : places[0]],
        };
    }

    async function renderRiceTypeComparison() {
        const box = $("#kindCompare");
        if (!box) return;
        const all = await RR.loadAllCommodities();
        const sets = all.filter((d) => d && d.commodity && d.series);
        if (!sets.length) throw new Error("no data");

        const kinds = sets.map((d) => d.commodity.key);
        const kindLabel = Object.fromEntries(sets.map((d) => [d.commodity.key, d.commodity.label]));
        // The Philippines (reference) first, then the other places A to Z.
        const refId = C.REFERENCE_LOCATION || "Philippines";
        const placeList = sets[0].locations.slice().sort((a, b) =>
            (a.id === refId ? -1 : b.id === refId ? 1 : a.label.localeCompare(b.label)));
        const placeIds = placeList.map((l) => l.id);
        const placeLabel = Object.fromEntries(placeList.map((l) => [l.id, l.label]));
        const placeColor = Object.fromEntries(placeList.map((l) => [l.id, l.color]));
        const st = kindCompareState(kinds, placeIds);
        const save = () => { try { visit.setItem(KC_KEY, JSON.stringify(st)); } catch (e) { /* blocked */ } };
        const rowsFor = (key, place) => {
            const d = sets.find((x) => x.commodity.key === key);
            return ((d && d.series[place]) || []).filter((r) => inRange(r.d));
        };

        const chip = (group, id, label, on, color, disabled) =>
            `<button type="button" class="chip-toggle" data-group="${group}" data-id="${esc(id)}" aria-pressed="${on}"` +
            (disabled ? ` disabled title="Up to 3 places"` : "") + `>` +
            (color ? `<i style="background:${esc(color)}"></i>` : "") + `${esc(label)}</button>`;

        const draw = () => {
            kindCharts.splice(0).forEach((c) => { c.destroy(); S.charts = S.charts.filter((x) => x !== c); });

            // Places: buttons, 1 to 3 places. Kinds: buttons, 1 to 3 kinds.
            const full = st.places.length >= MAX_PLACES;
            $("#kcPlaces").innerHTML = placeIds.map((id) => {
                const on = st.places.includes(id);
                return chip("place", id, placeLabel[id], on, placeColor[id], full && !on);
            }).join("");
            $("#kcKinds").innerHTML = kinds.map((k) => chip("kind", k, kindLabel[k], st.kinds.includes(k), KIND_COLORS[k])).join("");
            $("#kcHint").textContent = st.places.length === 3 ? "Three places are shown side by side with the same price scale."
                : st.places.length === 2 ? "Two places are shown side by side with the same price scale."
                : "Choose up to 2 more places to compare, and 1 to 3 kinds of rice.";

            // Same y-axis for every panel, so the places are compared on the same scale.
            const vals = [];
            st.places.forEach((p) => st.kinds.forEach((k) => rowsFor(k, p).forEach((r) => vals.push(r.p))));
            const lo = vals.length ? Math.floor(Math.min(...vals) - 1) : 0;
            const hi = vals.length ? Math.ceil(Math.max(...vals) + 1) : 1;

            $("#kcCharts").className = "kc-charts" + (st.places.length === 3 ? " three" : st.places.length === 2 ? " two" : "");
            $("#kcCharts").innerHTML = st.places.map((p, i) =>
                `<figure class="kc-panel"><figcaption>${esc(placeLabel[p])}</figcaption>` +
                `<div class="chart kc-chart"><canvas id="c-kinds-${i}" role="img" aria-label="Monthly prices of the chosen kinds of rice in ${esc(placeLabel[p])}"></canvas></div></figure>`).join("");

            if (typeof Chart !== "undefined") {
                st.places.forEach((p, i) => {
                    const months = RR.unionMonths(st.kinds.map((k) => rowsFor(k, p)));
                    const opts = lineOptions("PHP per kg", months);
                    opts.scales.y.min = lo;
                    opts.scales.y.max = hi;
                    // Narrow side-by-side charts: year-only labels (every 2 years when 3 places are shown).
                    opts.scales.x.ticks = smallChartTicks(months, st.places.length === 3 ? 2 : 1, st.places.length === 3 ? 3 : 5);
                    const c = new Chart(document.getElementById(`c-kinds-${i}`), {
                        type: "line",
                        data: {
                            labels: months.map(monthText),
                            datasets: st.kinds.map((k) => {
                                const map = RR.indexByMonth(rowsFor(k, p));
                                return {
                                    label: LANG.tr(kindLabel[k]),
                                    data: months.map((m) => (map.has(m) ? map.get(m) : null)),
                                    borderColor: KIND_COLORS[k], backgroundColor: KIND_COLORS[k],
                                    borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4, spanGaps: false,
                                };
                            }),
                        },
                        options: opts,
                    });
                    kindCharts.push(c);
                    S.charts.push(c);
                });
            }

            // Latest price of each kind, and how much more it costs than Regular-Milled.
            const base = kinds.includes("regular") ? "regular" : st.kinds[0];
            // One column per place: the latest price, and under it the difference from the base kind.
            const cols = [{ label: "Kind of Rice", left: true }]
                .concat(st.places.map((p) => ({ label: `${esc(placeLabel[p])}: Latest Price` })));
            const rows = st.kinds.map((k) => ({
                cells: [`<span class="kc-key"><i style="background:${KIND_COLORS[k]}"></i>${esc(kindLabel[k])}</span>`]
                    .concat(st.places.map((p) => {
                        const r = rowsFor(k, p), b = rowsFor(base, p);
                        if (!r.length) return "–";
                        const last = r[r.length - 1];
                        const bm = b.find((x) => x.d === last.d);
                        const diff = k === base ? "Base" : bm
                            ? `<span class="${cls(last.p - bm.p)}">${RR.signedPeso(last.p - bm.p)} (${RR.signedPct(RR.pctChange(last.p, bm.p))})</span>`
                            : "–";
                        return `<span class="val-actual">${RR.peso(last.p)}</span>` +
                            `<small class="cell-note">${esc(monthText(RR.monthKey(last.d)))} · ${diff}</small>`;
                    })),
            }));
            $("#kcTable").innerHTML = `<p class="meta kc-table-note">Each cell shows the latest price and, under it, the difference from ${esc(kindLabel[base])}.</p>` +
                table(cols, rows);
        };

        // Place and kind buttons: at least one of each stays on, and up to 3 places.
        box.addEventListener("click", (e) => {
            const b = e.target.closest(".chip-toggle");
            if (!b || b.disabled) return;
            const id = b.dataset.id;
            const isPlace = b.dataset.group === "place";
            const list = isPlace ? st.places : st.kinds;
            const order = isPlace ? placeIds : kinds;
            const at = list.indexOf(id);
            if (at >= 0) {
                if (list.length === 1) return;
                list.splice(at, 1);
            } else {
                if (isPlace && list.length >= MAX_PLACES) return;
                list.push(id);
                list.sort((x, y) => order.indexOf(x) - order.indexOf(y));
            }
            save();
            draw();
        });

        draw();
    }


    function yearBarConfig() {
        const per = S.places.map((id) => ({
            id,
            yt: RR.yearlyTable(inRangeRows(rowsOf(id)))
        }));

        const years = [...new Set(per.flatMap((p) => p.yt.map((y) => y.year)))].sort();
        const partial = new Set(
            per.flatMap((p) => p.yt.filter((y) => y.months < 12).map((y) => y.year))
        );

        return {
            type: "bar",
            data: {
                labels: years.map((y) => (partial.has(y) ? y + LANG.tr(" (partial)") : y)),
                datasets: per.map(({ id, yt }) => {
                    const map = new Map(yt.map((y) => [y.year, y.average]));

                    return {
                        label: LANG.tr(locOf(id).label),
                        data: years.map((y) =>
                            map.has(y) ? Number(map.get(y).toFixed(2)) : null
                        ),
                        backgroundColor: locOf(id).color,
                        borderRadius: 4,
                    };
                }),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: { usePointStyle: true, boxWidth: 8 }
                    },
                    tooltip: {
                        callbacks: {
                            label: (c) => `${c.dataset.label}: ${RR.peso(c.parsed.y)}`
                        }
                    },
                },
                scales: {
                    y: {
                        title: { display: true, text: LANG.tr("Average PHP per kg") },
                        grid: { color: "#E4ECE5" },
                        ticks: { callback: (v) => "₱" + v }
                    },
                    x: { grid: { display: false } },
                },
            },
        };
    }

    /* Price Changes "By Month": each month's average price in the date range, as bars. */
    function monthBarConfig() {
        const months = monthsInRange();
        const cfg = yearBarConfig();
        cfg.data.labels = months.map(monthText);
        cfg.data.datasets = S.places.map((id) => {
            const map = RR.indexByMonth(rowsOf(id));
            return {
                label: LANG.tr(locOf(id).label),
                data: months.map((m) => (map.has(m) ? Number(map.get(m).toFixed(2)) : null)),
                backgroundColor: locOf(id).color,
                borderRadius: 2,
            };
        });
        cfg.options.scales.x = { grid: { display: false }, ticks: monthTicks(months) };
        return cfg;
    }

    /* Next 3 Months chart: actual prices for the date range in the top bar, then the estimates.
       The estimates are drawn only when the range reaches the latest month (otherwise they would
       sit right after an earlier month and look like a jump). */
    function forecastShowsEstimates(P) {
        const f = fcOf(P);
        return !!f && (!S.range.to || S.range.to >= f.previous_month);
    }

    function forecastChartConfig(P) {
        const f = fcOf(P);
        const L = locOf(P);
        const showEst = forecastShowsEstimates(P);
        const hist = rowsOf(P).filter((r) => inRange(r.d) && (!showEst || RR.monthKey(r.d) <= f.previous_month));
        const hz = showEst ? f.horizons : [];
        const keys = [
            ...hist.map((r) => RR.monthKey(r.d)),
            ...hz.map((x) => x.date.slice(0, 7))
        ];
        const last = hist.length - 1;
        const blank = (n) => Array(Math.max(0, n)).fill(null);
        const actual = [...hist.map((r) => r.p), ...hz.map(() => null)];
        const lower = [...blank(last), f.previous_price, ...hz.map((x) => x.lower)];
        const upper = [...blank(last), f.previous_price, ...hz.map((x) => x.upper)];
        const est = [...blank(last), f.previous_price, ...hz.map((x) => x.forecast)];
        const band = EST_BAND;
        const opts = lineOptions("PHP per kg", keys);

        opts.plugins.legend.labels.filter = (item) => item.text !== "Likely Range Upper";

        const cfg = {
            type: "line",
            data: {
                labels: keys.map(monthText),
                datasets: [
                    {
                        label: LANG.tr(L.label),
                        data: actual,
                        borderColor: L.color,
                        backgroundColor: L.color,
                        borderWidth: 2.5,
                        pointRadius: 0,
                        pointHoverRadius: 4,
                        spanGaps: false
                    },
                    {
                        label: LANG.tr("Likely range (8 in 10 chance)"),
                        data: lower,
                        borderWidth: 0,
                        pointRadius: 0,
                        borderColor: band,
                        backgroundColor: band,
                        spanGaps: true
                    },
                    {
                        label: "Likely Range Upper",
                        data: upper,
                        borderWidth: 0,
                        pointRadius: 0,
                        fill: "-1",
                        backgroundColor: band,
                        spanGaps: true
                    },
                    {
                        label: LANG.tr("Estimate"),
                        data: est,
                        borderColor: EST,
                        backgroundColor: "#fff",
                        borderDash: [6, 5],
                        borderWidth: 2.5,
                        pointStyle: "rectRot",
                        pointRadius: keys.map((_, i) => (i > last ? 6 : 0)),
                        pointBorderWidth: 2.5,
                        pointBorderColor: EST,
                        clip: 12,
                        spanGaps: true
                    },
                ],
            },
            options: opts,
            plugins: [estimateZone(last)]
        };
        if (!showEst) {
            cfg.data.datasets = cfg.data.datasets.slice(0, 1);   // actual prices only
            cfg.plugins = [];
        }
        return cfg;
    }

    /* ---------- building blocks ---------- */
    const head = (t, sub) =>
        `<header class="page-head"><h1>${esc(t)}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</header>`;

    function kpi(o) {
        // o.help: one-sentence explanation shown by the small "i" button
        const help = o.help
            ? `<button class="kpi-info" type="button" aria-expanded="false" aria-label="What does this mean?">i</button>` +
              `<div class="kpi-help" role="note" hidden>${o.help}</div>`
            : "";
        return `<article class="card kpi" style="--c:${esc(o.color)}">` +
            `<div class="kpi-head"><span class="kicker">${o.title}</span><span class="kpi-tags"><span class="tag${o.tag === "Estimate" ? " est" : ""}">${esc(o.tag)}</span>${help}</span></div>` +
            `<div class="big${o.small ? " big-sm" : ""}${o.tone ? " " + o.tone : ""}">${o.value}</div>` +
            `<div class="meta">${o.sub}</div></article>`;
    }

    function table(cols, rows) {
        const header = cols.map((c) =>
            `<th scope="col"${c.left ? ' class="left"' : ""}>${c.label}</th>`
        ).join("");

        const body = rows.map((r) =>
            `<tr${r.cls ? ` class="${r.cls}"` : ""}${r.attrs || ""}>` +
            r.cells.map((x, i) =>
                `<td${cols[i] && cols[i].left ? ' class="left"' : ""}>${x}</td>`
            ).join("") +
            "</tr>"
        ).join("");

        return `<div class="tbl"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
    }

    const gapHtml = (g) =>
        `<span class="${cls(g.php)}">${RR.signedPeso(g.php)} (${RR.signedPct(g.pct)})</span>`;

    function banners(view) {
        const out = [];

        if (typeof Chart === "undefined") {
            out.push(`<div class="note err" data-state="nochart"><b>Charts did not load.</b> Check your internet connection and refresh the page.</div>`);
        }

        if (S.data.exportedAt && view !== "markets") {
    const exportedDate = new Date(S.data.exportedAt);

    const exportedText = Number.isNaN(exportedDate.getTime())
        ? "Unavailable"
        : exportedDate.toLocaleString("en-PH", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Manila"
        });

        out.push(
            `<div class="note"><b>Website data snapshot exported:</b> ${esc(exportedText)} PHT. Latest PSA month: ${esc(S.data.savedDate ? monthText(S.data.savedDate) : "Unavailable")}.</div>`
            );
        }

        if (S.data.source === "saved") {
            out.push(`<div class="note" data-state="saved"><b>Saved copy in use.</b> The live database did not return ${esc(cText())} records, so this page shows the saved copy of the same PSA records (latest month: ${esc(monthText(S.data.savedDate))}).</div>`);
        }

        S.data.locations.forEach((l) => {
            const f = fcOf(l.id);
            const rows = rowsOf(l.id);

            if (f && !RR.forecastIsCurrent(f, rows)) {
                out.push(`<div class="note err"><b>Forecast out of date for ${esc(l.label)}.</b> It is not based on the latest price. Re-run the export script and redeploy.</div>`);
            }
        });

        return out.join("");
    }


    /* ---------- views ---------- */
    function viewDashboard() {
        const P = primary();
        const L = locOf(P);
        const s = rowsOf(P);
        const a = s[s.length - 1];
        const b = s[s.length - 2];
        const f = fcOf(P);
        const h = f && f.horizons[0];

        const mom = a.p - b.p;
        const tr = RR.trendLabel(s.map((x) => x.p));
        const yoy = s.length > 12 ? RR.pctChange(a.p, s[s.length - 13].p) : null;
        const trendCls = tr.label === "Increasing" ? "up" : tr.label === "Decreasing" ? "down" : "";

        const cards = [
            kpi({
                color: L.color,
                tag: "Actual",
                tone: "val-actual",
                title: esc(L.label) + ": Latest Price",
                value: RR.peso(a.p),
                sub: `${monthText(RR.monthKey(a.d))} · <span class="${cls(mom)}">${RR.signedPeso(mom)} (${RR.signedPct(RR.pctChange(a.p, b.p))}) vs previous month</span>`,
                help: "The newest PSA monthly average price for this place and kind of rice. It is not a live store price."
            }),
            h ? kpi({
                color: EST,
                tag: "Estimate",
                tone: "val-est",
                title: "Forecast for " + monthText(h.date.slice(0, 7)),
                value: RR.peso(h.forecast),
                sub: `<span class="${cls(h.forecast - f.previous_price)}">${RR.signedPeso(h.forecast - f.previous_price)}</span> vs latest · Likely range ${RR.peso(h.lower)} to ${RR.peso(h.upper)}`,
                help: "Made by the method that did best in testing. Likely range: there is about an 8 in 10 chance the real price lands between these two amounts."
            }) : kpi({
                color: EST,
                tag: "Estimate",
                title: "Forecast",
                value: "Not Available",
                small: true,
                sub: `No forecast is saved for ${esc(L.label)} yet.`
            }),
            kpi({
                color: L.color,
                tag: "Trend",
                tone: trendCls || "flat",
                title: "Last Three Months",
                value: esc(tr.label),
                small: true,
                sub: `<span class="${trendCls}">${RR.signedPct(tr.change)}</span> over three months`,
                help: "Increasing or Decreasing means the price moved more than 1% over three months. Otherwise it is Relatively Stable."
            }),
            kpi({
                color: L.color,
                tag: "Actual",
                tone: yoy === null ? "" : (cls(yoy) || "flat"),
                title: "Year-to-Year",
                value: yoy === null ? "Not Available" : RR.signedPct(yoy),
                small: yoy === null,
                sub: yoy === null ? "Needs 13 months of data." : `vs ${monthText(RR.monthKey(s[s.length - 13].d))}`,
                help: "The change from the same month one year earlier."
            }),
        ].join("");

        const ref = refLoc();
        const comparing = S.places.length > 1;

        // With two places, each row shows its difference from the other place.
        // With more, each row is compared with the reference place (the reference with the next place).
        const otherOf = (id) => (ref && S.places.includes(ref.id) && id !== ref.id
            ? ref.id
            : S.places.find((p) => p !== id));

        const rows = S.places.map((id) => {
            const L2 = locOf(id);
            const r = rowsOf(id);
            const x = r[r.length - 1];
            const y = r[r.length - 2];
            const ff = fcOf(id);
            const hh = ff && ff.horizons[0];
            const t = RR.trendLabel(r.map((q) => q.p));
            const yy = r.length > 12 ? RR.pctChange(x.p, r[r.length - 13].p) : null;

            let gap = "–";
            const other = comparing ? otherOf(id) : null;
            if (other) {
                const oIdx = RR.indexByMonth(rowsOf(other));
                const k = RR.monthKey(x.d);
                if (oIdx.has(k)) gap = gapHtml(RR.gapVsReference(x.p, oIdx.get(k))) + `<small class="cell-note">vs ${esc(locOf(other).label)}</small>`;
            }

            return {
                cls: id === P ? "primary" : "",
                cells: [
                    `<span class="dot" style="background:${esc(L2.color)}"></span>${esc(L2.label)}`,
                    monthText(RR.monthKey(x.d)),
                    `<span class="val-actual">${RR.peso(x.p)}</span>`,
                    `<span class="${cls(x.p - y.p)}">${RR.signedPct(RR.pctChange(x.p, y.p))}</span>`,
                    yy === null ? "–" : `<span class="${cls(yy)}">${RR.signedPct(yy)}</span>`,
                    `<span class="${t.label === "Increasing" ? "up" : t.label === "Decreasing" ? "down" : "flat"}">${esc(t.label)}</span>`,
                    hh ? `<span class="val-est">${RR.peso(hh.forecast)}</span>` : "–",
                    ...(comparing ? [gap] : []),
                ],
            };
        });

        return {
            html: head("Dashboard", "") +
                `<div class="grid kpis">${cards}</div>` +
                `<section class="card"><div class="row"><h2>Price History and Forecast</h2><div class="btn-row">` +
                `<button class="btn" id="dashCsv" type="button">Download CSV</button>` +
                `<button class="btn" id="print" type="button">Print Report</button></div></div>` +
                `<div class="chart dashboard-chart"><canvas id="c-dash" role="img" aria-label="Line chart of monthly rice prices for the selected places, with the next-month estimate"></canvas></div></section>` +
                `<section class="card kind-compare" id="kindCompare">` +
                `<div class="row"><div><h2>Compare Kinds of Rice</h2>` +
                `<p class="meta">PHP per kg · ${esc(rangeText())} · These buttons change this chart only.</p></div></div>` +
                `<div class="kc-filters">` +
                `<div class="kc-group"><span class="kc-label">Places (up to 3)</span><div class="kc-chips" id="kcPlaces" role="group" aria-label="Places to compare"></div></div>` +
                `<div class="kc-group"><span class="kc-label">Kinds of rice</span><div class="kc-chips" id="kcKinds" role="group" aria-label="Kinds of rice to compare"></div></div>` +
                `</div><p class="meta" id="kcHint"></p>` +
                `<div id="kcCharts" class="kc-charts"><p class="meta">Loading…</p></div>` +
                `<div id="kcTable"></div>` +
                `</section>` +
                `<section class="card"><h2>Latest Prices${comparing ? " Side by Side" : ""}</h2>` +
                table([
                    { label: "Place", left: true },
                    { label: "Latest Month" },
                    { label: "Latest Price" },
                    { label: "Month Change" },
                    { label: "Year-to-Year" },
                    { label: "Three-Month Trend" },
                    { label: "Next-Month Estimate" },
                
                    ...(comparing ? [{ label: "Price Difference" }] : [])
                ], rows) +
                `</section>`,
            after() {
                chart("c-dash", priceChartConfig(S.places, { forecast: true, from: S.range.from, to: S.range.to }));

                renderRiceTypeComparison().catch((error) => {
                    console.error("Rice type comparison error:", error);
                    const charts = $("#kcCharts");
                    if (charts) charts.innerHTML = `<p class="note err">The kinds of rice could not be loaded for this chart.</p>`;
                });

                const printButton = $("#print");
                if (printButton) printButton.onclick = printReport;

                const csvButton = $("#dashCsv");
                if (csvButton) csvButton.onclick = downloadCsv;

                wireKpiHelp();
            },
        };
    }

    /* ---------- date range from the top bar (month keys "YYYY-MM"; null = no limit) ---------- */
    const inRange = (d) =>
        (!S.range.from || d.slice(0, 7) >= S.range.from) &&
        (!S.range.to || d.slice(0, 7) <= S.range.to);

    function inRangeRows(rows) {
        return rows.filter((r) => inRange(r.d));
    }

    function monthsInRange() {
        return allMonths().filter((m) => inRange(m));
    }

    function rangeText() {
        const ms = monthsInRange();
        return ms.length ? `${monthText(ms[0])} – ${monthText(ms[ms.length - 1])}` : "No months in this range";
    }

    function viewHistory() {
        const stats = S.places.map((id) => {
            const L2 = locOf(id);
            const st = RR.rangeStats(inRangeRows(rowsOf(id)));

            if (!st) return "";

            return `
            <article class="card kpi" style="--c:${esc(L2.color)}">
                <div class="kpi-head">
                    <span class="kicker">${esc(L2.label)}</span>
                    <span class="tag">Actual</span>
                </div>

                <div class="history-stat-grid">
                    <div>
                        <span>Highest</span>
                        <b class="val-high">${RR.peso(st.highest.p)}</b>
                        <small>${monthText(RR.monthKey(st.highest.d))}</small>
                    </div>
                    <div>
                        <span>Lowest</span>
                        <b class="val-low">${RR.peso(st.lowest.p)}</b>
                        <small>${monthText(RR.monthKey(st.lowest.d))}</small>
                    </div>
                    <div>
                        <span>Average</span>
                        <b class="val-actual">${RR.peso(st.average)}</b>
                        <small>${st.n} months</small>
                    </div>
                </div>
            </article>
        `;
        }).join("");

        const yearlySections = S.places.map((id) => {
            const L2 = locOf(id);
            const yearly = RR.yearlyTable(inRangeRows(rowsOf(id))).slice().reverse();

            const rows = yearly.map((y) => ({
                cls: "year-row",
                attrs: ` data-place="${esc(id)}" data-year="${esc(y.year)}" title="View monthly prices for ${esc(y.year)}"`,
                cells: [
                    `<button type="button" class="year-detail-btn" data-place="${esc(id)}" data-year="${esc(y.year)}" aria-haspopup="dialog" aria-label="View monthly prices for ${esc(L2.label)} ${esc(y.year)}">${esc(y.year)}</button>`,
                    `<span class="val-actual">${RR.peso(y.average)}</span>`,
                    `<span class="val-low">${RR.peso(y.lowest)}</span>`,
                    `<span class="val-high">${RR.peso(y.highest)}</span>`,
                    `${y.months} / 12`,
                    y.months < 12
                        ? `<span class="tag">Partial year</span>`
                        : `<span class="tag selected">Complete</span>`
                ]
            }));

            return `
            <section class="card yearly-record-card">
                <div class="row">
                    <h2>${esc(L2.label)}</h2>
                    <span class="tag">${yearly.length} years</span>
                </div>
                ${yearly.length
                    ? table([
                        { label: "Year", left: true },
                        { label: "Average Price" },
                        { label: "Lowest Price" },
                        { label: "Highest Price" },
                        { label: "Months Recorded" },
                        { label: "Data Coverage" }
                    ], rows)
                    : `<p class="meta">No records in this date range.</p>`
                }
            </section>
        `;
        }).join("");

        return {
            html:
                head("Price History", "") +
                `
            <div class="grid history-stats-grid">
                ${stats}
            </div>

            <section class="card history-chart-card">
                <div class="row">
                    <div>
                        <h2>Price Chart</h2>
                        <p class="meta">${esc(cLabel())} · PHP per kg · ${esc(rangeText())}</p>
                    </div>
                </div>
                <div class="chart history-chart">
                    <canvas id="c-hist" role="img" aria-label="Line chart of monthly rice prices for the chosen date range"></canvas>
                </div>
            </section>

            <section class="history-yearly-section">
                <div class="history-section-heading">
                    <div>
                        <h2>Price Records</h2>
                        <p class="meta">Select a year to see its monthly prices.</p>
                    </div>
                    <div class="btn-row">
                        <button class="btn" id="csv" type="button">Download CSV</button>
                        <button class="btn pri" id="fullRecords" type="button" aria-haspopup="dialog">View Full Records</button>
                    </div>
                </div>
                ${yearlySections}
            </section>

            <dialog class="year-dialog" id="yearDialog" aria-labelledby="yearDialogTitle">
                <div class="year-dialog-head">
                    <div>
                        <p class="kicker">Monthly price records</p>
                        <h2 id="yearDialogTitle">Year details</h2>
                    </div>
                    <button type="button" class="icon-btn" id="closeYearDialog" aria-label="Close year details">×</button>
                </div>
                <div id="yearDialogContent"></div>
            </dialog>

            <dialog class="year-dialog records-dialog" id="recordsDialog" aria-labelledby="recordsTitle">
                <div class="year-dialog-head">
                    <div>
                        <p class="kicker">Full monthly records</p>
                        <h2 id="recordsTitle">${esc(rangeText())}</h2>
                    </div>
                    <div class="records-actions">
                        <button class="btn pri" id="recordsPrint" type="button">Print</button>
                        <button type="button" class="icon-btn" id="closeRecords" aria-label="Close full records">×</button>
                    </div>
                </div>
                <div id="recordsContent"></div>
            </dialog>
            `,

            after() {
                const csvButton = $("#csv");
                if (csvButton) csvButton.onclick = downloadCsv;

                chart("c-hist", priceChartConfig(S.places, { from: S.range.from, to: S.range.to, forecast: false }));
                wireYearDialog();
                wireRecordsDialog();
            }
        };
    }

    /* History page: clicking anywhere on a yearly row opens that year's monthly prices.
       The year button inside the row is for keyboard users; its click bubbles up to the row. */
    function wireYearDialog() {
        const dialog = $("#yearDialog");
        const closeButton = $("#closeYearDialog");

        document.querySelectorAll("tr.year-row").forEach((row) => {
            row.onclick = () => {
                if (dialog && dialog.open) return;
                openYearDialog(row.dataset.place, row.dataset.year);
            };
        });

        if (dialog && closeButton) {
            closeButton.onclick = () => dialog.close();
            dialog.onclick = (e) => {
                if (e.target === dialog) dialog.close(); // click on the dark backdrop
            };
        }
    }

    /* Pop-up with one place's monthly PSA prices for one year (History page). */
    function openYearDialog(id, year) {
        const dialog = $("#yearDialog");
        const titleEl = $("#yearDialogTitle");
        const contentEl = $("#yearDialogContent");
        const L2 = locOf(id);

        if (!dialog || !contentEl || !L2 || typeof dialog.showModal !== "function") return;

        const inRows = inRangeRows(rowsOf(id));
        const idx = RR.indexByMonth(rowsOf(id));          // full history, for the change from the month before
        const summary = RR.yearlyTable(inRows).find((y) => y.year === year);
        const monthsOfYear = monthsInRange().filter((m) => m.slice(0, 4) === year && idx.has(m));

        if (titleEl) titleEl.textContent = `${L2.label} — ${year}`;

        if (!summary || !monthsOfYear.length) {
            contentEl.innerHTML = `<p class="meta">No monthly records are available for ${esc(L2.label)} in ${esc(year)}.</p>`;
            dialog.showModal();
            return;
        }

        const rows = monthsOfYear.map((m) => {
            const price = idx.get(m);
            const prevKey = RR.monthKey(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString());
            const change = idx.has(prevKey)
                ? `<span class="${RR.dirClass(price - idx.get(prevKey))}">${RR.signedPeso(price - idx.get(prevKey))}</span>`
                : "–";

            return { cells: [esc(monthText(m)), `<span class="val-actual">${RR.peso(price)}</span>`, change] };
        });

        contentEl.innerHTML =
            `<p class="meta">${esc(cLabel())} · PHP per kg · Source: PSA OpenSTAT</p>` +
            `<div class="year-summary">` +
            `<div><span>Average</span><b class="val-actual">${RR.peso(summary.average)}</b></div>` +
            `<div><span>Lowest</span><b class="val-low">${RR.peso(summary.lowest)}</b></div>` +
            `<div><span>Highest</span><b class="val-high">${RR.peso(summary.highest)}</b></div>` +
            `</div>` +
            (summary.months < 12
                ? `<p class="meta">Partial year: ${summary.months} of 12 months recorded.</p>`
                : "") +
            `<div class="year-months">` +
            table(
                [
                    { label: "Month", left: true },
                    { label: "Price" },
                    { label: "Change from Previous Month" }
                ],
                rows
            ) +
            `</div>`;

        dialog.showModal();
    }

    /* Price History: every month in the chosen date range, for each selected place, in one table. */
    function recordsTableHtml() {
        const months = monthsInRange();
        const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const idx = Object.fromEntries(S.places.map((id) => [id, RR.indexByMonth(rowsOf(id))]));
        const prevKey = (m) => RR.monthKey(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString());
        const span = 1 + S.places.length * 2;

        if (!months.length) return `<p class="meta">No records in this date range.</p>`;

        const head = `<thead><tr><th scope="col" class="left">Month &amp; Year</th>` +
            S.places.map((id) => `<th scope="col">${esc(locOf(id).label)} (PHP/kg)</th><th scope="col">Change from Previous Month</th>`).join("") +
            `</tr></thead>`;

        // One group per year: a year heading, its months, then the year's average.
        const years = [...new Set(months.map((m) => m.slice(0, 4)))];
        const body = years.map((y) => {
            const ms = months.filter((m) => m.slice(0, 4) === y);
            const rows = ms.map((m) => {
                const cells = S.places.map((id) => {
                    const map = idx[id];
                    if (!map.has(m)) return `<td>–</td><td>–</td>`;
                    const p = map.get(m), pk = prevKey(m);
                    const ch = map.has(pk)
                        ? `<span class="${RR.dirClass(p - map.get(pk))}">${RR.signedPeso(p - map.get(pk))}</span>`
                        : "–";
                    return `<td><span class="val-actual">${RR.peso(p)}</span></td><td>${ch}</td>`;
                }).join("");
                return `<tr><td class="left">${FULL[+m.slice(5, 7) - 1]} ${y}</td>${cells}</tr>`;
            }).join("");
            const avg = S.places.map((id) => {
                const vals = ms.filter((m) => idx[id].has(m)).map((m) => idx[id].get(m));
                const a = vals.length ? vals.reduce((t, v) => t + v, 0) / vals.length : null;
                return `<td>${a === null ? "–" : RR.peso(a)}</td><td></td>`;
            }).join("");
            const note = ms.length < 12 ? ` (${ms.length} month${ms.length === 1 ? "" : "s"})` : "";
            return `<tbody class="rec-year"><tr class="rec-year-head"><th scope="rowgroup" colspan="${span}" class="left">${y}</th></tr>${rows}` +
                `<tr class="rec-year-avg"><td class="left">Average for ${y}${note}</td>${avg}</tr></tbody>`;
        }).join("");

        return `<p class="meta">${esc(cLabel())} · Monthly average retail price in PHP per kg · ${months.length} month${months.length === 1 ? "" : "s"}</p>` +
            `<div class="records-scroll"><div class="tbl"><table class="records-table">${head}${body}</table></div></div>` +
            `<p class="meta records-source">Source: Philippine Statistics Authority (PSA) OpenSTAT. A dash (–) means no price was published for that month.</p>`;
    }

    function wireRecordsDialog() {
        const dialog = $("#recordsDialog");
        const open = $("#fullRecords");
        if (!dialog || !open || typeof dialog.showModal !== "function") return;

        open.onclick = () => {
            const content = $("#recordsContent");
            const title = $("#recordsTitle");
            if (title) title.textContent = rangeText();
            if (content) content.innerHTML = recordsTableHtml();
            dialog.showModal();
        };

        const close = $("#closeRecords");
        if (close) close.onclick = () => dialog.close();
        dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };

        const print = $("#recordsPrint");
        if (print) print.onclick = () => printRecords(dialog);
    }

    /* Prints only the report header and the full records table. */
    function printRecords(dialog) {
        const titleEl = document.querySelector(".print-report-title h2");
        const oldTitle = titleEl ? titleEl.textContent : "";
        if (titleEl) titleEl.textContent = "Monthly Rice Price Records";
        document.body.classList.add("print-records");
        dialog.close();

        let restored = false;
        const restore = () => {
            if (restored) return;
            restored = true;
            document.body.classList.remove("print-records");
            if (titleEl) titleEl.textContent = oldTitle;
            if (!dialog.open) dialog.showModal();
        };
        window.addEventListener("afterprint", restore, { once: true });
        printReport();
        setTimeout(restore, 1000);
    }

    /* ---------- the "i" buttons on cards ---------- */
    function wireKpiHelp() {
        document.querySelectorAll(".kpi-info").forEach((btn) => {
            btn.onclick = () => {
                const box = btn.nextElementSibling;
                if (!box) return;
                const open = box.hidden;
                document.querySelectorAll(".kpi-help").forEach((b) => { b.hidden = true; });
                document.querySelectorAll(".kpi-info").forEach((b) => b.setAttribute("aria-expanded", "false"));
                box.hidden = !open;
                btn.setAttribute("aria-expanded", String(open));
            };
        });
    }

    function downloadCsv() {
        const ids = S.places;

        // Exports the months in the date range chosen in the top bar.

        const idx = Object.fromEntries(ids.map((id) => [
            id,
            RR.indexByMonth(rowsOf(id))
        ]));

        const months = monthsInRange().slice().sort();

        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;

        const generated = new Date().toLocaleString("en-PH");

        const period = months.length
            ? `${monthText(months[0])} – ${monthText(months[months.length - 1])}`
            : "No available records";

        const metadata = [
            ["RICECAST-PH", "Philippine Rice Retail Price Trend Analysis and Forecasting"],
            ["Report", "Historical Rice Price Data Export"],
            ["Commodity", cLabel()],
            ["Unit", "PHP per kg"],
            ["Locations", ids.map((id) => locOf(id).label).join(", ")],
            ["Data Coverage", period],
            ["Data Source", "Philippine Statistics Authority (PSA) OpenSTAT"],
            ["Generated", generated],
            [],
            ["Month", ...ids.map((id) => `${locOf(id).label} (PHP per kg)`)]
        ];

        const lines = metadata.map((row) => row.map(q).join(","));

        months.forEach((m) => {
            lines.push([
                monthText(m),
                ...ids.map((id) =>
                    idx[id].has(m) ? idx[id].get(m).toFixed(2) : ""
                )
            ].map(q).join(","));
        });

        const csv = "\uFEFF" + lines.join("\r\n") + "\r\n";

        const blob = new Blob([csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");

        a.href = url;
        a.download = `RICECAST-PH_Historical_Prices_${S.data.commodity ? S.data.commodity.key : "regular"}_${S.range.from || "start"}_to_${S.range.to || "latest"}.csv`;

        document.body.appendChild(a);
        a.click();
        a.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function viewTrends() {
        const cards = S.places.map((id) => {
            const L2 = locOf(id);
            const t = RR.trendLabel(rowsOf(id).map((x) => x.p));
            const c = t.label === "Increasing" ? "up" : t.label === "Decreasing" ? "down" : "";

            return kpi({
                color: L2.color,
                tag: "Trend",
                title: esc(L2.label) + ": Last Three Months",
                value: esc(t.label),
                small: true,
                sub: `<span class="${c}">${RR.signedPct(t.change)}</span> compared with three months earlier`,
                help: "Increasing or Decreasing means the price moved more than 1% over the last three months. Otherwise it is Relatively Stable."
            });
        }).join("");
        const byMonth = S.trendView === "month";

        return {
            html: head("Price Changes", "") +
                `<div class="grid kpis">${cards}</div>` +
                `<section class="card"><div class="row"><div><h2>Average Price by ${byMonth ? "Month" : "Year"}</h2>` +
                `<p class="meta">${esc(cLabel())} · PHP per kg · ${esc(rangeText())}</p></div>` +
                `<div class="seg" role="group" aria-label="Show the chart by">` +
                `<button type="button" id="trendByYear" aria-pressed="${!byMonth}">By Year</button>` +
                `<button type="button" id="trendByMonth" aria-pressed="${byMonth}">By Month</button></div></div>` +
                `<div class="chart trends-chart"><canvas id="c-years" role="img" aria-label="Bar chart of average ${byMonth ? "monthly" : "yearly"} prices for the chosen date range"></canvas></div></section>`,
            after() {
                chart("c-years", byMonth ? monthBarConfig() : yearBarConfig());
                const setView = (v) => { S.trendView = v; render(); };
                const y = $("#trendByYear"), m = $("#trendByMonth");
                if (y) y.onclick = () => setView("year");
                if (m) m.onclick = () => setView("month");
                wireKpiHelp();
            },
        };
    }

    /* ---------- Reasons for each forecast month (Next 3 Months page only) ----------
       Click a month card (Dec, Jan, Feb) to open a small box with the possible reasons for that month.
       Click a reason to see its sources. Reasons come from web/data/price_factors.json
       (written by hand from official sources). The forecast model does not use them. */
    let factorsPromise = null;
    const loadFactors = () => factorsPromise || (factorsPromise =
        fetch("data/price_factors.json", { cache: "no-cache" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null));

    // How prices moved in one calendar month (1-12) in past years: e.g. every January vs December.
    function monthPattern(rows, month) {
        const byKey = new Map(rows.map((r) => [RR.monthKey(r.d), r.p]));
        let n = 0, up = 0;
        rows.forEach((r) => {
            const k = RR.monthKey(r.d);
            if (+k.slice(5, 7) !== month) return;
            const y = +k.slice(0, 4);
            const prevKey = month === 1 ? `${y - 1}-12` : `${y}-${String(month - 1).padStart(2, "0")}`;
            if (!byKey.has(prevKey)) return;
            n++;
            if (r.p - byKey.get(prevKey) > 0.005) up++;
        });
        return { n, up };
    }

    function whyMonthHtml(fx, P, L, f, i) {
        const fil = LANG.get() === "fil";
        const T = (en, tl) => (fil ? tl : en);
        const pick = (o) => (o ? (fil && o.fil ? o.fil : o.en) : "");
        const niceDate = (d) => {
            const t = String(d || "");
            if (/^\d{4}-\d{2}-\d{2}$/.test(t)) { const [mo, yr] = monthText(t.slice(0, 7)).split(" "); return `${mo} ${+t.slice(8, 10)}, ${yr}`; }
            if (/^\d{4}-\d{2}$/.test(t)) return monthText(t);
            return t;
        };
        const h = f.horizons[i];
        const key = h.date.slice(0, 7);
        const before = i === 0 ? f.previous_price : f.horizons[i - 1].forecast;
        const ch = Math.round((h.forecast - before) * 100) / 100;
        const dirText = Math.abs(ch) < 0.10 ? T("about the same", "halos pareho") : ch > 0 ? T("may go up", "maaaring tumaas") : T("may go down", "maaaring bumaba");

        const ORDER = { up: 0, down: 1, mixed: 2, watch: 3 };
        const ARROW = { up: "▲", down: "▼", mixed: "◆", watch: "●" };
        const TIP = { up: T("May push up", "Maaaring magpataas"), down: T("May push down", "Maaaring magpababa"), mixed: T("Either way", "Pataas o pababa"), watch: T("Watch", "Bantayan") };
        const reasons = (fx.factors || [])
            .filter((x) => !x.places || x.places.includes("all") || x.places.includes(P))
            .filter((x) => !x.months || !x.months.length || x.months.includes(key))
            .sort((a, b) => (ORDER[a.effect] ?? 9) - (ORDER[b.effect] ?? 9));

        const items = reasons.map((x) =>
            `<li><details class="why-r"><summary><span class="why-ar e-${esc(x.effect)}" title="${esc(TIP[x.effect] || "")}" aria-label="${esc(TIP[x.effect] || "")}">${ARROW[x.effect] || "●"}</span>${esc(pick(x.title))}</summary>` +
            `<div class="why-s">${(x.sources || []).map((s) =>
                `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>${s.date ? ` <span>${esc(niceDate(s.date))}</span>` : ""}`).join("<br>")}</div></details></li>`).join("");

        const pat = monthPattern(rowsOf(P).filter((r) => RR.monthKey(r.d) <= f.previous_month), +key.slice(5, 7));
        const monthName = (fil
            ? ["Enero", "Pebrero", "Marso", "Abril", "Mayo", "Hunyo", "Hulyo", "Agosto", "Setyembre", "Oktubre", "Nobyembre", "Disyembre"]
            : ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"])[+key.slice(5, 7) - 1];
        const past = pat.n ? T(`In past years, ${monthName} went up in ${pat.up} of ${pat.n} years.`, `Sa mga nakaraang taon, tumaas ang presyo tuwing ${monthName} sa ${pat.up} sa ${pat.n} taon.`) : "";
        const stale = Array.isArray(fx.applies_to) && !fx.applies_to.includes(key);

        return `<div class="why-head"><b>${esc(monthText(key))}: ${esc(dirText)} (<span class="${cls(ch)}">${RR.signedPeso(ch)}</span>)</b>` +
            `<button type="button" class="why-x" aria-label="${esc(T("Close reasons", "Isara ang mga dahilan"))}">×</button></div>` +
            (stale ? `<p class="why-foot">${esc(T("These reasons may be out of date.", "Maaaring luma na ang mga dahilang ito."))}</p>` : "") +
            `<ul class="why-rs">${items}</ul>` +
            `<p class="why-foot">${esc(past)} ${esc(T(`Possible reasons from official sources (as of ${niceDate(fx.as_of)}). Not used in the forecast.`,
                `Mga posibleng dahilan mula sa opisyal na pinagmulan (hanggang ${niceDate(fx.as_of)}). Hindi ginamit sa pagtataya.`))}</p>`;
    }

    // Makes the 3 month cards clickable. Clicking a card opens (or closes) its reasons.
    function wireWhyCards(P, L, f) {
        const box = $("#whyBox");
        const cards = [...document.querySelectorAll(".forecast-kpis .card.kpi")];
        if (!box || !cards.length) return;
        const fil = LANG.get() === "fil";
        let open = -1;
        const close = () => {
            open = -1;
            box.hidden = true;
            box.innerHTML = "";
            cards.forEach((c) => { c.classList.remove("why-on"); c.setAttribute("aria-expanded", "false"); });
        };
        const openMonth = async (i) => {
            if (open === i) { close(); return; }
            const fx = await loadFactors();
            if (!box.isConnected) return;
            open = i;
            cards.forEach((c, j) => { c.classList.toggle("why-on", j === i); c.setAttribute("aria-expanded", String(j === i)); });
            box.innerHTML = fx ? whyMonthHtml(fx, P, L, f, i)
                : `<p class="why-foot">${fil ? "Hindi ma-load ang mga dahilan." : "The reasons could not be loaded."}</p>`;
            box.hidden = false;
            const x = box.querySelector(".why-x");
            if (x) x.onclick = () => { const c = cards[open]; close(); if (c) c.focus(); };
        };
        cards.forEach((c, i) => {
            c.classList.add("why-card");
            c.tabIndex = 0;
            c.setAttribute("role", "button");
            c.setAttribute("aria-expanded", "false");
            c.setAttribute("aria-controls", "whyBox");
            const hint = document.createElement("span");
            hint.className = "why-hint";
            hint.textContent = fil ? "Bakit? Pindutin" : "Why? Click to see reasons";
            c.appendChild(hint);
            c.addEventListener("click", (e) => {
                if (e.target.closest(".kpi-info, .kpi-help, a")) return; // keep the "i" button working
                openMonth(i);
            });
            c.addEventListener("keydown", (e) => {
                if (e.target !== c) return;
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMonth(i); }
            });
        });
    }

    function viewForecast() {
        const P = primary();
        const L = locOf(P);
        const f = fcOf(P);

        if (!f) {
            return {
                html: head("Next 3 Months", "") +
                    `<div class="note">No forecast is saved for ${esc(L.label)} yet.</div>`
            };
        }

        const info = S.data.metrics && S.data.metrics.locations[P];
        const used = info ? info.models.find((r) => r.model === f.selected_model) : null;
        const r2 = (v) => Math.round(v * 100) / 100;
        const pesoSigned = (v) => RR.signedPeso(r2(v));
        const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const fullMonth = (k) => `${FULL[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`;

        // One card per forecast month (three months ahead).
        const cards = f.horizons.map((h, i) => kpi({
            color: EST,
            tag: "Estimate",
            tone: "val-est",
            title: `${esc(L.label)}: ${monthText(h.date.slice(0, 7))}`,
            value: RR.peso(h.forecast),
            sub: `<span class="${cls(h.forecast - f.previous_price)}">${pesoSigned(h.forecast - f.previous_price)}</span> vs ${monthText(f.previous_month)} (<span class="val-actual">${RR.peso(f.previous_price)}</span>) · Likely range ${RR.peso(h.lower)} to ${RR.peso(h.upper)}`,
            help: i === 0
                ? "Our best estimate for next month. Likely range: there is about an 8 in 10 chance the real price lands between these two amounts."
                : `${i + 1} months ahead. Estimates further ahead are less certain, so the likely range is wider.`
        })).join("");

        /* ---- "What does the likely range mean?" ---- */
        const h1 = f.horizons[0];
        const lo1 = r2(h1.lower - h1.forecast), hi1 = r2(h1.upper - h1.forecast);
        const span = h1.upper - h1.lower;
        const markPct = span > 0 ? ((h1.forecast - h1.lower) / span) * 100 : 50;
        const rangeRows = f.horizons.map((h) => ({
            cells: [
                `<b>${esc(monthText(h.date.slice(0, 7)))}</b>`,
                `<span class="val-est">${RR.peso(h.forecast)}</span>`,
                `${RR.peso(h.lower)} to ${RR.peso(h.upper)}`,
                `${pesoSigned(h.lower - h.forecast)} / ${pesoSigned(h.upper - h.forecast)}`,
            ],
        }));
        // Small notes: why a "last price" place shows the same estimate for 3 months,
        // and why the estimate is not always in the middle of the range.
        const usesLastPrice = f.selected_model === "Naive (last price)";
        const lopsided = Math.abs(lo1 + hi1) >= 0.05;
        const rangeNotes = (usesLastPrice
            ? `<p class="meta range-note">${esc(L.label)} uses the last real price (${esc(monthText(f.previous_month))}) as its estimate, because no method beat it in testing. That is why all 3 months show the same estimate, while the likely range gets wider.</p>`
            : "") + (lopsided
            ? `<p class="meta range-note">The estimate is not always in the middle of the range, because past misses were not the same size on both sides.</p>`
            : "");
        const rangeHtml =
            `<p>The 80% likely range is based on the model's past forecast errors. In testing, this range is designed to cover about 8 out of 10 actual prices. It is an estimate, not a guarantee, and actual prices may fall outside it.</p>` +
            `<div class="range-viz" aria-hidden="true">` +
            `<div class="range-bar"><span class="range-tail">1 in 10 chance lower</span><span class="range-mid"><i style="left:${markPct.toFixed(1)}%"></i></span><span class="range-tail">1 in 10 chance higher</span></div>` +
            `<div class="range-labels"><span>${RR.peso(h1.lower)}</span><span class="val-est">Estimate ${RR.peso(h1.forecast)}</span><span>${RR.peso(h1.upper)}</span></div></div>` +
            `<p><b>For ${esc(fullMonth(h1.date.slice(0, 7)))}:</b> the estimate is <span class="val-est">${RR.peso(h1.forecast)}</span>. There is about an 8 in 10 chance the real price will be between <b>${RR.peso(h1.lower)}</b> and <b>${RR.peso(h1.upper)}</b>, a 1 in 10 chance it will be lower, and a 1 in 10 chance it will be higher.</p>` +
            `<p><b>Where the range comes from:</b> we tested the method on ${used ? used.tests : "past"} past months and noted how far off it was each time. Leaving out the biggest 1 in 10 misses on each side, the misses went from <b>${RR.signedPeso(lo1)}</b> to <b>${RR.signedPeso(hi1)}</b>. Adding these to the estimate gives the range: ${RR.peso(h1.forecast)} ${lo1 < 0 ? "−" : "+"} ${RR.peso(Math.abs(lo1))} = ${RR.peso(h1.lower)}, and ${RR.peso(h1.forecast)} + ${RR.peso(Math.abs(hi1))} = ${RR.peso(h1.upper)}.</p>` +
            `<p><b>Why later months have a wider range:</b> each month further ahead builds on an estimate instead of a real price, so small errors add up.</p>` +
            rangeNotes +
            table([{ label: "Month", left: true }, { label: "Estimate" }, { label: "Likely Range" }, { label: "Past Misses Added" }], rangeRows);

        /* ---- "How was this estimate calculated?" ---- */
        const hist = rowsOf(P).filter((r) => RR.monthKey(r.d) <= f.previous_month);
        const last7 = hist.slice(-7);
        const y = hist.map((r) => r.p);
        const n = y.length;
        const recentRows = last7.map((r, i) => {
            const prev = i > 0 ? last7[i - 1].p : (hist[n - 8] ? hist[n - 8].p : null);
            const ch = prev === null ? null : r2(r.p - prev);
            return { cells: [esc(fullMonth(RR.monthKey(r.d))), `<span class="val-actual">${RR.peso(r.p)}</span>`, ch === null ? "–" : `<span class="${cls(ch)}">${RR.signedPeso(ch)}</span>`] };
        });
        const mk = (i) => monthText(RR.monthKey(hist[n - i].d));
        const feat = n >= 7 ? [
            [`Change last month (${mk(2)} to ${mk(1)})`, y[n - 1] - y[n - 2]],
            [`Change the month before (${mk(3)} to ${mk(2)})`, y[n - 2] - y[n - 3]],
            [`Change three months ago (${mk(4)} to ${mk(3)})`, y[n - 3] - y[n - 4]],
            [`Change over the last 3 months (${mk(4)} to ${mk(1)})`, y[n - 1] - y[n - 4]],
            [`Change over the last 6 months (${mk(7)} to ${mk(1)})`, y[n - 1] - y[n - 7]],
        ] : [];
        const isML = /Random Forest|Linear Regression/.test(f.selected_model);
        const isRF = /Random Forest/.test(f.selected_model);
        const change1 = r2(h1.forecast - f.previous_price);

        let start = f.previous_price;
        const chainRows = f.horizons.map((h, i) => {
            const ch = r2(h.forecast - start);
            const row = { cells: [
                `<b>${esc(monthText(h.date.slice(0, 7)))}</b>`,
                `<span class="${i === 0 ? "val-actual" : "val-est"}">${RR.peso(start)}</span><small class="cell-note">${i === 0 ? "latest actual price" : "previous month's estimate"}</small>`,
                `<span class="${cls(ch)}">${RR.signedPeso(ch)}</span>`,
                `<b class="val-est">${RR.peso(h.forecast)}</b>`,
            ] };
            start = h.forecast;
            return row;
        });

        const step = (num, title, body) => `<li><span class="num">${num}</span><div><b>${title}</b>${body}</div></li>`;
        const calcHtml = `<ol class="calc-steps">` +
            step(1, "Start with the latest PSA prices",
                `<p>These are the official prices for ${esc(L.label)}, ${esc(cLabel())}, for the last ${last7.length} months.</p>` +
                table([{ label: "Month & Year", left: true }, { label: "Actual Price" }, { label: "Change from Previous Month" }], recentRows)) +
            (isML
                ? step(2, "Measure how the price has been moving",
                    `<p>The method does not guess the price directly. It looks at these numbers, worked out from the table above, and the time of year (${esc(FULL[+h1.date.slice(5, 7) - 1])}):</p>` +
                    `<ul class="feat-list">${feat.map(([t, v]) => `<li><span>${esc(t)}</span><b class="${cls(r2(v))}">${RR.signedPeso(r2(v))}</b></li>`).join("")}</ul>`) +
                  step(3, isRF ? "Ask 300 decision trees and average their answers" : "Apply the straight-line rule",
                    isRF
                        ? `<p>A <b>decision tree</b> is a list of yes-or-no questions learned from past months, for example: <i>"Did the price fall last month? Is it the start of the year?"</i> At the end of the questions, the tree gives the change that usually followed in similar past months.</p>` +
                          `<p><b>Random Forest Regression</b> builds 300 such trees, each from a different random sample of past months since January 2018. Like asking 300 people instead of one, each tree gives its own guess, and the forest uses the <b>average of all 300 guesses</b>. For ${esc(monthText(h1.date.slice(0, 7)))}, the average guess is a change of <b class="${cls(change1)}">${RR.signedPeso(change1)}</b>.</p>` +
                          `<p class="meta">The example questions show the idea. The real trees choose their own questions from the numbers in step 2.</p>`
                        : `<p>It uses one straight-line rule, learned from past months, that turns the numbers in step 2 into an expected change. For ${esc(monthText(h1.date.slice(0, 7)))}, the expected change is <b class="${cls(change1)}">${RR.signedPeso(change1)}</b>.</p>`)
                : step(2, `How ${esc(methodName(f.selected_model))} works`,
                    `<p>${esc(METHOD_HOW[f.selected_model] || "")} For ${esc(monthText(h1.date.slice(0, 7)))}, this gives a change of <b class="${cls(change1)}">${RR.signedPeso(change1)}</b>.</p>` +
                    (f.beats_naive ? "" : `<p>It is used for ${esc(L.label)} because no other method was more accurate in testing.</p>`))) +
            step(isML ? 4 : 3, "Add the change to the latest price",
                `<p class="calc-eq"><span class="val-actual">${RR.peso(f.previous_price)}</span> <span>${change1 < 0 ? "−" : "+"}</span> <span class="${cls(change1)}">${RR.peso(Math.abs(change1))}</span> <span>=</span> <b class="val-est">${RR.peso(h1.forecast)}</b></p>` +
                `<p>This is the estimate for ${esc(fullMonth(h1.date.slice(0, 7)))}.</p>`) +
            step(isML ? 5 : 4, "Repeat for the next two months",
                `<p>The ${esc(monthText(h1.date.slice(0, 7)))} estimate becomes the starting price for the next month, and so on.</p>` +
                table([{ label: "Month", left: true }, { label: "Starting Price" }, { label: "Expected Change" }, { label: "Estimate" }], chainRows)) +
            `</ol><p class="meta">Amounts are rounded to the nearest centavo.</p>`;

        return {
            html: head("Next 3 Months", "") +
                `<div class="grid kpis forecast-kpis">${cards}</div>` +
                `<section class="card why-box" id="whyBox" aria-live="polite" hidden></section>` +
                `<section class="card fc-chart-card"><div class="row"><div><h2>Price History and Estimates</h2>` +
                `<p class="meta">${esc(cLabel())} · PHP per kg · ${esc(rangeText())}</p></div>` +
                `<button class="btn" id="print" type="button">Print Report</button></div>` +
                (forecastShowsEstimates(P) ? "" :
                    `<p class="note" data-state="range-note">The estimates start after ${esc(monthText(f.previous_month))}. Set the date range to end at ${esc(monthText(f.previous_month))} to see them on this chart.</p>`) +
                `<div class="chart"><canvas id="c-fc" role="img" aria-label="Monthly prices for the chosen date range with the estimates and their likely range"></canvas></div>` +
                `</section>` +
                `<section class="card explain-card"><h2>Understand These Numbers</h2>` +
                `<details class="explain"><summary><span>What does the likely range mean?</span></summary><div class="explain-body">${rangeHtml}</div></details>` +
                `<details class="explain"><summary><span>How was this estimate calculated? (step by step)</span></summary><div class="explain-body">${calcHtml}</div></details>` +
                `</section>`,
            after() {
                chart("c-fc", forecastChartConfig(P));
                wireWhyCards(P, L, f);
                const printButton = $("#print");
                if (printButton) printButton.onclick = printReport;
                wireKpiHelp();
            },
        };
    }

    function viewModel() {
        const mm = S.data.metrics;

        if (!mm) {
            return {
                html: head("Forecast Accuracy", "") +
                    `<div class="note">The accuracy results file is missing. Run scripts/export_web_data.py.</div>`
            };
        }

        const firstLocation = Object.values(mm.locations)[0];
        const tests = firstLocation.models[0].tests;

        // One card per selected place (the main place first).
        const blocks = S.places.map((id) => locOf(id)).filter((l) => l && mm.locations[l.id]).map((l) => {
            const info = mm.locations[l.id];
            const used = info.models.find((r) => r.model === info.selected_model) || info.models[0];
            const worst = Math.max(...info.models.map((r) => r.mae));
            const fc = fcOf(l.id);
            const next = fc && fc.all_models_next_month ? fc.all_models_next_month : {};
            const nextMonth = fc ? monthText(fc.horizons[0].date.slice(0, 7)) : "";

            const bars = info.models.slice().sort((x, y) => x.mae - y.mae).map((r) => {
                const on = r.model === info.selected_model;
                return `<li class="${on ? "on" : ""}">` +
                    `<span class="acc-name"><b>${esc(methodName(r.model))}</b>${on ? ' <span class="tag">Used</span>' : ""}` +
                    typeChip(r.model) + plainLine(r.model) +
                    `<small>${esc(methodNote(r.model))}</small></span>` +
                    `<span class="acc-bar" aria-hidden="true"><i style="width:${Math.max(4, (r.mae / worst) * 100).toFixed(1)}%"></i></span>` +
                    `<span class="acc-val">${RR.peso(r.mae)}</span>` +
                    `<span class="acc-next">${next[r.model] !== undefined ? `<span class="val-est">${RR.peso(next[r.model])}</span>` : "–"}</span></li>`;
            }).join("");

            return `<section class="card acc-card" style="--c:${esc(l.color)}">` +
                `<div class="acc-top">` +
                `<div><p class="kicker">${esc(l.label)} · ${esc(cLabel())}</p>` +
                `<h2>Usually off by about <span class="acc-big">${RR.peso(used.mae)}</span> per kilo</h2></div>` +
                `<div class="acc-pills">` +
                `<span class="acc-pill"><b>${esc(methodName(info.selected_model))}</b> method used</span>` +
                `<span class="acc-pill"><b>${used.mape_pct.toFixed(1)}%</b> average miss</span>` +
                `<span class="acc-pill"><b>${tests}</b> months tested</span>` +
                `</div></div>` +
                `<h3>How Each Method Did</h3>` +
                `<div class="acc-head" aria-hidden="true"><span>Method</span><span>Shorter is better</span><span>Average Miss</span><span>${esc(nextMonth)} Estimate</span></div>` +
                `<ul class="acc-bars">${bars}</ul>` +
                `<details class="tech"><summary>Technical details</summary>` +
                table([
                    { label: "Method", left: true },
                    { label: "MAE (PHP/kg)" },
                    { label: "RMSE (PHP/kg)" },
                    { label: "MAPE (%)" },
                    { label: "RMSE vs Naive" }
                ], info.models.map((r) => ({
                    cls: r.model === info.selected_model ? "sel" : "",
                    cells: [
                        esc(r.model) + (r.model === info.selected_model ? ' <span class="tag">Selected</span>' : ""),
                        r.mae.toFixed(3), r.rmse.toFixed(3), r.mape_pct.toFixed(2), r.rmse_vs_naive.toFixed(3)
                    ]
                }))) +
                `<p class="meta">MAE is the average miss in pesos. RMSE counts big misses more. MAPE is the average miss in percent. A value below 1.00 in the last column means the method beat repeating last month's price.</p>` +
                `</details></section>`;
        }).join("");

        // Plain explanations, grouped: simple rules, then the statistical model, then machine learning.
        const explain = {
            "Naive (last price)": "The simplest guess: next month costs the same as this month. It is the benchmark, so any other method must beat it to be used.",
            "Naive with drift": "Starts from the latest price and adds the usual monthly change, which is the average change from January 2018 to now.",
            "Seasonal naive (same month last year)": "Copies the price from the same month a year earlier. It only works well when prices repeat every year.",
            "Exponential smoothing (damped trend)": "Blends recent prices, giving the newest months the most weight, and follows their direction while slowly easing it.",
            "Linear Regression": "Learns one straight-line formula from past months that links recent price changes and the time of year to next month's change.",
            "Random Forest Regression": "Uses 300 decision trees. Each tree is a list of yes-or-no questions about recent price changes and the time of year, learned from past months. Each tree guesses next month's change, and the forest takes the average of the 300 guesses.",
        };
        const group = (type) => Object.keys(explain).filter((m) => methodType(m) === type).map((m) =>
            `<div class="method${/Random Forest/.test(m) ? " method-rf" : ""}"><b>${esc(methodName(m))}</b>` +
            plainLine(m) + `<p class="method-formula">${esc(methodNote(m))}</p><p>${esc(explain[m])}</p></div>`).join("");

        const steps = [
            ["Hide a past month", "We pretend we do not know the price of a month that already happened."],
            ["Estimate it", "Each method estimates that month using only the months before it, just like a real forecast."],
            ["Compare with the real price", `We measure how far off each estimate was, then repeat this for ${tests} months.`],
        ];

        return {
            html: head("Forecast Accuracy", "") +
                blocks +
                `<section class="card explain-card">` +
                `<details class="explain"><summary><span>The Methods We Compared</span></summary><div class="explain-body">` +
                `<h3 class="method-group">Simple Rules</h3><p class="meta method-group-note">Fixed formulas. Nothing is learned from the data.</p><div class="method-grid">${group("Simple rule")}</div>` +
                `<h3 class="method-group">Statistical Model</h3><p class="meta method-group-note">A formula whose settings are fitted to past prices, so it adjusts to the data without machine learning.</p><div class="method-grid">${group("Statistical")}</div>` +
                `<h3 class="method-group">Machine Learning</h3><p class="meta method-group-note">Learns patterns from past months and uses them to estimate the next change.</p><div class="method-grid">${group("Machine learning")}</div>` +
                `</div></details>` +
                `<details class="explain"><summary><span>How We Tested</span></summary><div class="explain-body"><ol class="check-steps">` +
                steps.map(([t, d], i) => `<li><span class="num">${i + 1}</span><b>${esc(t)}</b><p>${esc(d)}</p></li>`).join("") +
                `</ol><p class="meta">A method is used only if it beats repeating last month's price. Past accuracy does not guarantee future accuracy.</p></div></details>` +
                `</section>`,
        };
    }

    function viewAbout() {
        const months = allMonths();
        const kinds = (S.data.commodities || []).length || 1;
        const placeCount = S.data.locations.length;
        const features = [
            ["i-home", "See the latest prices", "The newest official monthly price for each kind of rice."],
            ["i-chart", "Look back", "Monthly prices since January 2018, with yearly summaries."],
            ["i-compare", "Compare places", "Put the national average beside another place."],
            ["i-spark", "Look ahead", "Estimates for the next three months, checked against past prices."],
        ];

        return {
            html: head("About", "") +
                `<section class="about-hero">` +
                `<img src="images/logo.png" alt="" width="56" height="56">` +
                `<div><h2>Rice prices in the Philippines, made easy to read.</h2>` +
                `<p>RICECAST-PH turns official monthly rice prices into simple charts and short estimates, so anyone can see where prices are and where they may be heading.</p>` +
                `<div class="about-chips"><span>Official PSA data</span><span>Free to use</span><span>No sign-up</span></div></div></section>` +
                `<div class="fact-grid">` +
                `<div class="fact"><span>Data source</span><b>PSA OpenSTAT</b></div>` +
                `<div class="fact"><span>Period</span><b>${esc(monthText(months[0]))} – ${esc(monthText(months[months.length - 1]))}</b></div>` +
                `<div class="fact"><span>Kinds of rice</span><b>${kinds}</b></div>` +
                `<div class="fact"><span>Places</span><b>${placeCount}</b></div>` +
                `</div>` +
                `<section class="card"><h2>What You Can Do</h2><div class="feature-grid">` +
                features.map(([icon, t, d]) => `<div class="feature-tile"><svg aria-hidden="true"><use href="#${icon}" /></svg><b>${esc(t)}</b><p>${d}</p></div>`).join("") +
                `</div></section>` +
                `<section class="card callout"><h2>Good to Know</h2><ul class="clean-list">` +
                `<li>Prices are monthly averages from PSA surveys, not live store prices.</li>` +
                `<li>Estimates use past prices only. Sudden events such as storms or new policies can change prices quickly.</li>` +
                `<li>RICECAST-PH is independent and is not an official PSA website.</li>` +
                `</ul></section>` +
                ``,
        };
    }

    /* Help questions and glossary words (Help page and the search in the top bar). */
    const HELP_FAQS = [
        ["What do the colours mean?", "Green numbers are actual prices and purple numbers are estimates. Red ▲ means the price went up; blue ▼ means it went down."],
        ["How do I save or print the numbers?", "Use Download CSV for a spreadsheet, or Print Report for a paper or PDF copy. On Price History, View Full Records lists every month and can be printed."],
        ["Where do the prices come from?", "From the Philippine Statistics Authority (PSA) OpenSTAT. They are the official monthly average retail prices."],
        ["Are these the prices in my local store?", "Not exactly. They are averages from stores that PSA surveys each month. Your store's price may be higher or lower."],
        ["How often is the data updated?", "Once a month, after PSA publishes the newest month."],
        ["How is the forecast made?", "Six methods were tested on past prices and the most accurate one is used. On Next 3 Months, press \"How was this estimate calculated?\" to see every step with the real numbers."],
        ["Why is a year marked \"Partial\"?", "That year has fewer than 12 months of data, usually because the year is not over yet."],
        ["How do I see every month in a date range?", "Set the dates in the top bar, open Price History, then press View Full Records. You can print it there."],
    ];
    const HELP_TERMS = [
        ["Actual price", "The official PSA average price for a month that has already happened."],
        ["Estimate (forecast)", "The expected price for a coming month. It is not a guaranteed price."],
        ["Likely range (80% range)", "There is about an 8 in 10 chance the real price lands inside this range, like a weather forecast's \"80% chance of rain.\""],
        ["Last month's price (benchmark)", "The simplest guess: next month's price equals this month's. A method is used only if it beats this."],
        ["Average miss (MAE)", "On average, how many pesos per kilo an estimate was off in testing."],
        ["RMSE", "Like the average miss, but big misses count more. Lower is better."],
        ["MAPE", "The average miss in percent of the price."],
        ["Gap", "One place's price minus the other place's price in the same month."],
        ["Year-to-year", "The change from the same month one year earlier."],
        ["Three-month trend", "Increasing or Decreasing if the price moved more than 1% in three months. Otherwise Relatively Stable."],
        ["Partial year", "A year with fewer than 12 months of data."],
        ["Regular-Milled, Well-Milled, Special Rice", "The three kinds of rice PSA tracks. They differ in milling and quality, so their prices differ."],
    ];

    /* ---------- Send Feedback ----------
       Messages go straight to the team's email, through one of two free services:
         1. EmailJS  (CONFIG.EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY):
            uses our own RICECAST-PH email design (docs/feedback-email-template.html).
         2. Web3Forms (CONFIG.FEEDBACK_ACCESS_KEY): plain Web3Forms email layout.
       These keys are public by design: they can only send messages to our own inbox.
       With neither, the button opens an email draft (CONFIG.FEEDBACK_EMAIL) or a GitHub issue. */
    const WEB3FORMS_API = "https://api.web3forms.com/submit";
    const EMAILJS_API = "https://api.emailjs.com/api/v1.0/email/send";
    const useEmailJs = () => !!(C.EMAILJS_SERVICE_ID && C.EMAILJS_TEMPLATE_ID && C.EMAILJS_PUBLIC_KEY);
    const canSendDirect = () => useEmailJs() || !!C.FEEDBACK_ACCESS_KEY;

    async function sendFeedback(f) {
        if (f.botcheck) return;                       // the hidden spam box was ticked: a robot, not a person
        const sentAt = new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) + " (PHT)";
        if (useEmailJs()) {
            const res = await fetch(EMAILJS_API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    service_id: C.EMAILJS_SERVICE_ID,
                    template_id: C.EMAILJS_TEMPLATE_ID,
                    user_id: C.EMAILJS_PUBLIC_KEY,
                    template_params: {
                        topic: f.topic,
                        message: f.message,
                        reply_email: f.email || "",
                        reply_text: f.email || "Not given",
                        page: f.page,
                        details: f.details,
                        sent_at: sentAt,
                        site_url: location.origin + location.pathname.replace(/[^/]*$/, ""),
                        logo_url: new URL("images/logo.png", location.href).href,
                    },
                }),
            });
            if (!res.ok) throw new Error((await res.text()) || "Sending failed");
            return;
        }
        const res = await fetch(WEB3FORMS_API, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
                access_key: C.FEEDBACK_ACCESS_KEY,
                subject: `RICECAST-PH feedback: ${f.topic}`,
                from_name: "RICECAST-PH website",
                topic: f.topic, message: f.message, email: f.email || undefined,
                details: `Page: ${f.page}\n${f.details}\nSent: ${sentAt}`,
            }),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.success) throw new Error(out.message || "Sending failed");
    }

    /* "Thank you" pop-up in the middle of the screen, closed with OK or ×. */
    function showSentDialog() {
        const d = $("#fbDoneDialog");
        if (!d || typeof d.showModal !== "function") return;
        d.showModal();
        const ok = $("#fbDoneOk");
        if (ok) ok.focus();
    }

    function viewFeedback() {
        const direct = canSendDirect();
        return {
            html: head("Send Feedback", "") +
                `<section class="card feedback-card">` +
                `<form class="feedback-form" id="feedbackForm" novalidate>` +
                `<label>Topic<select id="fbTopic"><option>Wrong or missing number</option><option>Page not working</option><option>Suggestion</option><option>Question</option><option>Other</option></select></label>` +
                `<label>Message<textarea id="fbMessage" rows="6" maxlength="2000" required></textarea><small class="fb-count" id="fbCount">0 / 2000</small></label>` +
                `<label>Your email (optional)<input id="fbEmail" type="email" autocomplete="email" placeholder="Only if you want a reply"></label>` +
                // Hidden trap for spam robots: people never see or tick this box.
                `<input type="checkbox" name="botcheck" id="fbBot" class="fb-trap" tabindex="-1" autocomplete="off" aria-hidden="true">` +
                `<p class="meta">${direct
                    ? "Your message is sent to the RICECAST-PH team by email. Do not include passwords or other private information."
                    : C.FEEDBACK_EMAIL
                        ? "Send Feedback opens your email app with this message."
                        : "Send Feedback opens a GitHub feedback form in a new tab, filled in with this message. A free GitHub account is needed to submit it."}</p>` +
                `<div class="fb-actions"><button class="btn pri" id="fbSend" type="submit">Send Feedback</button>` +
                `<p class="fb-status" id="fbStatus" role="status" aria-live="polite"></p></div>` +
                `</form></section>`,
            after() {
                const form = $("#feedbackForm");
                if (!form) return;
                const msg = $("#fbMessage"), count = $("#fbCount"), status = $("#fbStatus"), send = $("#fbSend");
                const say = (text, kind) => { status.textContent = text; status.className = "fb-status " + (kind || ""); };
                msg.oninput = () => { count.textContent = `${msg.value.length} / 2000`; };

                form.onsubmit = async (e) => {
                    e.preventDefault();
                    const topic = $("#fbTopic").value;
                    const message = msg.value.trim();
                    const email = $("#fbEmail").value.trim();
                    if (!message) { say("Please write a message first.", "err"); msg.focus(); return; }
                    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say("Please check your email address, or leave it empty.", "err"); return; }
                    const context = `Page: ${location.href}\nKind of rice: ${cLabel()}\nPlaces: ${S.places.join(", ")}\nLanguage: ${LANG.get()}`;

                    if (!canSendDirect()) {
                        const body = `${message}\n\n${context}`;
                        const url = C.FEEDBACK_EMAIL
                            ? `mailto:${C.FEEDBACK_EMAIL}?subject=${encodeURIComponent("RICECAST-PH: " + topic)}&body=${encodeURIComponent(body)}`
                            : `${FEEDBACK_URL}?title=${encodeURIComponent(topic)}&body=${encodeURIComponent(body)}`;
                        window.open(url, "_blank", "noopener");
                        return;
                    }

                    send.disabled = true;
                    say("Sending…");
                    try {
                        await sendFeedback({
                            topic, message, email,
                            page: location.href,
                            details: `Kind of rice: ${cLabel()} · Places: ${S.places.join(", ")} · Language: ${LANG.get() === "fil" ? "Filipino" : "English"}`,
                            botcheck: $("#fbBot").checked,
                        });
                        form.reset();
                        count.textContent = "0 / 2000";
                        say("");
                        showSentDialog();
                    } catch (err) {
                        say("Sorry, your feedback could not be sent. Check your internet connection and try again.", "err");
                    } finally {
                        send.disabled = false;
                    }
                };
            },
        };
    }

    function viewHelp() {
        const faqs = HELP_FAQS;
        const terms = HELP_TERMS;
        return {
            html: head("Help and Glossary", "") +
                `<section class="help-hero">` +
                `<div><h2>How can we help?</h2><p>Search the questions and terms below, or take a one-minute tour of the dashboard.</p></div>` +
                `<div class="help-hero-actions">` +
                `<label class="help-search"><svg aria-hidden="true"><use href="#i-search" /></svg><input id="helpSearch" type="search" placeholder="Search, for example: estimate, gap, print" aria-label="Search help"></label>` +
                `<button class="btn pri" id="startTour" type="button">Take the Tour</button></div></section>` +
                `<p class="note" id="helpEmpty" hidden>No matches. Try another word, or send us your question on the Send Feedback page.</p>` +
                `<section class="card help-block"><h2>Common Questions</h2><div class="faq-list">` +
                faqs.map(([q, a]) => `<details class="help-item" name="helpfaq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("") +
                `</div></section>` +
                `<section class="card help-block"><details class="explain" id="glossary"><summary><span>Glossary: what the words on this website mean</span></summary>` +
                `<div class="explain-body"><dl class="terms">` +
                terms.map(([t, d]) => `<div class="help-item"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("") +
                `</dl></div></details></section>` +
                `<section class="card help-cta"><div><h2>Still need help?</h2>` +
                `<p class="meta">Report a wrong number, a page that does not work, or share an idea.</p></div>` +
                `<a class="btn pri" href="#feedback">Send Feedback</a></section>`,
            after() {
                const tourBtn = $("#startTour");
                if (tourBtn) tourBtn.onclick = () => {
                    S.tourPending = true;
                    location.hash = "#dashboard";
                };
                wireHelpSearch();
                // Opened from the top-bar search: show the matching questions and words.
                if (S.helpQuery) {
                    const input = $("#helpSearch");
                    if (input) { input.value = S.helpQuery; input.oninput(); }
                    S.helpQuery = null;
                }
            },
        };
    }

    /* Help page search: hides the questions, steps and terms that do not contain the words typed. */
    function wireHelpSearch() {
        const input = $("#helpSearch");
        if (!input) return;
        input.oninput = () => {
            const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
            let shown = 0;
            document.querySelectorAll(".help-item").forEach((item) => {
                const text = item.textContent.toLowerCase();
                const hit = words.every((w) => text.includes(w));
                item.hidden = !hit;
                if (hit) shown++;
                if (item.tagName === "DETAILS") item.open = hit && words.length > 0;
            });
            document.querySelectorAll(".help-block").forEach((block) => {
                block.hidden = !block.querySelector(".help-item:not([hidden])");
            });
            const glossary = $("#glossary");
            if (glossary && words.length) glossary.open = !!glossary.querySelector(".help-item:not([hidden])");
            const empty = $("#helpEmpty");
            if (empty) empty.hidden = shown > 0;
        };
    }

    function viewPrivacy() {
        return {
            html: head("Privacy, Terms and Accessibility", "How this website handles information, the terms for using it, and how it supports all users.") +
                `<section class="card legal"><h2>Privacy Notice</h2>` +
                `<p>This notice follows the Data Privacy Act of 2012 (Republic Act No. 10173). Last updated: December 2026.</p>` +
                `<p><b>What we collect.</b> Using this website needs no account and collects no personal information. The rice prices are public statistics from the Philippine Statistics Authority (PSA).</p>` +
                `<p><b>Settings saved on your device.</b> Your choices, such as the kind of rice, places and language, are saved in your own browser so they stay on your next visit. They are not sent to us. You can remove them by clearing this website's data in your browser.</p>` +
                `<p><b>Feedback.</b> The Send Feedback form sends your message to the RICECAST-PH team by email through a form service (EmailJS or Web3Forms). We receive the topic, your message, the page you were on, and your email address only if you type it. We use feedback only to fix and improve the website, and do not share it.</p>` +
                `<p><b>Services we use.</b> The website is served by a web host, reads prices from a Supabase database, and loads fonts from Google Fonts and the chart library from a public content network. Like any website, these services may record technical data such as your IP address.</p></section>` +
                `<section class="card legal"><h2>Terms of Use</h2>` +
                `<p>Prices come from PSA OpenSTAT and are monthly averages from surveyed outlets, not live store prices. Estimates are based on past prices only and are not guaranteed. Do not use them as the only basis for buying, selling or policy decisions.</p>` +
                `<p>You may use and share the numbers with credit to the Philippine Statistics Authority (PSA) OpenSTAT as the source. RICECAST-PH is independent and is not an official PSA or government website.</p></section>` +
                `<section class="card legal"><h2>Accessibility</h2>` +
                `<p>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. Pages work with a keyboard, buttons are at least 44 pixels where possible, charts have text descriptions, and every number shown is also available as a table or CSV download.</p>` +
                `<p>If something is hard to use, please tell us through <a href="#feedback">Send Feedback</a>.</p></section>`,
        };
    }

    /* ---------- Where to Buy Cheaper in Cebu ----------
       Prices come from web/data/cebu_markets.json, made by scripts/update_cebu_markets.py from the
       DA-7 Price Watch posts (data/cebu_markets.csv). To keep the page honest about how current it is:
       prices up to 7 days old are shown normally, 8-30 days old get a warning, older ones are hidden. */
    let marketsPromise = null;
    const loadMarkets = () => marketsPromise || (marketsPromise = (typeof fetch === "function"
        ? fetch("data/cebu_markets.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(null)));
    const MK = { kind: null, origin: "all", place: null, sort: "price", msg: "" };
    // ---- "Where are you?": distance from the user's town (or phone location) to each market ----
    const PLACE_KEY = "ricecast.place";
    const CEBU_BOX = { latMin: 9.3, latMax: 11.4, lonMin: 123.2, lonMax: 124.7 };

    // Straight-line distance in km (haversine formula).
    function kmBetween(a, b) {
        const R = 6371, rad = (d) => (d * Math.PI) / 180;
        const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
    }

    // "bantayan", "Toledo", "toledo city", "Lapu Lapu" -> the matching town object.
    function findTown(towns, text) {
        const norm = (t) => String(t || "").toLowerCase().replace(/\bcity\b/g, "").replace(/[^a-z]/g, "");
        const q = norm(text);
        if (!q) return null;
        return towns.find((t) => norm(t.name) === q) || towns.find((t) => norm(t.name).startsWith(q)) || null;
    }

    function nearestTown(towns, lat, lon) {
        let best = null, bestKm = Infinity;
        towns.forEach((t) => {
            const km = kmBetween({ lat, lon }, t);
            if (km < bestKm) { best = t; bestKm = km; }
        });
        return best;
    }


    function daysAgo(iso) {
        const [y, m, d] = iso.split("-").map(Number);
        const now = new Date();
        const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.round((today - Date.UTC(y, m - 1, d)) / 86400000);
    }

    function marketsHtml(mk) {
        const fil = LANG.get() === "fil";
        const T = (en, tl) => (fil ? tl : en);
        const niceDate = (t) => { const [mo, yr] = monthText(t.slice(0, 7)).split(" "); return `${mo} ${+t.slice(8, 10)}, ${yr}`; };
        const agoText = (n) => n <= 0 ? T("today", "ngayon") : n === 1 ? T("yesterday", "kahapon") : T(`${n} days ago`, `${n} araw na ang nakalipas`);
        const KINDS = [["regular", "Regular-Milled"], ["well-milled", "Well-Milled"], ["premium", "Premium"], ["special", "Special"]];
        const KIND_NOTE = {
            regular: T("Most affordable everyday rice", "Pinakamurang pang-araw-araw na bigas"),
            "well-milled": T("Whiter, everyday rice", "Mas maputing pang-araw-araw na bigas"),
            premium: T("Fewer broken grains", "Mas kaunting durog na butil"),
            special: T("Fancy or specialty rice", "Espesyal na uri ng bigas"),
        };
        const ORIG = [["all", T("Local and Imported", "Lokal at Angkat")], ["local", T("Local", "Lokal")], ["imported", T("Imported", "Angkat")]];
        const originText = (o) => (o === "local" ? T("Local", "Lokal") : o === "imported" ? T("Imported", "Angkat") : "");
        const freshDays = (mk && mk.fresh_days) || 7, maxDays = (mk && mk.max_days) || 30;
        const allRows = ((mk && mk.rows) || []).map((r) => Object.assign({ age: daysAgo(r.date) }, r));
        const olderMax = (mk && mk.older_max_days) || 365;
        const isDa7 = (r) => /^DA-7/.test(r.source_name || "DA-7");
        // Recent prices of a known kind: the only ones used for "cheapest", lists and suggestions.
        const usable = allRows.filter((r) => r.age <= maxDays && r.kind !== "any");
        // Other reports, shown separately and clearly marked: town prices older than ${maxDays} days
        // (up to a year) and recent prices whose source does not say the kind of rice.
        const others = allRows.filter((r) => (r.kind === "any" && r.age <= maxDays) ||
            (r.kind !== "any" && !isDa7(r) && r.age > maxDays && r.age <= olderMax));

        if (!MK.kind) {
            const c = S.data && S.data.commodity ? S.data.commodity.key : "regular";
            MK.kind = ["regular", "well-milled", "special"].includes(c) ? c : "regular";
        }

        // For one kind of rice: each market's lowest average price, cheapest first.
        const marketsFor = (kind) => {
            const byMarket = new Map();
            usable.filter((r) => r.kind === kind && (MK.origin === "all" || r.origin === MK.origin)).forEach((r) => {
                const k = r.market.toLowerCase();
                const cur = byMarket.get(k);
                if (!cur || r.average < cur.average) byMarket.set(k, r);
            });
            return [...byMarket.values()].sort((a, b) => a.average - b.average || a.market.localeCompare(b.market));
        };
        const money = (v) => RR.peso(Math.round(v * 100) / 100);
        // "DA-7 Weekly Price Watch" -> "DA-7"; "Bigasan Hub San Remigio (Facebook page)" -> "Bigasan Hub San Remigio".
        const shortSource = (r) => { const n = String(r.source_name || "DA-7 Weekly Price Watch"); return /^DA-7/.test(n) ? "DA-7" : n.replace(/\s*\(.*\)$/, ""); };

        // Freshness line for the whole page.
        let banner = "", isFresh = false;
        if (!allRows.length) {
            banner = `<div class="note mk-empty"><b>${T("No market prices yet.", "Wala pang presyo mula sa palengke.")}</b> ` +
                T("Prices will appear here once new market prices are added.", "Lalabas dito ang mga presyo kapag naidagdag na ang bagong presyo sa palengke.") + `</div>`;
        } else {
            const newest = mk.latest_check;
            const age = daysAgo(newest);
            const state = age <= freshDays ? "fresh" : age <= maxDays ? "old" : "expired";
            isFresh = state === "fresh";
            const msg = {
                fresh: T(`Newest prices: ${niceDate(newest)} (${agoText(age)}).`, `Pinakabagong presyo: ${niceDate(newest)} (${agoText(age)}).`),
                old: T(`The newest prices are from ${niceDate(newest)} (${agoText(age)}). They may have changed.`, `Ang pinakabagong presyo ay mula ${niceDate(newest)} (${agoText(age)}). Maaaring nagbago na ang mga ito.`),
                expired: T(`The last prices are from ${niceDate(newest)}, more than ${maxDays} days ago, so they are hidden until new prices are added.`, `Ang huling presyo ay mula ${niceDate(newest)}, higit ${maxDays} araw na ang nakalipas, kaya nakatago ang mga ito hangga't walang bagong presyo.`),
            }[state];
            banner = `<div class="mk-fresh ${state}" role="status"><span class="mk-dot" aria-hidden="true"></span>${esc(msg)}</div>`;
        }

        // "Cheapest this week": one card per kind of rice. Clicking a card shows that kind below.
        const cards = KINDS.map(([id, label]) => {
            const list = marketsFor(id);
            const on = id === MK.kind;
            if (!list.length) {
                return `<button type="button" class="mk-best is-empty" data-mk="kind" data-id="${id}" aria-pressed="${on}">` +
                    `<span class="mk-best-kind">${esc(label)}</span><span class="mk-best-none">${T("No price this week", "Walang presyo ngayong linggo")}</span></button>`;
            }
            const low = list[0].average, high = list[list.length - 1].average;
            const winners = list.filter((r) => r.average === low);
            const where = winners.map((r) => r.market).join(" & ");
            const save = high - low;
            return `<button type="button" class="mk-best${on ? " on" : ""}" data-mk="kind" data-id="${id}" aria-pressed="${on}">` +
                `<span class="mk-best-kind">${esc(label)} <small>${esc(KIND_NOTE[id])}</small></span>` +
                `<span class="mk-best-price">${money(low)}<small>/kg</small></span>` +
                `<span class="mk-best-where"><b>${esc(where)}</b>${esc(winners[0].city || "Cebu")}${winners.length === 1 && winners[0].origin ? " · " + esc(originText(winners[0].origin)) : ""}</span>` +
                (save > 0.004 && list.length > 1
                    ? `<span class="mk-best-save">${T(`Save up to ${money(save)} per kilo`, `Makatipid hanggang ${money(save)} bawat kilo`)}</span>`
                    : `<span class="mk-best-save muted">${list.length > 1 ? T("Same price in every market", "Pareho ang presyo sa bawat palengke") : T("Only one market has a price", "Isang palengke lang ang may presyo")}</span>`) +
                `</button>`;
        }).join("");
        const bestHtml = !allRows.length || !usable.length ? "" :
            `<section class="mk-best-wrap" aria-label="${esc(T("Lowest recorded price for each kind of rice", "Pinakamababang naitalang presyo sa bawat uri ng bigas"))}">` +
            `<h2>${T("Lowest Recorded Prices", "Pinakamababang Naitalang Presyo")}</h2>` +
            `<p class="meta">${T("Tap a kind of rice to compare every market.", "Pindutin ang uri ng bigas para makita ang lahat ng palengke.")}</p>` +
            `<div class="mk-best-grid">${cards}</div></section>`;

        const originChips = `<div class="kc-filters mk-filters"><div class="kc-group"><span class="kc-label">${T("Rice From", "Pinagmulan ng Bigas")}</span>` +
            ORIG.map(([id, label]) => `<button type="button" class="chip-toggle" data-mk="origin" data-id="${id}" aria-pressed="${id === MK.origin}">${esc(label)}</button>`).join("") +
            `</div></div>`;

        // ---- "Where are you?" box and the markets nearest to that place ----
        const towns = (mk && mk.towns) || [];
        const locOf = new Map(((mk && mk.market_locations) || []).map((m) => [m.name.toLowerCase(), m]));
        const place = MK.place;
        const kmTo = (market) => {
            const loc = locOf.get(String(market).toLowerCase());
            return place && loc ? kmBetween(place, loc) : null;
        };
        // Island of a market (from its city) and of the chosen place. Mactan is joined by bridges, so it counts as mainland.
        const islandOf = (x) => { const t = x && x.island != null ? x : towns.find((tw) => tw.name.toLowerCase() === String(x && x.city || "").toLowerCase()); return t && t.island && !/bridge/i.test(t.island) ? t.island : ""; };
        const needsFerry = (m) => place ? islandOf({ city: m.city }) !== islandOf(place) : false;
        const kmText = (km) => (km == null ? "" : km < 1 ? T("less than 1 km away", "wala pang 1 km ang layo") : T(`~${Math.round(km)} km away`, `~${Math.round(km)} km ang layo`));

        let whereHtml = "";
        if (allRows.length && towns.length) {
            let near = "";
            if (place) {
                // Every market that has a price this month, nearest first, with its price for the chosen kind.
                const names = [...new Set(usable.map((r) => r.market))];
                const kindLabelNear = KINDS.find((k) => k[0] === MK.kind)[1];
                const nearby = names.map((n) => {
                    const prices = usable.filter((r) => r.market === n && r.kind === MK.kind && (MK.origin === "all" || r.origin === MK.origin));
                    const best = prices.length ? prices.reduce((a, b) => (b.average < a.average ? b : a)) : null;
                    const any = usable.find((r) => r.market === n);
                    return { name: n, city: any.city, km: kmTo(n), best };
                }).filter((m) => m.km != null && m.best).sort((a, b) => a.km - b.km).slice(0, 3);
                const far = nearby.length && nearby[0].km > 25;
                const EXTRA_KM = 5;
                // Other reported prices within 20 km (older town prices, or kind not stated). Shown for
                // information only, with their date, and never used for the suggestion.
                const otherNear = [...new Set(others.map((r) => r.market))].map((n) => {
                    const list = others.filter((r) => r.market === n);
                    return { name: n, city: list[0].city, km: kmTo(n), list };
                }).filter((m) => m.km != null && m.km <= 20).sort((a, b) => a.km - b.km);
                const kindName = (k) => (k === "any" ? T("White rice (kind not stated)", "Puting bigas (hindi nakasaad ang uri)") : KINDS.find((x) => x[0] === k)[1]);
                const otherHtml = !otherNear.length ? "" :
                    `<div class="mk-other"><span class="mk-local-tag">${T("Other Reported Prices Near You", "Iba Pang Naiulat na Presyo Malapit sa Iyo")}</span>` +
                    `<p class="meta">${T("For your information only. These are older or not from a market check, so they are not used for the suggestion. Prices may have changed.", "Para sa iyong kaalaman lamang. Luma na o hindi galing sa pagsuri sa palengke ang mga ito, kaya hindi ginagamit sa mungkahi. Maaaring nagbago na ang presyo.")}</p>` +
                    `<ul class="mk-other-list">${otherNear.map((m) => {
                        const r0 = m.list[0];
                        const old = r0.age > maxDays;
                        const tag = old ? T(`Older price · ${niceDate(r0.date)}`, `Lumang presyo · ${niceDate(r0.date)}`)
                            : T(`Not official · ${niceDate(r0.date)}`, `Hindi opisyal · ${niceDate(r0.date)}`);
                        const prices = m.list.slice().sort((a, b) => a.average - b.average).map((r) =>
                            `<span>${esc(kindName(r.kind))}: <b>${r.kind === "any" && r.low != null && r.high != null ? `${money(r.low)} – ${money(r.high)}` : money(r.average)}</b></span>`).join("");
                        return `<li><div><b>${esc(m.name)}</b><span class="mk-badge old">${esc(tag)}</span>` +
                            `<span class="mk-meta">${esc(m.city || "Cebu")} · ${esc(kmText(m.km))}${needsFerry(m) ? " · " + esc(T("ferry ride needed", "kailangang sumakay ng barko")) : ""}</span>` +
                            `<span class="mk-other-prices">${prices}</span>` +
                            `<span class="mk-links">${r0.source_url ? `<a href="${esc(r0.source_url)}" target="_blank" rel="noopener noreferrer">${T("Source", "Pinagmulan")}: ${esc(shortSource(r0))}</a>` : ""}</span></div></li>`;
                    }).join("")}</ul></div>`;
                const homeHasOther = otherNear.some((m) => m.km < 1 || (m.city || "").toLowerCase() === String(place.gps ? place.near : place.name).toLowerCase());
                // Suggestion: the cheapest market among those at most 5 km farther than the nearest one,
                // so we never send someone much farther (straight-line distance hides mountains and sea).
                const reach = names.map((n) => {
                    const prices = usable.filter((r) => r.market === n && r.kind === MK.kind && (MK.origin === "all" || r.origin === MK.origin));
                    if (!prices.length) return null;
                    const best = prices.reduce((a, b) => (b.average < a.average ? b : a));
                    return { name: n, city: best.city, km: kmTo(n), best };
                }).filter((m) => m && m.km != null).sort((a, b) => a.km - b.km);
                // Prefer markets on the same island (no ferry ride); use the others only when there is none.
                const sameIsland = reach.filter((m) => !needsFerry(m));
                const pool = sameIsland.length ? sameIsland : reach;
                const nearest = pool[0] || null;
                const pick = nearest ? pool.filter((m) => m.km <= nearest.km + EXTRA_KM)
                    .reduce((a, b) => (b.best.average < a.best.average - 0.004 ? b : a)) : null;
                const fromText = place.gps ? `${place.near}, Cebu` : `${place.name}, Cebu`;
                const fromLabel = place.gps ? T("your location", "iyong lokasyon") : place.name;
                const route = (m) => "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(fromText) +
                    "&destination=" + encodeURIComponent(`${m.name}, ${m.city || "Cebu"}, Cebu`);
                const suggestHtml = !pick ? "" :
                    `<div class="mk-suggest"><span class="mk-local-tag">${T("Suggested for You", "Mungkahi para sa Iyo")}</span>` +
                    `<div class="mk-suggest-main"><div><b>${esc(pick.name)}</b>` +
                    `<span class="mk-meta">${esc(pick.city || "Cebu")} · ${esc(pick.km < 1 ? T(`in ${fromLabel}`, `sa ${fromLabel}`) : T(`~${Math.round(pick.km)} km from ${fromLabel}`, `~${Math.round(pick.km)} km mula sa ${fromLabel}`))}` +
                    `${needsFerry(pick) ? " · " + esc(T("ferry ride needed", "kailangang sumakay ng barko")) : ""}</span>` +
                    `<span class="mk-why">${esc(pick === nearest
                        ? (pool.filter((m) => m.km <= nearest.km + EXTRA_KM).length > 1
                            ? T("Nearest and cheapest for you.", "Pinakamalapit at pinakamura para sa iyo.")
                            : T("Nearest market with a price.", "Pinakamalapit na palengke na may presyo."))
                        : T(`Cheapest within ~${Math.round(nearest.km + EXTRA_KM)} km. Saves ${money(nearest.best.average - pick.best.average)} per kilo vs the nearest (${nearest.name}, ~${Math.max(1, Math.round(nearest.km))} km).`,
                            `Pinakamura sa loob ng ~${Math.round(nearest.km + EXTRA_KM)} km. Makatipid ng ${money(nearest.best.average - pick.best.average)} bawat kilo kumpara sa pinakamalapit (${nearest.name}, ~${Math.max(1, Math.round(nearest.km))} km).`))}</span>` +
                    `<span class="mk-links"><a href="${esc(route(pick))}" target="_blank" rel="noopener noreferrer">${T("Route from", "Ruta mula sa")} ${esc(place.gps ? place.near : place.name)}</a>` +
                    (pick.best.source_url ? ` · <a href="${esc(pick.best.source_url)}" target="_blank" rel="noopener noreferrer">${T("Source", "Pinagmulan")}</a>`
                        : pick.best.source_name ? ` · <span>${T("Source", "Pinagmulan")}: ${esc(shortSource(pick.best))}</span>` : "") + `</span></div>` +
                    `<div class="mk-price"><b>${money(pick.best.average)}<small>/kg</small></b><span>${esc(KINDS.find((k) => k[0] === MK.kind)[1])}${pick.best.origin ? " · " + esc(originText(pick.best.origin)) : ""}</span>` +
                    `<span>${esc(T(`as of ${niceDate(pick.best.date)}`, `noong ${niceDate(pick.best.date)}`))}</span></div></div></div>`;
                const home = place.gps ? (place.near !== "Cebu" ? place.near : "") : place.name;
                const label = place.gps ? T(`your location (near ${place.near})`, `iyong lokasyon (malapit sa ${place.near})`) : place.name;
                near = `<div class="mk-near">` +
                    `<h3>${esc(T(`Nearest markets to ${label}`, `Pinakamalapit na palengke sa ${label}`))}</h3>` +
                    (far ? `<p class="note mk-far">${esc(T(`No market near ${place.gps ? place.near : place.name} has a recent price yet. These are the closest ones with recent prices.`, `Wala pang palengke malapit sa ${place.gps ? place.near : place.name} na may bagong presyo. Ito ang pinakamalapit na may bagong presyo.`))}</p>` : "") +
                    suggestHtml +
                    (place.island && !/bridge/i.test(place.island) && nearby.length && nearby.every(needsFerry) ? `<p class="note mk-far">${esc(T(`${place.island}: getting to these markets includes a ferry ride.`, `${place.island}: kasama ang pagsakay sa barko papunta sa mga palengkeng ito.`))}</p>` : "") +
                    // The town's own public market: no DA-7 price yet, but it is where people there usually buy rice.
                    (far && home && !homeHasOther ? `<div class="mk-local"><div><span class="mk-local-tag">${T("Your town's market", "Palengke ng iyong bayan")}</span>` +
                        `<b>${esc(home.replace(/ City$/, ""))} Public Market</b>` +
                        `<span class="mk-meta">${esc(T("No published price yet. Prices here may differ from the markets below.", "Wala pang nailathalang presyo. Maaaring iba ang presyo dito kaysa sa mga palengke sa ibaba."))}</span>` +
                        `<span class="mk-links"><a href="${esc("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${home.replace(/ City$/, "")} Public Market, ${home}, Cebu`))}" target="_blank" rel="noopener noreferrer">${T("Directions", "Direksyon")}</a></span></div></div>` : "") +
                    (nearby.length ? "" : `<p class="meta">${esc(T(`No market has a ${kindLabelNear} price this week. Try another kind of rice below.`, `Walang palengke na may presyo ng ${kindLabelNear} ngayong linggo. Subukan ang ibang uri ng bigas sa ibaba.`))}</p>`) +
                    `<ol class="mk-near-list">${nearby.map((m) => {
                        const map = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${m.name}, ${m.city || "Cebu"}`);
                        const isPick = pick && m.name === pick.name;
                        return `<li><div><b>${esc(m.name)}</b>${isPick ? `<span class="mk-badge">${T("Suggested", "Mungkahi")}</span>` : ""}` +
                            `<span class="mk-meta">${esc(m.city || "Cebu")} · ${esc(kmText(m.km))}${needsFerry(m) ? " · " + esc(T("ferry ride needed", "kailangang sumakay ng barko")) : ""}</span>` +
                            `<span class="mk-links"><a href="${esc(map)}" target="_blank" rel="noopener noreferrer">${T("Directions", "Direksyon")}</a></span></div>` +
                            `<div class="mk-price">${m.best ? `<b>${money(m.best.average)}<small>/kg</small></b><span>${esc(kindLabelNear)}${m.best.origin ? " · " + esc(originText(m.best.origin)) : ""}</span>`
                                : `<span>${esc(T(`No ${kindLabelNear} price this week`, `Walang presyo ng ${kindLabelNear} ngayong linggo`))}</span>`}</div></li>`;
                    }).join("")}</ol>` +
                    otherHtml +
                    `<p class="meta">${T("Distances are straight-line from the town center, not road distance. \"Route from\" opens the road route in Google Maps. Tap a kind of rice below to compare other prices.", "Tuwid na layo mula sa sentro ng bayan ang distansya, hindi layo sa daan. Binubuksan ng \"Ruta mula sa\" ang ruta sa Google Maps. Pindutin ang uri ng bigas sa ibaba para ihambing ang ibang presyo.")}</p>` +
                    `</div>`;
            }
            whereHtml = `<section class="card mk-where" aria-labelledby="mkWhereTitle">` +
                `<h2 id="mkWhereTitle">${T("Where Are You?", "Nasaan Ka?")}</h2>` +
                `<p class="meta">${T("Type your city or town in Cebu to see the markets nearest to you.", "I-type ang iyong lungsod o bayan sa Cebu para makita ang pinakamalapit na palengke.")}</p>` +
                `<form class="mk-where-form" id="mkWhereForm" autocomplete="off">` +
                `<label class="mk-where-label" for="mkPlace">${T("City or town", "Lungsod o bayan")}</label>` +
                `<input id="mkPlace" list="mkTowns" type="text" placeholder="${esc(T("e.g. Bantayan, Toledo City, Argao", "hal. Bantayan, Toledo City, Argao"))}" value="${esc(place && !place.gps ? place.name : "")}">` +
                `<datalist id="mkTowns">${towns.map((t) => `<option value="${esc(t.name)}"></option>`).join("")}</datalist>` +
                `<button type="submit" class="btn pri">${T("Show Nearby Markets", "Ipakita ang Malapit")}</button>` +
                `<button type="button" class="btn" id="mkGps">${T("Use My Location", "Gamitin ang Aking Lokasyon")}</button>` +
                (place ? `<button type="button" class="btn" id="mkClear">${T("Clear", "Burahin")}</button>` : "") +
                `</form>` +
                `<p class="mk-where-msg" id="mkWhereMsg" role="status">${esc(MK.msg || "")}</p>` +
                near + `</section>`;
            MK.msg = "";
        }

        // Full list for the chosen kind, cheapest first, with a price bar.
        const byPrice = marketsFor(MK.kind);
        const kindLabel = KINDS.find((k) => k[0] === MK.kind)[1];
        const min = byPrice.length ? byPrice[0].average : 0, max = byPrice.length ? byPrice[byPrice.length - 1].average : 0;
        const sortNear = place && MK.sort === "distance";
        const list = sortNear ? byPrice.slice().sort((a, b) => (kmTo(a.market) ?? 1e9) - (kmTo(b.market) ?? 1e9)) : byPrice;
        const rows = list.map((r, i) => {
            const more = r.average - min;
            const isBest = more < 0.005;
            const width = max > min ? 35 + ((r.average - min) / (max - min)) * 65 : 100;
            const range = r.low != null && r.high != null && r.low !== r.high ? `${money(r.low)} – ${money(r.high)}` : "";
            const map = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${r.market}, ${r.city || "Cebu"}`);
            return `<li class="mk-row${isBest ? " best" : ""}${r.age > freshDays ? " is-old" : ""}">` +
                `<span class="mk-rank" aria-hidden="true">${i + 1}</span>` +
                `<div class="mk-main"><b>${esc(r.market)}</b>${isBest && list.length > 1 ? `<span class="mk-badge">${T("Lowest Price", "Pinakamura")}</span>` : ""}` +
                `<span class="mk-meta">${esc(r.city || "Cebu")}${r.origin ? " · " + esc(originText(r.origin)) : ""}${place && kmTo(r.market) != null ? " · " + esc(kmText(kmTo(r.market))) : ""}` +
                `${r.age > freshDays ? ` · <em>${esc(T("checked", "sinuri"))} ${esc(agoText(r.age))}</em>` : ""}</span>` +
                `<span class="mk-bar" aria-hidden="true"><i style="width:${width.toFixed(0)}%"></i></span>` +
                `<span class="mk-links"><a href="${esc(map)}" target="_blank" rel="noopener noreferrer">${T("Directions", "Direksyon")}</a>` +
                (r.source_url ? ` · <a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">${T("Source", "Pinagmulan")}: ${esc(shortSource(r))}</a>`
                    : r.source_name ? ` · <span>${T("Source", "Pinagmulan")}: ${esc(shortSource(r))}</span>` : "") + `</span></div>` +
                `<div class="mk-price"><b>${money(r.average)}<small>/kg</small></b>` +
                (isBest ? `<span class="mk-diff best">${list.length > 1 ? T("Lowest price", "Pinakamababang presyo") : T("Only market with a price", "Tanging palengke na may presyo")}</span>`
                        : `<span class="mk-diff">${T(`+${money(more)} more per kilo`, `+${money(more)} mas mahal bawat kilo`)}</span>`) +
                (range ? `<span>${T("Stalls", "Mga puwesto")}: ${range}</span>` : "") + `</div></li>`;
        }).join("");

        // Older town prices for this kind (more than ${maxDays} days old): listed after the recent ones,
        // without ranks, bars or "lowest price", so they never count as this week's price.
        const olderRows = others.filter((r) => r.kind === MK.kind && (MK.origin === "all" || r.origin === MK.origin))
            .sort((a, b) => a.average - b.average);
        const olderHtml = !olderRows.length ? "" :
            `<details class="mk-older"><summary>${T(`Older prices from other towns (${olderRows.length})`, `Mas lumang presyo mula sa ibang bayan (${olderRows.length})`)}</summary>` +
            `<p class="meta">${T(`More than ${maxDays} days old, from town sources. Shown for reference only; prices may have changed.`, `Higit ${maxDays} araw na, mula sa mga pinagmulan sa bayan. Para sa sanggunian lamang; maaaring nagbago na ang presyo.`)}</p>` +
            `<ul class="mk-other-list">${olderRows.map((r) => `<li><div><b>${esc(r.market)}</b><span class="mk-badge old">${esc(T(`Older price · ${niceDate(r.date)}`, `Lumang presyo · ${niceDate(r.date)}`))}</span>` +
                `<span class="mk-meta">${esc(r.city || "Cebu")}${place && kmTo(r.market) != null ? " · " + esc(kmText(kmTo(r.market))) : ""}</span>` +
                `<span class="mk-links">${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">${T("Source", "Pinagmulan")}: ${esc(shortSource(r))}</a>` : ""}</span></div>` +
                `<div class="mk-price"><b>${money(r.average)}<small>/kg</small></b></div></li>`).join("")}</ul></details>`;
        const listHtml = !allRows.length ? ""
            : `<section class="card mk-card"><div class="row"><div><h2>${T(`${kindLabel} Rice: All Markets`, `${kindLabel} na Bigas: Lahat ng Palengke`)}</h2>` +
              `<p class="meta">${sortNear ? T("Nearest first. Average price per kilo in each market. Prices differ by stall, so the range shows the lowest and highest seen.", "Pinakamalapit ang una. Average na presyo bawat kilo sa bawat palengke. Iba-iba ang presyo bawat puwesto, kaya ipinapakita ang pinakamababa at pinakamataas.") : T("Cheapest first. Average price per kilo in each market. Prices differ by stall, so the range shows the lowest and highest seen.", "Pinakamura ang una. Average na presyo bawat kilo sa bawat palengke. Iba-iba ang presyo bawat puwesto, kaya ipinapakita ang pinakamababa at pinakamataas.")}</p></div></div>` +
              originChips +
              (place ? `<div class="kc-filters mk-filters"><div class="kc-group"><span class="kc-label">${T("Sort", "Ayusin")}</span>` +
                  [["price", T("Cheapest First", "Pinakamura Muna")], ["distance", T("Nearest First", "Pinakamalapit Muna")]].map(([id, label]) =>
                      `<button type="button" class="chip-toggle" data-mk="sort" data-id="${id}" aria-pressed="${id === MK.sort}">${esc(label)}</button>`).join("") +
                  `</div></div>` : "") +
              (list.length ? `<ol class="mk-list" aria-label="${esc(sortNear ? T(`Markets from nearest to farthest, ${kindLabel} rice`, `Mga palengke mula pinakamalapit hanggang pinakamalayo, ${kindLabel} na bigas`) : T(`Markets from cheapest to most expensive, ${kindLabel} rice`, `Mga palengke mula pinakamura hanggang pinakamahal, ${kindLabel} na bigas`))}">${rows}</ol>`
                  : `<p class="meta">${T(`No recent ${kindLabel} prices for this choice. Try another kind of rice or "Local and Imported".`, `Walang bagong presyo ng ${kindLabel} para sa piniling ito. Subukan ang ibang uri o "Lokal at Angkat".`)}</p>`) +
              olderHtml + `</section>`;

        return banner + whereHtml + bestHtml + listHtml +
            `<p class="meta mk-note">${T("Sources", "Pinagmulan")}: <a href="${esc((mk && mk.source && mk.source.url) || "https://rfo7.da.gov.ph/")}" target="_blank" rel="noopener noreferrer">${esc((mk && mk.source && mk.source.name) || "DA-7 Price Watch")}</a> ${T("for Metro Cebu markets, and town sources shown on each market.", "para sa mga palengke sa Metro Cebu, at mga pinagmulan sa bawat bayan na nakasulat sa bawat palengke.")} ` +
            T(`Public markets and rice stores. Prices change every day and differ by stall and brand, so use these as a guide. DA-7 prices older than ${maxDays} days are not shown; older town prices are marked with their date. These are not forecasts.`,
              `Pampublikong palengke at tindahan ng bigas. Nagbabago araw-araw ang presyo at iba-iba bawat puwesto at brand, kaya gamitin itong gabay. Hindi ipinapakita ang presyo ng DA-7 na mahigit ${maxDays} araw na; may petsa ang mas lumang presyo mula sa bayan. Hindi ito mga pagtataya.`) + `</p>`;
    }

    function viewMarkets() {
        const fil = LANG.get() === "fil";
        return {
            html: head(fil ? "Saan Mas Mura sa Cebu" : "Where to Buy Cheaper in Cebu", "") +
                `<div id="mkBox"><div class="skel"></div></div>`,
            after() {
                const box = $("#mkBox");
                loadMarkets().then((mk) => {
                    if (!box.isConnected) return;
                    const towns = (mk && mk.towns) || [];
                    // Remember the typed town on this browser only (never the phone location).
                    if (!MK.place) {
                        let saved = null;
                        try { saved = localStorage.getItem(PLACE_KEY); } catch (e) { saved = null; }
                        const t = saved && findTown(towns, saved);
                        if (t) { MK.place = Object.assign({}, t); MK.sort = "distance"; }
                    }
                    const setPlace = (p, remember) => {
                        MK.place = p;
                        MK.sort = p ? "distance" : "price";
                        try {
                            if (p && remember) localStorage.setItem(PLACE_KEY, p.name);
                            else if (!p) localStorage.removeItem(PLACE_KEY);
                        } catch (e) { /* storage blocked */ }
                        draw();
                        const near = box.querySelector(".mk-near") || box.querySelector("#mkWhereMsg");
                        if (near && near.scrollIntoView) near.scrollIntoView({ block: "nearest", behavior: "smooth" });
                    };
                    const say = (msg) => { MK.msg = msg; draw(); };
                    const draw = () => {
                        box.innerHTML = marketsHtml(mk);
                        box.querySelectorAll("[data-mk]").forEach((b) => b.addEventListener("click", () => {
                            MK[b.dataset.mk] = b.dataset.id;
                            draw();
                            // Choosing Regular, Well-Milled or Special here also updates the top bar.
                            if (b.dataset.mk === "kind" && ["regular", "well-milled", "special"].includes(b.dataset.id) &&
                                S.data && S.data.commodity && S.data.commodity.key !== b.dataset.id) switchCommodity(b.dataset.id);
                            const again = box.querySelector(`[data-mk="${b.dataset.mk}"][data-id="${b.dataset.id}"]`);
                            if (again) again.focus();
                        }));
                        const form = box.querySelector("#mkWhereForm");
                        if (!form) return;
                        form.addEventListener("submit", (e) => {
                            e.preventDefault();
                            const text = box.querySelector("#mkPlace").value;
                            const t = findTown(towns, text);
                            if (t) setPlace(Object.assign({}, t), true);
                            else say(fil ? "Pumili ng lungsod o bayan sa Cebu mula sa listahan." : "Please choose a city or town in Cebu from the list.");
                        });
                        const gps = box.querySelector("#mkGps");
                        if (gps) gps.addEventListener("click", () => {
                            if (!navigator.geolocation) { say(fil ? "Hindi kaya ng browser na ito ang lokasyon. I-type na lang ang iyong bayan." : "This browser cannot share your location. Please type your town instead."); return; }
                            MK.msg = fil ? "Hinahanap ang iyong lokasyon…" : "Finding your location…";
                            const m = box.querySelector("#mkWhereMsg"); if (m) m.textContent = MK.msg;
                            navigator.geolocation.getCurrentPosition((pos) => {
                                const lat = pos.coords.latitude, lon = pos.coords.longitude;
                                if (lat < CEBU_BOX.latMin || lat > CEBU_BOX.latMax || lon < CEBU_BOX.lonMin || lon > CEBU_BOX.lonMax) {
                                    say(fil ? "Mukhang nasa labas ka ng Cebu. I-type na lang ang bayan na gusto mong tingnan." : "You seem to be outside Cebu. Please type the town you want to check instead.");
                                    return;
                                }
                                const t = nearestTown(towns, lat, lon);
                                MK.msg = "";
                                setPlace({ name: fil ? "Iyong lokasyon" : "Your location", lat, lon, gps: true, near: t ? t.name : "Cebu", island: t && kmBetween({ lat, lon }, t) < 15 ? t.island : "" }, false);
                            }, () => say(fil ? "Hindi makuha ang lokasyon. I-type na lang ang iyong bayan." : "Could not get your location. Please type your town instead."),
                            { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
                        });
                        const clear = box.querySelector("#mkClear");
                        if (clear) clear.addEventListener("click", () => setPlace(null, false));
                    };
                    draw();
                });
            },
        };
    }

    const VIEWS = {
        dashboard: viewDashboard,
        history: viewHistory,
        trends: viewTrends,
        markets: viewMarkets,
        forecast: viewForecast,
        model: viewModel,
        about: viewAbout,
        help: viewHelp,
        privacy: viewPrivacy,
        feedback: viewFeedback
    };

    function reportTitle(view) {
        const titles = {
            dashboard: "Rice Price Analysis Report",
            history: "Past Rice Prices Report",
            trends: "Rice Price Changes Report",
            markets: "Where to Buy Cheaper in Cebu",
            forecast: "Rice Price Forecast: Next 3 Months",
            model: "Forecast Accuracy Report",
            about: "About RICECAST-PH",
            help: "RICECAST-PH Help and Glossary",
            privacy: "Privacy, Terms and Accessibility",
            feedback: "Send Feedback"
        };

        return titles[view] || "Rice Price Analysis Report";
    }

    function getReportPeriod() {
        const months = allMonths().slice().sort();

        if (!months.length) return "No available records";

        const first = monthText(months[0]);
        const last = monthText(months[months.length - 1]);

        if (S.range.from || S.range.to) return rangeText();

        return `${first} – ${last}`;
    }

    function printReport() {
        const originalTitle = document.title;

        document.title = "RICECAST-PH | Rice Price Report";
        window.print();

        window.addEventListener("afterprint", function restoreTitle() {
            document.title = originalTitle;
            window.removeEventListener("afterprint", restoreTitle);
        });
    }

    function buildPrintHeader(view) {
        const generated = new Date().toLocaleString("en-PH", {
            dateStyle: "long",
            timeStyle: "short"
        });

        const locations = S.places.map((id) => locOf(id).label).join(", ");
        const period = getReportPeriod();

        return `
        <section class="print-report-header">
            <div class="print-brand">
                <img src="images/logo.png" alt="RICECAST-PH Logo">
                <div>
                    <h1>RICECAST-PH</h1>
                    <p>Philippine Rice Retail Price Trend Analysis and Forecasting</p>
                </div>
            </div>

            <div class="print-report-title">
                <h2>${esc(reportTitle(view))}</h2>
                <p>
                    An analytical report on the monthly retail prices
                    of ${esc(cText())} in the Philippines.
                </p>
            </div>

            <div class="print-report-details">
                <div>
                    <span>COMMODITY</span>
                    <b>${esc(cLabel())}</b>
                </div>
                <div>
                    <span>UNIT</span>
                    <b>Philippine Peso (PHP) per kg</b>
                </div>
                <div>
                    <span>LOCATIONS</span>
                    <b>${esc(locations)}</b>
                </div>
                <div>
                    <span>DATA COVERAGE</span>
                    <b>${esc(period)}</b>
                </div>
                <div>
                    <span>DATA SOURCE</span>
                    <b>Philippine Statistics Authority (PSA) OpenSTAT</b>
                </div>
                <div>
                    <span>GENERATED</span>
                    <b>${esc(generated)}</b>
                </div>
            </div>
        </section>
    `;
    }

    /* ---------- guided tour: dims the page, highlights one part at a time ---------- */
    const TOUR = [
        { sel: "#locationSelect", up: ".filter", title: "Choose a place", text: "Start with the Philippines (national average) or pick another place. Every card, chart and table follows this choice." },
        { sel: "#commoditySelect", up: ".filter", title: "Choose the kind of rice", text: "Switch between Regular-Milled, Well-Milled and Special Rice." },
        { sel: "#dateBtn", title: "Set the dates", text: "Pick a start and end month. Charts and records show only this period." },
        { sel: "#compareBtn", title: "Compare Places", text: "Add up to 2 more places to see their lines on the chart and the price gaps between them." },
        { sel: "#view .grid.kpis", title: "Read the cards", text: "Green cards are actual PSA prices. Purple cards are estimates. Press the small \"i\" for a short explanation." },
        { sel: "#c-dash", up: ".card", title: "Read the chart", text: "The solid line is the actual price. The purple dashed part is the estimate. Point at the chart to see any month." },
        { sel: "#supportBtn", alt: "#navBtn", side: "right", title: "Need help later?", text: "Open Help and Support to replay this tour, read the glossary or send feedback." },
    ];

    function tourTarget(step) {
        const visible = (el) => {
            if (!el || typeof el.getBoundingClientRect !== "function") return null;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 ? el : null;
        };
        const pick = (sel) => {
            const el = document.querySelector(sel);
            return visible(el && step.up && el.closest ? el.closest(step.up) : el);
        };
        return pick(step.sel) || (step.alt ? pick(step.alt) : null);
    }

    function endTour() {
        const box = document.getElementById("tour");
        if (box) box.remove();
        document.removeEventListener("keydown", tourKeys, true);
        window.removeEventListener("resize", tourPlace);
        window.removeEventListener("scroll", tourPlace, true);
    }

    let tourStep = -1;
    let tourEl = null;

    function tourKeys(e) {
        if (!document.getElementById("tour")) return;
        if (e.key === "Escape") { e.preventDefault(); endTour(); }
        else if (e.key === "ArrowRight" && tourStep >= 0) showTourStep(tourStep + 1);
        else if (e.key === "ArrowLeft" && tourStep > 0) showTourStep(tourStep - 1);
    }

    /* Places the highlight on the target and the card next to it, with the arrow pointing at it. */
    function tourPlace() {
        const box = document.getElementById("tour");
        if (!box) return;
        const spot = box.querySelector(".tour-spot");
        const pop = box.querySelector(".tour-pop");
        const vw = document.documentElement.clientWidth, vh = window.innerHeight;
        const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 14, pad = 6;

        if (!tourEl) {                                    // welcome card: centred, nothing highlighted
            spot.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
            pop.dataset.side = "none";
            pop.style.left = Math.max(12, (vw - pw) / 2) + "px";
            pop.style.top = Math.max(12, (vh - ph) / 2) + "px";
            return;
        }

        const r = tourEl.getBoundingClientRect();
        spot.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;

        const fits = {
            bottom: r.bottom + pad + gap + ph < vh,
            top: r.top - pad - gap - ph > 0,
            right: r.right + pad + gap + pw < vw,
        };
        const step = TOUR[tourStep] || {};
        // Keep the card off the sidebar (unless the highlighted part is in the sidebar).
        const sideEl = document.getElementById("side");
        const sr = sideEl ? sideEl.getBoundingClientRect() : null;
        const inSide = sideEl && sideEl.contains(tourEl);
        const minLeft = sr && sr.width > 0 && sr.right < vw / 2 && !inSide ? sr.right + 12 : 12;
        const side = step.side === "right" && fits.right ? "right" : fits.bottom ? "bottom" : fits.top ? "top" : fits.right ? "right" : "inside";
        const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
        let left, top;

        if (side === "right") {
            left = r.right + pad + gap;
            top = clamp(r.top + r.height / 2 - ph / 2, 12, vh - ph - 12);
            pop.style.setProperty("--ay", clamp(r.top + r.height / 2 - top, 18, ph - 18) + "px");
        } else {
            left = clamp(r.left + r.width / 2 - pw / 2, minLeft, vw - pw - 12);
            top = side === "bottom" ? r.bottom + pad + gap : side === "top" ? r.top - pad - gap - ph : vh - ph - 16;
            pop.style.setProperty("--ax", clamp(r.left + r.width / 2 - left, 18, pw - 18) + "px");
        }
        pop.dataset.side = side;
        pop.style.left = left + "px";
        pop.style.top = top + "px";
    }

    function showTourStep(i) {
        const box = document.getElementById("tour");
        if (!box) return;
        if (i >= TOUR.length) { endTour(); return; }

        // Skip parts that are not on screen (for example the sidebar on phones).
        let el = i >= 0 ? tourTarget(TOUR[i]) : null;
        while (i >= 0 && i < TOUR.length && !el) {
            i++;
            el = i < TOUR.length ? tourTarget(TOUR[i]) : null;
        }
        if (i >= TOUR.length) { endTour(); return; }

        tourStep = i;
        tourEl = el;
        const step = i >= 0 ? TOUR[i] : null;
        const last = i === TOUR.length - 1;

        box.querySelector(".tour-count").textContent = step ? `Step ${i + 1} of ${TOUR.length}` : "Welcome";
        box.querySelector("#tourTitle").textContent = step ? step.title : "Welcome to RICECAST-PH";
        box.querySelector(".tour-text").textContent = step
            ? step.text
            : "See official rice prices and short estimates in one place. Take a one-minute tour of the dashboard?";
        box.querySelector(".tour-dots").innerHTML = step
            ? TOUR.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")
            : "";

        const back = box.querySelector("#tourBack");
        const next = box.querySelector("#tourNext");
        const skip = box.querySelector("#tourSkip");
        back.hidden = !step || i === 0;
        skip.textContent = step ? "Skip Tour" : "Not Now";
        next.textContent = !step ? "Start Tour" : last ? "Got It" : "Next";

        if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "center", inline: "nearest" });
        requestAnimationFrame(tourPlace);
        next.focus();
    }

    /* welcome = true shows the "Welcome" card first (first visit). From Help it starts at step 1. */
    function startTour(welcome) {
        try {
            if (document.getElementById("tour") || typeof document.body.getBoundingClientRect !== "function") return;
            if ((location.hash || "#dashboard") !== "#dashboard") return;

            const box = document.createElement("div");
            box.id = "tour";
            box.className = "tour";
            box.innerHTML =
                `<div class="tour-spot"></div>` +
                `<div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourText">` +
                `<p class="tour-count"></p><h2 id="tourTitle"></h2><p class="tour-text" id="tourText"></p>` +
                `<div class="tour-foot"><div class="tour-dots" aria-hidden="true"></div>` +
                `<div class="tour-actions"><button class="btn tour-skip" id="tourSkip" type="button">Skip Tour</button>` +
                `<button class="btn" id="tourBack" type="button">Back</button>` +
                `<button class="btn pri" id="tourNext" type="button">Next</button></div></div></div>`;
            document.body.appendChild(box);

            box.querySelector("#tourSkip").onclick = endTour;
            box.querySelector("#tourBack").onclick = () => showTourStep(tourStep - 1);
            box.querySelector("#tourNext").onclick = () => showTourStep(tourStep + 1);
            document.addEventListener("keydown", tourKeys, true);
            window.addEventListener("resize", tourPlace);
            window.addEventListener("scroll", tourPlace, true);

            showTourStep(welcome ? -1 : 0);
        } catch (e) {
            endTour();
        }
    }

    /* Help and Support in the sidebar: a dropdown with About, Help and Privacy.
       It opens by itself when one of those pages is showing. */
    function wireSupportMenu() {
        const btn = $("#supportBtn");
        const list = $("#supportList");
        if (!btn || !list) return;
        btn.addEventListener("click", () => {
            const open = list.hidden;
            list.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
        });
    }

    function syncSupportMenu(view) {
        const btn = $("#supportBtn");
        const list = $("#supportList");
        if (!btn || !list) return;
        const inside = ["help", "about", "privacy", "feedback"].includes(view);
        if (btn.classList) btn.classList.toggle("has-on", inside);
        if (inside) {
            list.hidden = false;
            btn.setAttribute("aria-expanded", "true");
        }
    }

    /* ---------- render ---------- */
    function render() {
        destroyCharts();

        const v = (location.hash || "#dashboard").slice(1);
        const view = VIEWS[v] ? v : "dashboard";

        document.querySelectorAll("#nav a").forEach((a) => {
            const on = a.getAttribute("href") === "#" + view;
            a.classList.toggle("on", on);

            if (on) {
                a.setAttribute("aria-current", "page");
            } else {
                a.removeAttribute("aria-current");
            }
        });

        const out = VIEWS[view]();
        const viewEl = $("#view");

        viewEl.innerHTML =
            buildPrintHeader(view) +
            banners(view) +
            out.html;

        // The PSA footer is not about market prices, so it is hidden on "Where to Buy Cheaper".
        const foot = document.querySelector(".foot");
        if (foot) foot.hidden = view === "markets";

        if (out.after) out.after();
        syncSupportMenu(view);

        document.title = TITLES[view] + " | RICECAST-PH";

        if (S.tourPending && view === "dashboard") {
            S.tourPending = false;
            setTimeout(() => startTour(false), 350);
        }
    }

    /* Small box under the sidebar menu: data source and latest month. */
    function renderSideData() {
        const box = $("#sideData");
        if (!box || !S.data) return;
        const months = allMonths();
        const live = S.data.source === "live";
        box.innerHTML = `<span class="dot${live ? " live" : ""}" aria-hidden="true"></span>` +
            `<span>PSA data to <b>${esc(monthText(months[months.length - 1]))}</b> · ${live ? "Live" : "Saved copy"}</span>`;
    }

    async function init() {
        if (typeof Chart !== "undefined") {
            Chart.defaults.font.family = "Inter, system-ui, sans-serif";
            Chart.defaults.color = "#5b6b60";
        }

        wireShell();
        wireSupportMenu();

        const placesControl = $("#places");
        if (placesControl) {
            placesControl.addEventListener("click", (e) => {
                const button = e.target.closest(".chip");
                if (!button) return;

                const id = button.dataset.id;

                // Keep at least one place selected.
                if (S.places.length > 1) {
                    setPlaces(S.places.filter((placeId) => placeId !== id));
                }
            });
        }

        const addPlaceControl = $("#addPlace");
        if (addPlaceControl) {
            addPlaceControl.addEventListener("change", (e) => {
                const id = e.target.value;

                if (!id || !S.data.locations.some((place) => place.id === id)) return;
                if (!S.places.includes(id)) setPlaces([...S.places, id]);
            });
        }

        // Headline is optional. If absent, primary() uses the first selected place.
        const headlineControl = $("#headline");
        if (headlineControl) {
            headlineControl.addEventListener("change", (e) => {
                const id = e.target.value;

                if (!S.places.includes(id)) return;
                setPlaces([id, ...S.places.filter((placeId) => placeId !== id)]);
            });
        }

        const referenceControl = $("#refSel");
        if (referenceControl) {
            referenceControl.addEventListener("change", (e) => {
                S.reference = e.target.value;

                try {
                    visit.setItem(REF_KEY, S.reference);
                } catch (err) {
                    /* storage blocked */
                }

                renderPlaceControls();
                render();
            });
        }

        const commodityControl = $("#commoditySelect");
        if (commodityControl) {
            commodityControl.addEventListener("change", (e) => switchCommodity(e.target.value));
        }

        const viewEl = $("#view");

        let savedCommodity = null;
        try { savedCommodity = localStorage.getItem(COMMODITY_KEY); } catch (e) { savedCommodity = null; }

        // A link can name the kind of rice and places.
        const params = new URLSearchParams(location.search);
        if (params.get("kind")) savedCommodity = params.get("kind");

        try {
            S.data = await RR.load(savedCommodity || undefined);
        } catch (e) {
            if (viewEl) {
                viewEl.innerHTML = `<div class="note err" data-state="error"><b>Data could not be loaded.</b><br>${esc(e.message)}</div>`;
            }
            return;
        }

        loadPlaces();
        const linkPlaces = (params.get("place") || "").split(",").filter((id) => S.data.locations.some((l) => l.id === id));
        if (linkPlaces.length) S.places = [...new Set(linkPlaces)].slice(0, MAX_PLACES);
        renderCommodityControl();
        renderPlaceControls();
        renderSideData();

        window.addEventListener("hashchange", () => {
            render();
            window.scrollTo(0, 0);
        });

        render();

        // Ask once per visit whether the visitor wants the guide (the home page starts a new visit).
        let asked = false;
        try { asked = visit.getItem(TOUR_KEY) === "1"; } catch (e) { asked = false; }
        if (!asked && (location.hash || "#dashboard") === "#dashboard") {
            try { visit.setItem(TOUR_KEY, "1"); } catch (e) { /* storage blocked */ }
            setTimeout(() => startTour(true), 700);
        }
    }

    // Used by js/topbar.js: the date range shown on the dashboard chart (month keys "YYYY-MM").
    window.RICECAST = {
        setRange(from, to) {
            S.range = { from: from || null, to: to || null };
            render();
        },
        getRange() {
            return S.range;
        },
        // Used by the Location and Compare controls in js/topbar.js.
        // The first place is the current location. Gaps are measured against the Philippines
        // when it is on the chart, otherwise against the current location.
        setPlaces(list) {
            const ids = [...new Set(list || [])].slice(0, MAX_PLACES);
            if (!ids.length) return;
            const refId = C.REFERENCE_LOCATION || "Philippines";
            S.reference = ids.includes(refId) ? refId : ids[0];
            try { visit.setItem(REF_KEY, S.reference); } catch (e) { /* storage blocked */ }
            setPlaces(ids);
        },
        getPlaces() {
            return S.places ? S.places.slice() : [];
        },
        getAllPlaces() {
            return S.data ? S.data.locations.map((l) => ({ id: l.id, label: l.label })) : [];
        },
        // Everything the top-bar search can find. Each item: { type, label, hint, keys, go() }.
        searchItems() {
            const go = (hash, then) => () => {
                if (location.hash !== hash) location.hash = hash;
                else render();
                if (then) setTimeout(then, 450);
            };
            const pick = (id, value) => () => {
                const el = document.getElementById(id);
                if (!el) return;
                el.value = value;
                el.dispatchEvent(new Event("change", { bubbles: true }));
            };
            const hints = {
                dashboard: "Latest prices, estimate and chart",
                history: "Past prices, yearly records, highest, lowest, average",
                trends: "Price changes by year or by month",
                markets: "Cheapest rice in Cebu public markets, DA-7 prices",
                forecast: "Forecast for the next 3 months and likely range",
                model: "How accurate the forecasts were, methods, Random Forest",
                about: "What RICECAST-PH is and where the data comes from",
                help: "Questions, glossary and the guided tour",
                privacy: "Privacy, terms and accessibility",
                feedback: "Report a problem or share an idea",
            };
            const items = [];
            NAV.forEach(([id, name]) => items.push({ type: "Page", label: name, hint: hints[id] || "", go: go("#" + id) }));
            items.push(
                { type: "Action", label: "Take the Tour", hint: "Guided tour of the dashboard", keys: "guide help new", go: () => { S.tourPending = true; go("#dashboard")(); } },
                { type: "Action", label: "View Full Records", hint: "Every month in the date range, printable", keys: "table monthly print", go: go("#history", () => { const b = $("#fullRecords"); if (b) b.click(); }) },
                { type: "Action", label: "Download CSV", hint: "Prices for the date range as a spreadsheet file", keys: "export excel save", go: () => downloadCsv() },
                { type: "Action", label: "Compare Kinds of Rice", hint: "Dashboard chart with its own place and kind buttons", keys: "regular well-milled special types", go: go("#dashboard", () => { const c = $("#kindCompare"); if (c) c.scrollIntoView({ block: "start" }); }) },
            );
            (S.data ? S.data.locations : []).forEach((l) => items.push({ type: "Place", label: l.label, hint: l.note || "Show prices for this place", go: pick("locationSelect", l.id) }));
            (S.data && S.data.commodities ? S.data.commodities : []).forEach((c) => items.push({ type: "Kind of Rice", label: c.label, hint: "Show this kind of rice", go: pick("commoditySelect", c.key) }));
            const openHelp = (q) => () => { S.helpQuery = q; go("#help")(); };
            HELP_FAQS.forEach(([q, a]) => items.push({ type: "Question", label: q, hint: a, go: openHelp(q) }));
            HELP_TERMS.forEach(([t, d]) => items.push({ type: "Glossary", label: t, hint: d, go: openHelp(t) }));
            return items;
        },
    };

    init();
})();
