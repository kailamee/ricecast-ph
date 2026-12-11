/* RICECAST-PH dashboard. Calculations live in logic.js and data loading in data.js. */
(function () {
    "use strict";
    const RR = window.RR;
    const C = window.CONFIG;
    const $ = (s) => document.querySelector(s);
    const esc = RR.esc;

    const PREF_KEY = "ricecast.places";
    const REF_KEY = "ricecast.reference";
    const SIDE_KEY = "ricecast.sidebarCollapsed";
    const NAV = [
        ["dashboard", "Dashboard"],
        ["history", "Historical Prices"],
        ["trends", "Trends"],
        ["forecast", "Forecast"],
        ["model", "Model Performance"],
        ["about", "About"],
    ];
    const TITLES = Object.fromEntries(NAV);
    const mq = window.matchMedia("(max-width: 860px)");

    const S = { data: null, places: [], reference: null, from: null, to: null, sort: "desc", query: "", charts: [] };

    /* ---------- lookups ---------- */
    const locOf = (id) => S.data.locations.find((l) => l.id === id);
    const rowsOf = (id) => S.data.series[id] || [];
    const fcOf = (id) => (S.data.forecasts && S.data.forecasts.locations[id]) || null;
    const primary = () => S.places[0];
    /* The place that gaps are measured against. Chosen with "Compare Against" (default: Philippines). */
    const refLoc = () => {
        let id = S.reference;
        if (!id) {
            try { id = localStorage.getItem(REF_KEY); } catch (e) { id = null; }
        }
        const saved = S.data.locations.find((l) => l.id === id);
        if (saved) return saved;

        // Prefer the national Philippines series as the default comparison baseline.
        return S.data.locations.find((l => l.reference)) ||
            S.data.locations.find((l) => String(l.label).trim().toLowerCase() === "philippines") ||
            S.data.locations.find((l) => String(l.id).trim().toLowerCase() === "philippines") ||
            S.data.locations[0] || null;
    };
    const allMonths = () => RR.unionMonths(Object.values(S.data.series));
    const yearsAll = () => [...new Set(allMonths().map((m) => m.slice(0, 4)))].sort();
    const monthText = (key) => RR.monthLabel(key + "-01");
    const cls = RR.dirClass;

    /* ---------- preferences ---------- */
    function loadPlaces() {
        const ids = S.data.locations.map((l) => l.id);
        let saved = [];
        try { saved = JSON.parse(localStorage.getItem(PREF_KEY)) || []; } catch (e) { saved = []; }
        let list = [...new Set(saved.filter((id) => ids.includes(id)))];
        if (!list.length) {
            list = [...new Set((C.DEFAULT_SELECTION || []).filter((id) => ids.includes(id)))];
        }
        if (!list.length && ids.length) list = [ids[0]];
        S.places = list;
    }

    function setPlaces(list) {
        const available = new Set(S.data.locations.map((place) => place.id));
        const clean = [...new Set(list.filter((id) => available.has(id)))];
        if (!clean.length) return;
        S.places = clean;
        try { localStorage.setItem(PREF_KEY, JSON.stringify(S.places)); } catch (e) { /* storage blocked: keep going */ }
        renderPlaceControls();
        render();
    }

    function renderPlaceControls() {
        const placesEl = $("#places");
        const addEl = $("#addPlace");
        const headlineEl = $("#headline");
        const referenceEl = $("#refSel");

        placesEl.innerHTML = S.places.map((id) => {
            const place = locOf(id);
            if (!place) return "";
            return `<button type="button" class="chip" data-id="${esc(id)}" aria-pressed="true" ` +
                `title="Remove ${esc(place.label)}">` +
                `<i style="background:${esc(place.color)}"></i>${esc(place.label)}` +
                `<span class="x" aria-hidden="true">×</span></button>`;
        }).join("");

        const remaining = S.data.locations.filter((place) => !S.places.includes(place.id));
        addEl.innerHTML = `<option value="">Choose a place…</option>` +
            remaining.map((place) =>
                `<option value="${esc(place.id)}">${esc(place.label)}</option>`
            ).join("");
        addEl.value = "";
        addEl.disabled = remaining.length === 0;

        headlineEl.innerHTML = S.places.map((id) =>
            `<option value="${esc(id)}">${esc(locOf(id).label)}</option>`
        ).join("");
        headlineEl.value = primary();
        headlineEl.disabled = S.places.length < 2;

        const reference = refLoc();
        referenceEl.innerHTML = S.data.locations.map((place) =>
            `<option value="${esc(place.id)}"${reference && reference.id === place.id ? " selected" : ""}>` +
            `${esc(place.label)}</option>`
        ).join("");
        if (reference) {
            S.reference = reference.id;
            referenceEl.value = reference.id;
        }
    }

    /* ---------- sidebar: hide on desktop, drawer on mobile ---------- */
    function setCollapsed(c) {
        $("#shell").classList.toggle("collapsed", c);
        $("#sideToggle").setAttribute("aria-expanded", String(!c));
        $("#navBtn").setAttribute("aria-expanded", String(!c));
        try { localStorage.setItem(SIDE_KEY, c ? "1" : "0"); } catch (e) { /* ignore */ }
    }

    function closeDrawer() {
        $("#side").classList.remove("open");
        $("#scrim").classList.remove("show");
        $("#navBtn").setAttribute("aria-expanded", "false");
    }

    function wireShell() {
        let sidebarSaved = "0";
        try { sidebarSaved = localStorage.getItem(SIDE_KEY) || "0"; } catch (e) { /* storage blocked */ }
        if (!mq.matches && sidebarSaved === "1") setCollapsed(true);
        $("#sideToggle").addEventListener("click", () => setCollapsed(true));
        $("#navBtn").addEventListener("click", () => {
            if (mq.matches) {
                const open = $("#side").classList.toggle("open");
                $("#scrim").classList.toggle("show", open);
                $("#navBtn").setAttribute("aria-expanded", String(open));
            } else {
                setCollapsed(false);
            }
        });
        $("#scrim").addEventListener("click", closeDrawer);
        $("#side").addEventListener("click", (e) => { if (mq.matches && e.target.closest("#nav a, .back")) closeDrawer(); });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
        mq.addEventListener("change", closeDrawer);
    }

    /* ---------- charts ---------- */
    function destroyCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }
    function chart(id, config) {
        const el = document.getElementById(id);
        if (!el || typeof Chart === "undefined") return;
        S.charts.push(new Chart(el, config));
    }

    function lineOptions(yTitle) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8, padding: 16 } },
                tooltip: {
                    filter: (item) => item.parsed.y !== null,
                    callbacks: { label: (c) => `${c.dataset.label}: ${RR.peso(c.parsed.y)}` },
                },
            },
            scales: {
                y: { title: { display: true, text: yTitle }, grid: { color: "#E4ECE5" }, ticks: { callback: (v) => "₱" + v } },
                x: { grid: { display: false }, ticks: { maxTicksLimit: 10, maxRotation: 0 } },
            },
        };
    }

    /* Price lines for the selected places. Optional forecast markers for the next month. */
    function priceChartConfig(ids, o) {
        const inRange = (d) => (!o.from || d.slice(0, 4) >= o.from) && (!o.to || d.slice(0, 4) <= o.to);
        const series = ids.map((id) => ({ id, loc: locOf(id), rows: rowsOf(id).filter((r) => inRange(r.d)) }));
        const months = RR.unionMonths(series.map((s) => s.rows));
        const withFc = o.forecast ? ids.filter((id) => fcOf(id)) : [];
        withFc.forEach((id) => {
            const k = fcOf(id).horizons[0].date.slice(0, 7);
            if (!months.includes(k)) months.push(k);
        });
        months.sort();
        const datasets = series.map((s) => {
            const map = RR.indexByMonth(s.rows);
            return {
                label: s.loc.label,
                data: months.map((m) => (map.has(m) ? map.get(m) : null)),
                borderColor: s.loc.color,
                backgroundColor: s.loc.color,
                borderWidth: 2.5,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.25,
                spanGaps: false,
            };
        });
        withFc.forEach((id) => {
            const f = fcOf(id), h = f.horizons[0], fk = h.date.slice(0, 7), pk = f.previous_month;
            const pm = f.previous_price;
            datasets.push({
                label: locOf(id).label + " estimate",
                data: months.map((m) => (m === fk ? h.forecast : m === pk ? pm : null)),
                borderColor: locOf(id).color,
                backgroundColor: "#fff",
                borderDash: [6, 5],
                borderWidth: 2,
                pointStyle: "rectRot",
                pointRadius: months.map((m) => (m === fk ? 7 : 0)),
                pointBorderWidth: 2,
                pointBorderColor: locOf(id).color,
                spanGaps: true,
            });
        });
        return { type: "line", data: { labels: months.map(monthText), datasets }, options: lineOptions("PHP per kg") };
    }

    function yearBarConfig() {
        const per = S.places.map((id) => ({ id, yt: RR.yearlyTable(rowsOf(id)) }));
        const years = [...new Set(per.flatMap((p) => p.yt.map((y) => y.year)))].sort();
        const partial = new Set(per.flatMap((p) => p.yt.filter((y) => y.months < 12).map((y) => y.year)));
        return {
            type: "bar",
            data: {
                labels: years.map((y) => (partial.has(y) ? y + " (partial)" : y)),
                datasets: per.map(({ id, yt }) => {
                    const map = new Map(yt.map((y) => [y.year, y.average]));
                    return {
                        label: locOf(id).label,
                        data: years.map((y) => (map.has(y) ? Number(map.get(y).toFixed(2)) : null)),
                        backgroundColor: locOf(id).color,
                        borderRadius: 4,
                    };
                }),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8 } },
                    tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${RR.peso(c.parsed.y)}` } },
                },
                scales: {
                    y: { title: { display: true, text: "Average PHP per kg" }, grid: { color: "#E4ECE5" }, ticks: { callback: (v) => "₱" + v } },
                    x: { grid: { display: false } },
                },
            },
        };
    }

    function forecastChartConfig(P) {
        const f = fcOf(P), L = locOf(P), hist = rowsOf(P).slice(-24);
        const hz = f.horizons;
        const keys = [...hist.map((r) => RR.monthKey(r.d)), ...hz.map((x) => x.date.slice(0, 7))];
        const last = hist.length - 1;
        const blank = (n) => Array(n).fill(null);
        const actual = [...hist.map((r) => r.p), ...hz.map(() => null)];
        const lower = [...blank(last), f.previous_price, ...hz.map((x) => x.lower)];
        const upper = [...blank(last), f.previous_price, ...hz.map((x) => x.upper)];
        const est = [...blank(last), f.previous_price, ...hz.map((x) => x.forecast)];
        const band = "rgba(233,167,8,0.18)";
        const opts = lineOptions("PHP per kg");
        opts.plugins.legend.labels.filter = (item) => item.text !== "80% Range Upper";
        return {
            type: "line",
            data: {
                labels: keys.map(monthText),
                datasets: [
                    { label: L.label, data: actual, borderColor: L.color, backgroundColor: L.color, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4, tension: 0.25, spanGaps: false },
                    { label: "80% Range", data: lower, borderWidth: 0, pointRadius: 0, borderColor: band, backgroundColor: band, spanGaps: true },
                    { label: "80% Range Upper", data: upper, borderWidth: 0, pointRadius: 0, fill: "-1", backgroundColor: band, spanGaps: true },
                    { label: "Estimate", data: est, borderColor: L.color, backgroundColor: "#fff", borderDash: [6, 5], borderWidth: 2, pointStyle: "rectRot", pointRadius: keys.map((_, i) => (i > last ? 6 : 0)), pointBorderWidth: 2, pointBorderColor: L.color, spanGaps: true },
                ],
            },
            options: opts,
        };
    }

    /* ---------- building blocks ---------- */
    const head = (t, sub) => `<header class="page-head"><h1>${esc(t)}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</header>`;
    function kpi(o) {
        return `<article class="card kpi" style="--c:${esc(o.color)}">` +
            `<div class="kpi-head"><span class="kicker">${o.title}</span><span class="tag${o.tag === "Estimate" ? " est" : ""}">${esc(o.tag)}</span></div>` +
            `<div class="big${o.small ? " big-sm" : ""}">${o.value}</div>` +
            `<div class="meta">${o.sub}</div></article>`;
    }
    function table(cols, rows) {
        const head = cols.map((c) => `<th scope="col"${c.left ? ' class="left"' : ""}>${c.label}</th>`).join("");
        const body = rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ""}>` +
            r.cells.map((x, i) => `<td${cols[i] && cols[i].left ? ' class="left"' : ""}>${x}</td>`).join("") + "</tr>").join("");
        return `<div class="tbl"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    }
    const gapHtml = (g) => `<span class="${cls(g.php)}">${RR.signedPeso(g.php)} (${RR.signedPct(g.pct)})</span>`;

    function banners() {
        const out = [];
        if (typeof Chart === "undefined") out.push(`<div class="note err"><b>Charts did not load.</b> Check your internet connection and refresh the page.</div>`);
        if (S.data.source === "saved") {
            out.push(`<div class="note"><b>Saved copy in use.</b> The live database could not be reached, so this page shows the saved PSA records (latest month: ${esc(monthText(S.data.savedDate))}).</div>`);
        }
        S.data.locations.forEach((l) => {
            const f = fcOf(l.id), rows = rowsOf(l.id);
            if (f && !RR.forecastIsCurrent(f, rows)) {
                out.push(`<div class="note err"><b>Forecast out of date for ${esc(l.label)}.</b> It is not based on the latest price. Re-run the export script and redeploy.</div>`);
            }
        });
        return out.join("");
    }

    function estimateNote() {
        return `<p class="note"><b>Forecasts are estimates.</b> They come from past PSA prices and are not guaranteed market prices.</p>`;
    }

    /* ---------- views ---------- */
    function viewDashboard() {
        const P = primary(), L = locOf(P), s = rowsOf(P), a = s[s.length - 1], b = s[s.length - 2];
        const f = fcOf(P), h = f && f.horizons[0];
        const mom = a.p - b.p, tr = RR.trendLabel(s.map((x) => x.p));
        const yoy = s.length > 12 ? RR.pctChange(a.p, s[s.length - 13].p) : null;
        const trendCls = tr.label === "Increasing" ? "up" : tr.label === "Decreasing" ? "down" : "";
        const cards = [
            kpi({
                color: L.color, tag: "Actual", title: esc(L.label) + ": Latest Price", value: RR.peso(a.p),
                sub: `${monthText(RR.monthKey(a.d))} · <span class="${cls(mom)}">${RR.signedPeso(mom)} (${RR.signedPct(RR.pctChange(a.p, b.p))}) vs previous month</span>`
            }),
            h ? kpi({
                color: L.color, tag: "Estimate", title: "Forecast for " + monthText(h.date.slice(0, 7)), value: RR.peso(h.forecast),
                sub: `${RR.signedPeso(h.forecast - f.previous_price)} vs latest · 80% range ${RR.peso(h.lower)} to ${RR.peso(h.upper)}`
            })
                : kpi({ color: L.color, tag: "Estimate", title: "Forecast", value: "Not Available", small: true, sub: `No forecast is saved for ${esc(L.label)} yet.` }),
            kpi({
                color: L.color, tag: "Trend", title: "Last Three Months", value: esc(tr.label), small: true,
                sub: `<span class="${trendCls}">${RR.signedPct(tr.change)}</span> over three months`
            }),
            kpi({
                color: L.color, tag: "Actual", title: "Year-to-Year", value: yoy === null ? "Not Available" : RR.signedPct(yoy), small: yoy === null,
                sub: yoy === null ? "Needs 13 months of data." : `vs ${monthText(RR.monthKey(s[s.length - 13].d))}`
            }),
        ].join("");

        const ref = refLoc();
        const refIdx = ref ? RR.indexByMonth(rowsOf(ref.id)) : null;
        const rows = S.places.map((id) => {
            const L2 = locOf(id), r = rowsOf(id), x = r[r.length - 1], y = r[r.length - 2];
            const ff = fcOf(id), hh = ff && ff.horizons[0];
            const t = RR.trendLabel(r.map((q) => q.p));
            const yy = r.length > 12 ? RR.pctChange(x.p, r[r.length - 13].p) : null;
            let gap = "–";
            if (ref && id === ref.id) gap = "Reference";
            else if (ref && refIdx.has(RR.monthKey(x.d))) gap = gapHtml(RR.gapVsReference(x.p, refIdx.get(RR.monthKey(x.d))));
            return {
                cls: id === P ? "primary" : "",
                cells: [
                    `<span class="dot" style="background:${esc(L2.color)}"></span>${esc(L2.label)}`,
                    monthText(RR.monthKey(x.d)),
                    RR.peso(x.p),
                    `<span class="${cls(x.p - y.p)}">${RR.signedPct(RR.pctChange(x.p, y.p))}</span>`,
                    yy === null ? "–" : RR.signedPct(yy),
                    esc(t.label),
                    hh ? RR.peso(hh.forecast) : "–",
                    gap,
                ],
            };
        });
        const gapLabel = ref ? `Gap vs ${esc(ref.label)}` : "Gap vs Reference";

        return {
            html: head("Dashboard", `Official PSA monthly prices for regular-milled rice, 1 kg. Headline place: <b>${esc(L.label)}</b>. Change places with the buttons above.`) +
                `<div class="grid kpis">${cards}</div>` +
                `<p class="meta">Latest values are the newest PSA monthly averages, not live market quotes. Next: <a href="#trends">Trends</a>, <a href="#forecast">Forecast</a>, <a href="#model">Model Performance</a>.</p>` +
                `<section class="card"><div class="row"><h2>Price History and Forecast</h2><button class="btn" id="print" type="button">Print Report</button></div>` +
                `<div class="chart"><canvas id="c-dash" role="img" aria-label="Line chart of monthly rice prices for the selected places, with the next-month estimate"></canvas></div></section>` +
                `<section class="card"><h2>Places at a Glance</h2>` +
                table([{ label: "Place", left: true }, { label: "Latest Month" }, { label: "Latest Price" }, { label: "Month Change" },
                { label: "Year-to-Year" }, { label: "Three-Month Trend" }, { label: "Next-Month Estimate" }, { label: gapLabel }], rows) +
                `<p class="meta">Gap is the place's price minus the ${ref ? esc(ref.label) : "reference"} price in the same month. The headline place is shown first.</p></section>` +
                estimateNote(),
            after() {
                chart("c-dash", priceChartConfig(S.places, { forecast: true }));
                $("#print").onclick = () => window.print();
            },
        };
    }

    function inRangeRows(rows) {
        return rows.filter((r) => r.d.slice(0, 4) >= S.from && r.d.slice(0, 4) <= S.to);
    }

    function viewHistory() {
        const ys = yearsAll();
        if (!S.from || !ys.includes(S.from)) S.from = ys[0];
        if (!S.to || !ys.includes(S.to)) S.to = ys[ys.length - 1];
        if (S.from > S.to) { const t = S.from; S.from = S.to; S.to = t; }
        const opt = (sel) => ys.map((y) => `<option${y === sel ? " selected" : ""}>${y}</option>`).join("");
        const stats = S.places.map((id) => {
            const L2 = locOf(id), st = RR.rangeStats(inRangeRows(rowsOf(id)));
            if (!st) return "";
            return `<article class="card kpi" style="--c:${esc(L2.color)}"><div class="kicker">${esc(L2.label)}, ${S.from} to ${S.to}</div>` +
                `<div class="stat-row"><span>Highest</span><b>${RR.peso(st.highest.p)}</b><small>${monthText(RR.monthKey(st.highest.d))}</small></div>` +
                `<div class="stat-row"><span>Lowest</span><b>${RR.peso(st.lowest.p)}</b><small>${monthText(RR.monthKey(st.lowest.d))}</small></div>` +
                `<div class="stat-row"><span>Average</span><b>${RR.peso(st.average)}</b><small>${st.n} months</small></div></article>`;
        }).join("");
        return {
            html: head("Historical Prices", "Monthly PSA averages for the selected places. Solid lines are actual prices.") +
                `<section class="card"><div class="controls">` +
                `<label>From <select id="yFrom">${opt(S.from)}</select></label>` +
                `<label>To <select id="yTo">${opt(S.to)}</select></label></div>` +
                `<div class="chart"><canvas id="c-hist" role="img" aria-label="Line chart of historical monthly prices"></canvas></div></section>` +
                `<div class="grid">${stats}</div>` +
                `<section class="card"><div class="row"><h2>Monthly Records</h2>` +
                `<div class="controls">` +
                `<label>Search Month <input id="q" type="search" placeholder="January, Jan 2025, 2025-01" value="${esc(S.query)}" aria-describedby="qhint"></label>` +
                `<label>Order <select id="sortSel"><option value="desc">Newest First</option><option value="asc">Oldest First</option></select></label>` +
                `<button class="btn pri" id="csv" type="button">Download CSV</button></div></div>` +
                `<p class="meta" id="qhint">Type a month or year: January, Jan 2025, 2025-01, or 2025.</p>` +
                `<div id="tbl"></div></section>`,
            after() {
                $("#yFrom").onchange = (e) => { S.from = e.target.value; render(); };
                $("#yTo").onchange = (e) => { S.to = e.target.value; render(); };
                $("#sortSel").value = S.sort;
                $("#sortSel").onchange = (e) => { S.sort = e.target.value; paintHistoryTable(); };
                $("#q").oninput = (e) => { S.query = e.target.value; paintHistoryTable(); };
                $("#csv").onclick = downloadCsv;
                chart("c-hist", priceChartConfig(S.places, { from: S.from, to: S.to, forecast: false }));
                paintHistoryTable();
            },
        };
    }

    function monthsInRange() {
        return allMonths().filter((m) => m.slice(0, 4) >= S.from && m.slice(0, 4) <= S.to);
    }

    function paintHistoryTable() {
        const ids = S.places;
        let months = monthsInRange().filter((m) => RR.monthMatches(m, S.query));
        if (S.sort === "desc") months = months.slice().reverse();
        const idx = Object.fromEntries(ids.map((id) => [id, RR.indexByMonth(rowsOf(id))]));
        if (!months.length) { $("#tbl").innerHTML = `<p class="meta">No months match "${esc(S.query)}" in this range. Try a month name or a year.</p>`; return; }
        const rows = months.map((m) => ({ cells: [esc(monthText(m)), ...ids.map((id) => (idx[id].has(m) ? RR.peso(idx[id].get(m)) : "–"))] }));
        $("#tbl").innerHTML = table([{ label: "Month", left: true }, ...ids.map((id) => ({ label: esc(locOf(id).label) }))], rows);
    }

    function downloadCsv() {
        const ids = S.places;
        const idx = Object.fromEntries(ids.map((id) => [id, RR.indexByMonth(rowsOf(id))]));
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const lines = [["Month", ...ids.map((id) => `${locOf(id).label} (PHP per kg)`)].map(q).join(",")];
        monthsInRange().forEach((m) => {
            lines.push([monthText(m), ...ids.map((id) => (idx[id].has(m) ? idx[id].get(m).toFixed(2) : ""))].map(q).join(","));
        });
        const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `ricecast_prices_${S.from}_to_${S.to}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }


    function viewTrends() {
        const cards = S.places.map((id) => {
            const L2 = locOf(id), t = RR.trendLabel(rowsOf(id).map((x) => x.p));
            const c = t.label === "Increasing" ? "up" : t.label === "Decreasing" ? "down" : "";
            return kpi({
                color: L2.color, tag: "Trend", title: esc(L2.label) + ": Last Three Months", value: esc(t.label), small: true,
                sub: `<span class="${c}">${RR.signedPct(t.change)}</span> compared with three months earlier`
            });
        }).join("");
        const tables = S.places.map((id) => {
            const L2 = locOf(id), yt = RR.yearlyTable(rowsOf(id));
            const rows = yt.slice().reverse().map((y) => ({
                cells: [
                    esc(y.year) + (y.months < 12 ? ` <span class="tag">${y.months} months</span>` : ""),
                    RR.peso(y.average), RR.peso(y.lowest), RR.peso(y.highest),
                    y.change === null ? "–" : y.months < 12 ? "Partial year" : `<span class="${cls(y.change)}">${RR.signedPct(y.change)}</span>`,
                ],
            }));
            return `<section class="card"><h2>${esc(L2.label)}: Yearly Prices</h2>` +
                table([{ label: "Year", left: true }, { label: "Average" }, { label: "Lowest" }, { label: "Highest" }, { label: "Change vs Prior Year" }], rows) + `</section>`;
        }).join("");
        return {
            html: head("Trends", "Three-month direction and yearly averages for the selected places.") +
                `<div class="grid kpis">${cards}</div>` +
                `<section class="card"><h2>Average Price by Year</h2><div class="chart"><canvas id="c-years" role="img" aria-label="Bar chart of average yearly prices"></canvas></div></section>` +
                tables +
                `<p class="meta">A trend is Increasing when the price rose more than 1% over the last three months, Decreasing when it fell more than 1%, and Relatively Stable otherwise. A partial year (fewer than 12 months) is not compared with a full year.</p>`,
            after() { chart("c-years", yearBarConfig()); },
        };
    }

    function viewForecast() {
        const P = primary(), L = locOf(P), f = fcOf(P);
        if (!f) return { html: head("Forecast", "") + `<div class="note">No forecast is saved for ${esc(L.label)} yet.</div>` };
        const h = f.horizons[0], ch = h.forecast - f.previous_price;
        const m = S.data.metrics && S.data.metrics.locations[P];
        const kp = kpi({
            color: L.color, tag: "Estimate", title: esc(L.label) + ": " + monthText(h.date.slice(0, 7)), value: RR.peso(h.forecast),
            sub: `${RR.signedPeso(ch)} vs ${RR.peso(f.previous_price)} in ${monthText(f.previous_month)} · 80% range ${RR.peso(h.lower)} to ${RR.peso(h.upper)}`
        });
        const verdict = f.beats_naive
            ? `The selected model had a lower one-month error than the last-price baseline in testing (${f.improvement_vs_naive_pct}% lower RMSE).`
            : `No machine learning model beat the last-price baseline for ${esc(L.label)} in testing, so the baseline is used as the estimate.`;
        const models = m ? table([{ label: "Model", left: true }, { label: "Next-Month Estimate" }, { label: "Difference from Latest" }],
            Object.entries(f.all_models_next_month).map(([name, v]) => ({
                cls: name === f.selected_model ? "sel" : "",
                cells: [esc(name) + (name === f.selected_model ? ' <span class="tag">Selected</span>' : ""),
                RR.peso(v), `<span class="${cls(v - f.previous_price)}">${RR.signedPeso(v - f.previous_price)}</span>`],
            }))) : "";
        return {
            html: head("Forecast", "What the selected model expects for the next month.") +
                `<div class="grid kpis">${kp}</div>` +
                `<section class="card"><div class="row"><h2>Price History and Estimate</h2><button class="btn" id="print" type="button">Print Report</button></div>` +
                `<div class="chart"><canvas id="c-fc" role="img" aria-label="Last 24 months of prices with the estimate and its 80% range"></canvas></div></section>` +
                `<div class="split"><section class="card"><h2>Forecast Details</h2><dl class="details">` +
                `<dt>Place</dt><dd>${esc(L.label)}</dd>` +
                `<dt>Forecast Month</dt><dd>${monthText(h.date.slice(0, 7))}</dd>` +
                `<dt>Latest Actual Price</dt><dd>${RR.peso(f.previous_price)} (${monthText(f.previous_month)})</dd>` +
                `<dt>Estimate</dt><dd>${RR.peso(h.forecast)}</dd>` +
                `<dt>80% Range</dt><dd>${RR.peso(h.lower)} to ${RR.peso(h.upper)}</dd>` +
                `<dt>Model Used</dt><dd>${esc(f.selected_model)}</dd>` +
                `<dt>Data Through</dt><dd>${monthText(S.data.forecasts.data_last_month)}</dd>` +
                `</dl><p>${verdict}</p></section>` +
                (m ? `<section class="card"><h2>All Models for the Next Month</h2>${models}<p class="meta">Highlighted row = model used. Full testing results are on the Model Performance page.</p></section>` : "") +
                `</div>` + estimateNote(),
            after() {
                chart("c-fc", forecastChartConfig(P));
                $("#print").onclick = () => window.print();
            },
        };
    }

    function viewModel() {
        const mm = S.data.metrics;
        if (!mm) return { html: head("Model Performance", "") + `<div class="note">The model results file is missing. Run scripts/export_web_data.py.</div>` };
        const blocks = S.data.locations.filter((l) => mm.locations[l.id]).map((l) => {
            const info = mm.locations[l.id];
            const rows = info.models.map((r) => ({
                cls: r.model === info.selected_model ? "sel" : "",
                cells: [
                    esc(r.model) + (r.model === info.selected_model ? ' <span class="tag">Selected</span>' : ""),
                    esc(r.kind), r.mae.toFixed(3), r.rmse.toFixed(3), r.mape_pct.toFixed(2), r.rmse_vs_naive.toFixed(3),
                ],
            }));
            const verdict = info.beats_naive
                ? `${esc(info.selected_model)} had the lowest one-month error for ${esc(l.label)} and was ${info.improvement_vs_naive_pct}% more accurate than the last-price baseline.`
                : `No model beat the last-price baseline for ${esc(l.label)}, so the last-price baseline is the forecast.`;
            return `<section class="card"><h2>${esc(l.label)}</h2><p>${verdict}</p>` +
                table([{ label: "Model", left: true }, { label: "Type", left: true }, { label: "MAE (PHP/kg)" }, { label: "RMSE (PHP/kg)" },
                { label: "MAPE (%)" }, { label: "RMSE vs Last-Price Baseline" }], rows) + `</section>`;
        }).join("");
        const tests = Object.values(mm.locations)[0].models[0].tests;
        const modelCount = Object.values(mm.locations)[0].models.length;
        const genDate = new Date(mm.generated_at_utc).toLocaleDateString("en-PH", { dateStyle: "medium" });
        return {
            html: head("Model Performance", `Models compared on past PSA prices. Results generated ${esc(genDate)}.`) + blocks +
                `<section class="card"><h2>How the Models Were Tested</h2><ul>` +
                `<li>Walk-forward testing: each model is trained only on months before the forecast and predicts the next month. The data is never shuffled.</li>` +
                `<li>Testing starts after ${mm.min_train_months} months of training data. Each place has ${tests} one-month test forecasts.</li>` +
                `<li>MAE is the average error in pesos per kg. RMSE punishes large misses more. MAPE is the average error in percent. An RMSE ratio below 1.00 means the model beat simply repeating the last price.</li>` +
                `<li>Machine learning models predict the monthly price change from earlier changes, three- and six-month momentum, and the calendar month.</li>` +
                `<li>${modelCount} models were compared on the same test months. The chosen model did best on this sample, so its advantage may not repeat on new data.</li>` +
                `</ul></section>`,
        };
    }


    function viewAbout() {
        const q = S.data.locations.map((l) => l.label).join(", ");
        return {
            html: head("About RICECAST-PH", "Making official rice price data easy to read and look ahead.") +
                `<div class="grid">` +
                `<section class="card"><h2>What It Does</h2><p>Shows monthly retail prices of regular-milled rice (1 kg) for ${esc(q)}, compares places, and gives a one-month estimate tested against past data.</p></section>` +
                `<section class="card"><h2>Data Source</h2><p>Philippine Statistics Authority (PSA) OpenSTAT, "Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period" (2018-based series). January 2018 to the latest published month.</p></section>` +
                `<section class="card"><h2>Technology</h2><p>HTML, CSS and JavaScript with Chart.js for the website. Supabase (PostgreSQL) for the database. Python, pandas and scikit-learn for the data checks and models.</p></section>` +
                `</div>` +
                `<section class="card"><h2>Known Limitations</h2><ul>` +
                `<li>PSA prices are averages from selected survey outlets, not live store prices.</li>` +
                `<li>Forecasts use past prices only. They cannot anticipate policy changes, weather, import decisions or other shocks.</li>` +
                `<li>Cebu's price rose about 18% from December 2021 to January 2022. The data-quality check flags this month for review.</li>` +
                `<li>Each place has about 107 monthly observations, which limits what the models can learn.</li>` +
                `<li>The model comparison covers one test period, so the selected model's lead may not hold in future months.</li>` +
                `</ul></section>` +
                `<p class="meta">Team: Kyla May Mangubat and Alien Rey Largo, BSIT 3-B, Applications Development and Emerging Technologies.</p>`,
        };
    }

    const VIEWS = { dashboard: viewDashboard, history: viewHistory, trends: viewTrends, forecast: viewForecast, model: viewModel, about: viewAbout };

    /* ---------- render ---------- */
    function render() {
        destroyCharts();
        const v = (location.hash || "#dashboard").slice(1);
        const view = VIEWS[v] ? v : "dashboard";
        document.querySelectorAll("#nav a").forEach((a) => {
            const on = a.getAttribute("href") === "#" + view;
            a.classList.toggle("on", on);
            if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
        });
        const out = VIEWS[view]();
        $("#view").innerHTML = banners() + out.html;
        if (out.after) out.after();
        document.title = TITLES[view] + " | RICECAST-PH";
    }

    async function init() {
        if (typeof Chart !== "undefined") {
            Chart.defaults.font.family = "Inter, system-ui, sans-serif";
            Chart.defaults.color = "#5b6b60";
        }
        wireShell();
        $("#places").addEventListener("click", (e) => {
            const button = e.target.closest(".chip");
            if (!button) return;

            const id = button.dataset.id;
            // Keep at least one place selected.
            if (S.places.length > 1) {
                setPlaces(S.places.filter((placeId) => placeId !== id));
            }
        });

        $("#addPlace").addEventListener("change", (e) => {
            const id = e.target.value;
            if (!id || !S.data.locations.some((place) => place.id === id)) return;
            if (!S.places.includes(id)) setPlaces([...S.places, id]);
        });

        $("#headline").addEventListener("change", (e) => {
            const id = e.target.value;
            if (!S.places.includes(id)) return;
            setPlaces([id, ...S.places.filter((placeId) => placeId !== id)]);
        });

        $("#refSel").addEventListener("change", (e) => {
            S.reference = e.target.value;
            try { localStorage.setItem(REF_KEY, S.reference); } catch (err) { /* storage blocked */ }
            renderPlaceControls();
            render();
        });
        try {
            S.data = await RR.load();
        } catch (e) {
            $("#view").innerHTML = `<div class="note err"><b>Data could not be loaded.</b><br>${esc(e.message)}</div>`;
            return;
        }
        loadPlaces();
        renderPlaceControls();
        window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
        render();
    }

    init();
})();
