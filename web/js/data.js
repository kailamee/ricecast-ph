
/* Data loader. Reads historical prices from Supabase, and falls back to the saved copy
   (web/data/prices.json, exported from the same PSA records) if the database cannot be reached.
   Forecasts and model results always come from the exported files, so the website matches
   the verified pipeline output in results/. */
(function (root) {
    "use strict";
    const RR = root.RR;
    const C = root.CONFIG;
    const cache = {};
    let savedPromise = null;
    // Places removed from RICECAST-PH. Skipped even if the database still has their rows.
    const REMOVED_PLACES = ["Bohol"];

    // Used when the exported files have no "commodities" section (older export): regular-milled only.
    /* Kind-of-rice names in title case: "Regular-milled rice, 1 kg" -> "Regular-Milled Rice, 1 kg". */
    const titleLabel = (s) => String(s).replace(/(^|[\s-])([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(/\b1 Kg\b/, "1 kg");
    RR.titleLabel = titleLabel;
    const FALLBACK_COMMODITY = { key: "regular", label: "Regular-Milled Rice, 1 kg", name: "Rice, Regular-Milled, 1 KG" };

    async function fetchLive(commodityName) {
        const key = C.SUPABASE_ANON_KEY;
        if (!key || key.startsWith("YOUR")) throw new Error("Supabase key is not set in js/config.js.");
        const url = `${C.SUPABASE_URL}/rest/v1/rice_historical_prices` +
            "?select=location,price_date,price" +
            "&commodity=eq." + encodeURIComponent(commodityName) +
            "&order=location.asc,price_date.asc&limit=10000";
        let r;
        try {
            r = await fetch(url, { headers: { apikey: key, Authorization: "Bearer " + key } });
        } catch (e) {
            throw new Error("The database could not be reached.");
        }
        if (!r.ok) throw new Error(`The database returned status ${r.status}.`);
        const rows = await r.json();
        if (!Array.isArray(rows) || rows.length === 0) throw new Error(`The database has no ${commodityName} records yet.`);
        return rows.filter((x) => !REMOVED_PLACES.includes(x.location))
        .map((x) => ({ location: x.location, d: String(x.price_date).slice(0, 10), p: Number(x.price) }));
    }

    async function fetchJson(path) {
        const r = await fetch(path, { cache: "no-cache" });
        if (!r.ok) throw new Error(path + " not found");
        return r.json();
    }

    function fromSaved(saved) {
        const rows = [];
        Object.entries(saved.locations).forEach(([loc, list]) =>
            list.forEach((x) => rows.push({ location: loc, d: x.date, p: x.price })));
        return rows;
    }

    function buildLocations(seriesIds) {
        const ref = C.REFERENCE_LOCATION;
        const configured = Object.keys(C.LOCATIONS || {});
        const ids = RR.orderLocations(seriesIds, ref);
        let paletteIdx = 0;
        return ids.map((id) => {
            const meta = (C.LOCATIONS || {})[id] || {};
            const color = meta.color || (C.PALETTE[paletteIdx] || `hsl(${(paletteIdx * 137.508) % 360} 55% 40%)`);
            paletteIdx++;
            return {
                id,
                label: meta.label || id,
                note: meta.note || (configured.includes(id) ? "" : "Added from the data"),
                color,
                reference: id === ref,
            };
        });
    }

    function partFor(obj, key, defaultKey) {
        if (!obj) return null;
        if (obj.commodities) {
            const c = obj.commodities[key];
            if (!c) return null;
            const base = Object.assign({}, obj);
            delete base.commodities;
            return Object.assign(base, c);
        }
        return key === defaultKey ? obj : null;
    }

    function loadSaved() {
        if (!savedPromise) {
            savedPromise = Promise.all([
                fetchJson("data/prices.json").catch(() => null),
                fetchJson("data/forecasts.json").catch(() => null),
                fetchJson("data/model_metrics.json").catch(() => null),
            ]);
        }
        return savedPromise;
    }

    function commodityList(pricesFile) {
        if (pricesFile && pricesFile.commodities) {
            return Object.entries(pricesFile.commodities).map(([key, c]) => ({
                key, label: titleLabel(c.label || key), name: c.commodity || c.psa_name || key,
            }));
        }
        return [FALLBACK_COMMODITY];
    }

    RR.load = function (key) {
        const k = key || "_default";
        if (cache[k]) return cache[k];
        cache[k] = (async () => {
            const warnings = [];
            const [pricesFile, forecastsFile, metricsFile] = await loadSaved();
            if (!pricesFile) warnings.push("The saved PSA copy is missing.");

            const list = commodityList(pricesFile);
            const defaultKey = (pricesFile && pricesFile.default_commodity) || list[0].key;
            const commodity = list.find((c) => c.key === key) || list.find((c) => c.key === defaultKey) || list[0];

            let rows = null, source = "live";
            try {
                rows = await fetchLive(commodity.name);
            } catch (e) {
                warnings.push(e.message);
            }
            const saved = partFor(pricesFile, commodity.key, defaultKey);
            if (!rows) {
                if (!saved) throw new Error("No price data is available. " + warnings.join(" "));
                rows = fromSaved(saved);
                source = "saved";
            }

            const seen = new Set();
            const clean = rows.filter((r) => Number.isFinite(r.p) && r.p > 0 && r.location && r.d)
                .filter((r) => {
                    const x = r.location + "|" + r.d;
                    if (seen.has(x)) return false;
                    seen.add(x);
                    return true;
                });

            const series = {};
            clean.forEach((r) => {
                (series[r.location] = series[r.location] || []).push({ d: r.d, p: r.p });
            });
            Object.values(series).forEach((l) => l.sort((a, b) => (a.d < b.d ? -1 : 1)));

            const ids = Object.keys(series).filter((id) => series[id].length >= 12);
            if (!ids.length) throw new Error("No place has at least 12 monthly records.");

            const forecasts = partFor(forecastsFile, commodity.key, defaultKey);
            const metrics = partFor(metricsFile, commodity.key, defaultKey);
            if (!forecastsFile) warnings.push("Forecast file is missing.");
            if (!metricsFile) warnings.push("Model results file is missing.");
            if (forecasts && !ids.some((id) => forecasts.locations[id])) warnings.push("No forecast exists for these places.");

            const result = {
                commodity,
                commodities: list,
                locations: buildLocations(ids),
                series,
                forecasts,
                metrics,
                source,
                generated: forecasts ? forecasts.generated_at_utc : null,
                savedDate: saved ? saved.last_month : null,
                exportedAt: saved ? saved.exported_at_utc : null,
                warnings,
            };

            cache[commodity.key] = cache[k];
            return result;
        })();
        return cache[k];
    };
        RR.loadAllCommodities = async function () {
        const keys = ["regular", "well-milled", "special"];
        const results = await Promise.all(keys.map((key) => RR.load(key)));

        return results;
    };
})(typeof window !== "undefined" ? window : globalThis);
