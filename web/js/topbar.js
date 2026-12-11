/* Dashboard top bar: wiring only. Reads and writes the controls that app.js already uses
   (#headline, #addPlace, #places, #refSel, #view). It changes no data and no calculation.
   Load after app.js. */
(function () {
    "use strict";

    const $ = (sel) => document.querySelector(sel);
    const GROUP = { dashboard: "Analyze", history: "Analyze", trends: "Analyze", forecast: "Forecast", model: "Forecast", about: "Analyze" };
    const TITLE = { dashboard: "Dashboard", history: "Historical Prices", trends: "Trends", forecast: "Forecast", model: "Model Performance", about: "About" };

    /* 1. Breadcrumb follows the page (group + title) */
    function setCrumb() {
        const v = (location.hash || "#dashboard").slice(1);
        const key = TITLE[v] ? v : "dashboard";
        const group = $("#crumbGroup"), title = $("#crumbTitle");
        if (group) group.textContent = GROUP[key];
        if (title) title.textContent = TITLE[key];
    }
    window.addEventListener("hashchange", setCrumb);
    setCrumb();

    /* 2. Location dropdown: lists every location, and shows the one app.js has as headline */
    const loc = $("#locationSelect");

    function syncLocations() {
        if (!loc) return;
        const head = $("#headline"), add = $("#addPlace");
        const seen = new Map();
        [head, add].forEach((sel) => {
            if (!sel) return;
            [...sel.options].forEach((o) => { if (o.value && !seen.has(o.value)) seen.set(o.value, o.textContent); });
        });
        const items = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const current = head && head.value ? head.value : (items[0] ? items[0][0] : "");
        loc.replaceChildren(...items.map(([value, label]) => new Option(label, value)));
        loc.value = current;
    }

    if (loc) {
        loc.addEventListener("change", () => {
            const id = loc.value, head = $("#headline"), add = $("#addPlace");
            if (!head || !id) return;
            const inHeadline = [...head.options].some((o) => o.value === id);
            if (!inHeadline && add) {
                add.value = id;
                add.dispatchEvent(new Event("change"));   // adds it to the comparison
            }
            head.value = id;
            head.dispatchEvent(new Event("change"));      // makes it the headline place
        });

        ["#headline", "#addPlace"].forEach((sel) => {
            const el = $(sel);
            if (el) new MutationObserver(syncLocations).observe(el, { childList: true });
        });
        syncLocations();
    }

    /* 3. Search button puts the cursor in the location picker */
    const search = $("#searchBtn");
    if (search && loc) search.addEventListener("click", () => loc.focus());

    /* 4. Compare button opens and closes the compare panel */
    const cmpBtn = $("#compareBtn"), panel = $("#comparePanel");
    function setPanel(open) {
        if (!panel || !cmpBtn) return;
        panel.hidden = !open;
        cmpBtn.setAttribute("aria-expanded", String(open));
    }
    if (cmpBtn && panel) {
        cmpBtn.addEventListener("click", () => setPanel(panel.hidden));
        // composedPath is read at click time, so chips that app.js re-renders still count as "inside"
        document.addEventListener("click", (e) => {
            if (panel.hidden) return;
            const path = e.composedPath();
            if (!path.includes(panel) && !path.includes(cmpBtn)) setPanel(false);
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !panel.hidden) { setPanel(false); cmpBtn.focus(); }
        });
    }

    /* 5. Badge shows where the numbers come from (live database or the saved copy) */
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