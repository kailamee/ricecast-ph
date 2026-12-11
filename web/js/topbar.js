/* Dashboard top bar: wiring only. Uses the controls app.js already renders (#headline, #addPlace,
   #places, #refSel, #view) and window.RICECAST.setRange for the date range.
   No calculation is done here. Load after app.js. */
(function () {
    "use strict";

    const $ = (sel) => document.querySelector(sel);
    const RR = window.RR;
    const GROUP = { dashboard: "Analyze", history: "Analyze", trends: "Analyze", forecast: "Forecast", model: "Forecast", about: "Analyze" };
    const TITLE = { dashboard: "Dashboard", history: "Historical Prices", trends: "Trends", forecast: "Forecast", model: "Model Performance", about: "About" };

    /* 1. Breadcrumb follows the page */
    function setCrumb() {
        const v = (location.hash || "#dashboard").slice(1);
        const key = TITLE[v] ? v : "dashboard";
        const group = $("#crumbGroup"), title = $("#crumbTitle");
        if (group) group.textContent = GROUP[key];
        if (title) title.textContent = TITLE[key];
    }
    window.addEventListener("hashchange", setCrumb);
    setCrumb();

    /* Popovers: one open at a time, closed by outside click or Escape */
    const pops = [];
    function closePops(except) {
        pops.forEach((p) => {
            if (p === except) return;
            p.panel.hidden = true;
            p.btn.setAttribute("aria-expanded", "false");
        });
    }
    function addPop(btn, panel) {
        if (!btn || !panel) return;
        pops.push({ btn, panel });
        btn.addEventListener("click", () => {
            const open = panel.hidden;
            closePops();
            panel.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
        });
    }
    document.addEventListener("click", (e) => {
        const path = e.composedPath();
        pops.forEach((p) => {
            if (!p.panel.hidden && !path.includes(p.panel) && !path.includes(p.btn)) {
                p.panel.hidden = true;
                p.btn.setAttribute("aria-expanded", "false");
            }
        });
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePops(); });

    /* 2. Location: the current location (headline). Choosing one keeps the compare choice. */
    const loc = $("#locationSelect"), head = $("#headline"), addPlace = $("#addPlace"), refSel = $("#refSel");
    const places = $("#places"), cmpSel = $("#compareSelect"), currentLoc = $("#currentLoc");
    let compareTarget = "";

    const currentId = () => (head && head.value) || "";
    const selectedIds = () => places ? [...places.querySelectorAll(".chip")].map((b) => b.dataset.id) : [];
    const labelOf = (id) => {
        const o = loc ? [...loc.options].find((x) => x.value === id) : null;
        return o ? o.textContent : id;
    };

    function syncLocations() {
        if (!loc) return;
        const seen = new Map();
        [head, addPlace].forEach((sel) => {
            if (!sel) return;
            [...sel.options].forEach((o) => { if (o.value && !seen.has(o.value)) seen.set(o.value, o.textContent); });
        });
        const items = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const current = currentId() || (items[0] ? items[0][0] : "");
        loc.replaceChildren(...items.map(([v, t]) => new Option(t, v)));
        loc.value = current;
        syncCompare();
    }

    /* Keeps "Current location" and the "Compare against" list in step with the page */
    function syncCompare() {
        const cur = currentId();
        if (currentLoc) currentLoc.textContent = cur ? labelOf(cur) : "—";
        if (!cmpSel || !loc) return;
        const others = [...loc.options].filter((o) => o.value !== cur);
        cmpSel.replaceChildren(new Option("No comparison", ""), ...others.map((o) => new Option(o.textContent, o.value)));
        cmpSel.value = compareTarget && others.some((o) => o.value === compareTarget) ? compareTarget : "";
    }

    /* Shows exactly two places: the current one and the one chosen in "Compare against" */
    function applyCompare(target) {
        const cur = currentId();
        let guard = 0;
        while (guard++ < 200) {
            const extra = selectedIds().find((id) => id !== cur);
            if (!extra) break;
            const chip = [...places.querySelectorAll(".chip")].find((b) => b.dataset.id === extra);
            if (!chip) break;
            chip.click();                                   // app.js removes the chip
        }
        const other = target && target !== cur ? target : "";
        if (other && addPlace) {
            addPlace.value = other;
            addPlace.dispatchEvent(new Event("change"));    // app.js adds the place
        }
        const ref = other || cur;
        if (refSel && ref && refSel.value !== ref) {
            refSel.value = ref;
            refSel.dispatchEvent(new Event("change"));      // app.js: gap reference
        }
        compareTarget = other;
        syncCompare();
    }

    if (loc) {
        loc.addEventListener("change", () => {
            const id = loc.value;
            if (!head || !id) return;
            if (compareTarget === id) compareTarget = "";
            const inHeadline = [...head.options].some((o) => o.value === id);
            if (!inHeadline && addPlace) {
                addPlace.value = id;
                addPlace.dispatchEvent(new Event("change"));
            }
            head.value = id;
            head.dispatchEvent(new Event("change"));
            if (compareTarget) applyCompare(compareTarget);
            syncCompare();
        });
        ["#headline", "#addPlace"].forEach((sel) => {
            const el = $(sel);
            if (el) new MutationObserver(syncLocations).observe(el, { childList: true });
        });
        if (places) {
            new MutationObserver(() => {
                if (compareTarget && !selectedIds().includes(compareTarget)) compareTarget = "";
                syncCompare();
            }).observe(places, { childList: true });
        }
        syncLocations();
    }
    if (cmpSel) {
        cmpSel.addEventListener("change", () => applyCompare(cmpSel.value));
    }

    /* 3. Date range: a Year list and a Month list for "From" and for "To".
   Changes the dashboard chart through window.RICECAST. Month keys are "YYYY-MM". */
    const dateBtn = $("#dateBtn"), datePanel = $("#datePanel"), dateLabel = $("#dateLabel"), dateReset = $("#dateReset");
    const fromYear = $("#dateFromYear"), fromMonth = $("#dateFromMonth");
    const toYear = $("#dateToYear"), toMonth = $("#dateToMonth");
    const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let months = [];

    const yearsOf = () => [...new Set(months.map((m) => m.slice(0, 4)))];
    const monthsOfYear = (y) => months.filter((m) => m.slice(0, 4) === y);
    const keyLabel = (m) => SHORT[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);

    /* Fills a Month list with the months that exist in the chosen year.
       Keeps the same month name if that year has it; otherwise uses the first or last month. */
    function fillMonths(yearSel, monthSel, preferLast) {
        const y = yearSel.value;
        const list = monthsOfYear(y);
        const wanted = monthSel.value ? y + "-" + monthSel.value.slice(5, 7) : "";
        monthSel.replaceChildren(...list.map((m) => new Option(SHORT[+m.slice(5, 7) - 1], m)));
        if (list.includes(wanted)) monthSel.value = wanted;
        else monthSel.value = preferLast ? list[list.length - 1] : list[0];
    }

    function setPicker(yearSel, monthSel, key) {
        yearSel.value = key.slice(0, 4);
        monthSel.value = "";
        fillMonths(yearSel, monthSel, false);
        monthSel.value = key;
    }

    function updateDateLabel(from, to) {
        if (dateLabel) dateLabel.textContent = `${keyLabel(from)} – ${keyLabel(to)}`;
    }

    function applyDate() {
        if (!months.length) return;
        let from = fromMonth.value, to = toMonth.value;
        if (!from || !to) return;
        if (from > to) {
            const x = from; from = to; to = x;
            setPicker(fromYear, fromMonth, from);
            setPicker(toYear, toMonth, to);
        }
        const full = from === months[0] && to === months[months.length - 1];
        updateDateLabel(from, to);
        if (window.RICECAST) window.RICECAST.setRange(full ? null : from, full ? null : to);
    }

    function resetDate() {
        setPicker(fromYear, fromMonth, months[0]);
        setPicker(toYear, toMonth, months[months.length - 1]);
        applyDate();
    }

    if (fromYear && fromMonth && toYear && toMonth && RR) {
        RR.load().then((data) => {
            months = RR.unionMonths(Object.values(data.series));
            if (!months.length) throw new Error("No months");
            const yearOptions = () => yearsOf().map((y) => new Option(y, y));
            fromYear.replaceChildren(...yearOptions());
            toYear.replaceChildren(...yearOptions());
            setPicker(fromYear, fromMonth, months[0]);
            setPicker(toYear, toMonth, months[months.length - 1]);
            updateDateLabel(months[0], months[months.length - 1]);
        }).catch(() => { if (dateLabel) dateLabel.textContent = "Dates unavailable"; });

        fromYear.addEventListener("change", () => { fillMonths(fromYear, fromMonth, false); applyDate(); });
        toYear.addEventListener("change", () => { fillMonths(toYear, toMonth, true); applyDate(); });
        fromMonth.addEventListener("change", applyDate);
        toMonth.addEventListener("change", applyDate);
        if (dateReset) dateReset.addEventListener("click", resetDate);
    }

    addPop(dateBtn, datePanel);

    /* 4. Compare button */
    addPop($("#compareBtn"), $("#comparePanel"));

    /* 5. Search button puts the cursor in the location picker */
    const search = $("#searchBtn");
    if (search && loc) search.addEventListener("click", () => loc.focus());

    /* 6. Badge shows where the numbers come from */
    const badge = $("#dataBadge"), view = $("#view");
    function setBadge() {
        if (!badge || !view) return;
        const text = view.textContent || "";
        if (/could not be loaded/.test(text)) badge.textContent = "Unavailable";
        else if (/Saved copy in use/.test(text)) badge.textContent = "Saved copy";
        else badge.textContent = "Live data";
    }
    if (view) new MutationObserver(setBadge).observe(view, { childList: true, subtree: true, characterData: true });
    setBadge();
})();