/* Data loader. Reads historical prices from Supabase, and falls back to the saved copy
   (web/data/prices.json, exported from the same PSA records) if the database cannot be reached.
   Forecasts and model results always come from the exported files, so the website matches
   the verified pipeline output in results/. */
(function (root) {
  "use strict";
  const RR = root.RR;
  const C = root.CONFIG;
  let cached = null;

  async function fetchLive() {
    const key = C.SUPABASE_ANON_KEY;
    if (!key || key.startsWith("YOUR")) throw new Error("Supabase key is not set in js/config.js.");
    const url = `${C.SUPABASE_URL}/rest/v1/rice_historical_prices` +
      "?select=location,price_date,price&order=location.asc,price_date.asc&limit=10000";
    let r;
    try {
      r = await fetch(url, { headers: { apikey: key, Authorization: "Bearer " + key } });
    } catch (e) {
      throw new Error("The database could not be reached.");
    }
    if (!r.ok) throw new Error(`The database returned status ${r.status}.`);
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length === 0) throw new Error("The database returned no price records.");
    return rows.map((x) => ({ location: x.location, d: String(x.price_date).slice(0, 10), p: Number(x.price) }));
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

  /* Build the place list: configured places first (reference first), then any other place found in the data. */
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

  /* Returns one object used by every page:
     { locations, series, forecasts, metrics, source, generated, warnings } */
  RR.load = function () {
    if (cached) return cached;
    cached = (async () => {
      const warnings = [];
      let rows = null, source = "live";
      try {
        rows = await fetchLive();
      } catch (e) {
        warnings.push(e.message);
      }
      let saved = null;
      try {
        saved = await fetchJson("data/prices.json");
      } catch (e) {
        warnings.push("The saved PSA copy is missing.");
      }
      if (!rows) {
        if (!saved) throw new Error("No price data is available. " + warnings.join(" "));
        rows = fromSaved(saved);
        source = "saved";
      }

      // Clean: keep numeric prices only, sort by date, drop duplicates.
      const seen = new Set();
      const clean = rows.filter((r) => Number.isFinite(r.p) && r.p > 0 && r.location && r.d)
        .filter((r) => { const k = r.location + "|" + r.d; if (seen.has(k)) return false; seen.add(k); return true; });
      const series = {};
      clean.forEach((r) => { (series[r.location] = series[r.location] || []).push({ d: r.d, p: r.p }); });
      Object.values(series).forEach((list) => list.sort((a, b) => (a.d < b.d ? -1 : 1)));
      const ids = Object.keys(series).filter((id) => series[id].length >= 12);
      if (!ids.length) throw new Error("No place has at least 12 monthly records.");

      const [forecasts, metrics] = await Promise.all([
        fetchJson("data/forecasts.json").catch(() => { warnings.push("Forecast file is missing."); return null; }),
        fetchJson("data/model_metrics.json").catch(() => { warnings.push("Model results file is missing."); return null; }),
      ]);
      if (forecasts && !ids.some((id) => forecasts.locations[id])) warnings.push("No forecast exists for these places.");

      return {
        locations: buildLocations(ids),
        series,
        forecasts,
        metrics,
        source,
        generated: forecasts ? forecasts.generated_at_utc : null,
        savedDate: saved ? saved.last_month : null,
        warnings,
      };
    })();
    return cached;
  };
})(typeof window !== "undefined" ? window : globalThis);
