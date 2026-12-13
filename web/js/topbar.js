/* Dashboard top bar: wiring only. Uses the controls app.js already renders (#headline, #addPlace,
   #places, #refSel, #view) and window.RICECAST.setRange for the date range.
   No calculation is done here. Load after app.js. */
(function () {
    "use strict";

    const $ = (sel) => document.querySelector(sel);
    const RR = window.RR;
    const GROUP = { dashboard: "Prices", history: "Prices", trends: "Prices", forecast: "Forecast", model: "Forecast", about: "Help and Support", help: "Help and Support", privacy: "Help and Support", feedback: "Help and Support" };
    const TITLE = { dashboard: "Dashboard", history: "Price History", trends: "Price Changes", forecast: "Next 3 Months", model: "Forecast Accuracy", about: "About", help: "Help and Glossary", privacy: "Privacy and Terms", feedback: "Send Feedback" };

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
    function addPop(btn, panel, align) {
        if (!btn || !panel) return;
        pops.push({ btn, panel });
        btn.addEventListener("click", () => {
            const open = panel.hidden;
            closePops();
            panel.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
            if (open && align) align();
        });
        if (align) window.addEventListener("resize", () => { if (!panel.hidden) align(); });
    }

    /* Opens a panel right under its button: lined up with the button's left edge,
       or with its right edge when there is not enough room on the right. */
    function alignUnder(btn, panel) {
        return () => {
            const host = panel.offsetParent || document.body;
            const b = btn.getBoundingClientRect(), h = host.getBoundingClientRect();
            const w = panel.offsetWidth, room = document.documentElement.clientWidth;
            let left = b.left - h.left;
            if (b.left + w > room - 16) left = b.right - h.left - w;
            left = Math.max(16 - h.left, left);
            panel.style.left = left + "px";
            panel.style.right = "auto";
            panel.style.top = (b.bottom - h.top + 8) + "px";
        };
    }

    /* Location and Commodity: the list sits over the whole box, so a click anywhere opens it.
       The visible text is copied from the chosen option. */
    function wireFilterBox(select) {
        if (!select) return;
        const box = select.closest(".filter");
        const label = box ? box.querySelector(".filter-value") : null;
        if (!label) return;
        const show = () => {
            const o = select.options[select.selectedIndex];
            label.textContent = o ? o.textContent : "";
            box.classList.toggle("is-disabled", select.disabled);
        };
        select.addEventListener("change", show);
        new MutationObserver(show).observe(select, { childList: true, subtree: true, attributes: true });
        show();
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
        // The Philippines (reference) first, then the other places A to Z.
        const refId = (window.CONFIG && window.CONFIG.REFERENCE_LOCATION) || "Philippines";
        const items = [...seen.entries()].sort((a, b) =>
            (a[0] === refId ? -1 : b[0] === refId ? 1 : a[1].localeCompare(b[1])));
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

    /* 4. Compare button: the panel opens under the button */
    const compareBtn = $("#compareBtn"), comparePanel = $("#comparePanel");
    if (compareBtn && comparePanel) addPop(compareBtn, comparePanel, alignUnder(compareBtn, comparePanel));

    wireFilterBox($("#locationSelect"));
    wireFilterBox($("#commoditySelect"));

    /* 5. Search button puts the cursor in the location picker */
    /* Search: pages, places, kinds of rice, actions, help questions and glossary words.
       Opens with the search button, Ctrl + K (Cmd + K on Mac) or "/". */
    const searchBtn = $("#searchBtn"), dlg = $("#searchDialog"), input = $("#searchInput"), list = $("#searchResults");
    if (searchBtn && dlg && input && list && typeof dlg.showModal === "function") {
        const ORDER = ["Page", "Action", "Place", "Kind of Rice", "Question", "Glossary"];
        const GROUPS = { Page: "Pages", Action: "Actions", Place: "Places", "Kind of Rice": "Kinds of Rice", Question: "Questions", Glossary: "Glossary" };
        const L = window.RCLANG || { tr: (x) => x };
        const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
        let items = [], shown = [], active = 0;

        const score = (it, words) => {
            const label = norm(it.label) + " " + norm(L.tr(it.label));
            const all = label + " " + norm(it.hint) + " " + norm(L.tr(it.hint)) + " " + norm(it.keys) + " " + norm(it.type);
            if (!words.every((w) => all.includes(w))) return -1;
            const q = words.join(" ");
            return label.startsWith(q) ? 3 : label.includes(q) ? 2 : words.every((w) => label.includes(w)) ? 1 : 0;
        };

        const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

        const paint = () => {
            const words = norm(input.value).trim().split(/\s+/).filter(Boolean);
            const found = words.length
                ? items.map((it) => ({ it, sc: score(it, words) })).filter((x) => x.sc >= 0)
                : items.filter((it) => it.type === "Page" || it.type === "Action").map((it) => ({ it, sc: 0 }));
            shown = [];
            let html = "";
            // Groups with the best match come first (an exact name match beats a match in the description).
            const best = (type) => Math.max(-1, ...found.filter((x) => x.it.type === type).map((x) => x.sc));
            const order = ORDER.slice().sort((a, b) => best(b) - best(a) || ORDER.indexOf(a) - ORDER.indexOf(b));
            order.forEach((type) => {
                const group = found.filter((x) => x.it.type === type).sort((a, b) => b.sc - a.sc).slice(0, words.length ? 5 : 12);
                if (!group.length) return;
                html += `<li class="search-group" role="presentation">${esc(GROUPS[type])}</li>`;
                group.forEach(({ it }) => {
                    const i = shown.push(it) - 1;
                    html += `<li class="search-item" role="option" id="sr-${i}" data-i="${i}" aria-selected="false">` +
                        `<b>${esc(it.label)}</b>${it.hint ? `<small>${esc(it.hint)}</small>` : ""}</li>`;
                });
            });
            list.innerHTML = html || `<li class="search-empty" role="presentation">No results for "${esc(input.value.trim())}". Try another word, such as price, Cebu, special or estimate.</li>`;
            active = 0;
            mark();
        };

        const mark = () => {
            list.querySelectorAll(".search-item").forEach((li) => {
                const on = +li.dataset.i === active;
                li.setAttribute("aria-selected", String(on));
                if (on) { li.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", li.id); }
            });
        };

        const choose = (i) => {
            const it = shown[i];
            if (!it) return;
            dlg.close();
            it.go();
        };

        // The search box opens right under the search button (top right), not in the middle of the screen.
        const place = () => {
            const r = searchBtn.getBoundingClientRect();
            const vw = document.documentElement.clientWidth;
            dlg.style.top = Math.round(r.bottom + 8) + "px";
            dlg.style.right = Math.max(8, Math.round(vw - r.right)) + "px";
        };

        const open = () => {
            items = window.RICECAST && window.RICECAST.searchItems ? window.RICECAST.searchItems() : [];
            input.value = "";
            paint();
            place();
            dlg.showModal();
            input.focus();
        };
        window.addEventListener("resize", () => { if (dlg.open) place(); });

        searchBtn.addEventListener("click", open);
        input.addEventListener("input", paint);
        input.addEventListener("keydown", (e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, shown.length - 1); mark(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); mark(); }
            else if (e.key === "Enter") { e.preventDefault(); choose(active); }
            else if (e.key === "Escape") { e.preventDefault(); dlg.close(); searchBtn.focus(); }
        });
        list.addEventListener("click", (e) => {
            const li = e.target.closest(".search-item");
            if (li) choose(+li.dataset.i);
        });
        list.addEventListener("mousemove", (e) => {
            const li = e.target.closest(".search-item");
            if (li && +li.dataset.i !== active) { active = +li.dataset.i; mark(); }
        });
        dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
        document.addEventListener("keydown", (e) => {
            const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "");
            if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!dlg.open) open(); }
            else if (e.key === "/" && !typing && !dlg.open && !document.getElementById("tour")) { e.preventDefault(); open(); }
        });
    }

    /* 6. Badge shows where the numbers come from */
    const badge = $("#dataBadge"), view = $("#view");
    function setBadge() {
        if (!badge || !view) return;
        // app.js marks its notices with data-state, so this works in every language.
        if (view.querySelector('[data-state="error"]')) badge.textContent = "Unavailable";
        else if (view.querySelector('[data-state="saved"]')) badge.textContent = "Saved copy";
        else badge.textContent = "Live data";
    }
    if (view) new MutationObserver(setBadge).observe(view, { childList: true, subtree: true, characterData: true });
    setBadge();
})();