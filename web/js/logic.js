/* Pure calculation helpers. No DOM access, so they can be tested with Node (tests/web/logic.test.js).
   The rules match ricecast/analysis.py:
   - trend: % change over the last 3 months; more than +1% = Increasing, less than -1% = Decreasing
   - year-to-year: latest value against the value 12 months earlier
   - yearly table: average, lowest and highest per calendar year, change vs previous year */
(function (root) {
  "use strict";
  const RR = root.RR || {};

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const TREND_WINDOW = 3;
  const TREND_THRESHOLD_PCT = 1.0;

  RR.monthLabel = (iso) => MONTHS[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
  RR.monthKey = (iso) => iso.slice(0, 7);
  RR.esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  RR.peso = (v) => "₱" + Number(v).toFixed(2);
  // Round first, so a tiny change shows as "0.0%" or "₱0.00" instead of "-0.0%" or "-₱0.00".
  RR.signedPeso = (v) => { const r = Math.round(v * 100) / 100; return (r > 0 ? "+" : r < 0 ? "-" : "") + "₱" + Math.abs(r).toFixed(2); };
  RR.signedPct = (v) => { const r = Math.round(v * 10) / 10; return (r > 0 ? "+" : r < 0 ? "-" : "") + Math.abs(r).toFixed(1) + "%"; };
  RR.dirClass = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");

  RR.pctChange = (now, before) => (now / before - 1) * 100;

  /* Same rule as analysis.trend_label(). Returns {label, change}. */
  RR.trendLabel = (values, window = TREND_WINDOW, threshold = TREND_THRESHOLD_PCT) => {
    if (values.length <= window) return { label: "Not Enough Data", change: NaN };
    const last = values[values.length - 1];
    const change = RR.pctChange(last, values[values.length - 1 - window]);
    if (change > threshold) return { label: "Increasing", change };
    if (change < -threshold) return { label: "Decreasing", change };
    return { label: "Relatively Stable", change };
  };

  /* rows: [{d:"YYYY-MM-DD", p:Number}] sorted by date. Returns one row per calendar year. */
  RR.yearlyTable = (rows) => {
    const byYear = new Map();
    rows.forEach((r) => {
      const y = r.d.slice(0, 4);
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(r.p);
    });
    const out = [];
    let prevAvg = null;
    [...byYear.keys()].sort().forEach((y) => {
      const v = byYear.get(y);
      const avg = v.reduce((s, x) => s + x, 0) / v.length;
      out.push({
        year: y,
        months: v.length,
        average: avg,
        lowest: Math.min(...v),
        highest: Math.max(...v),
        change: prevAvg === null ? null : RR.pctChange(avg, prevAvg),
      });
      prevAvg = avg;
    });
    return out;
  };

  /* Summary numbers for a list of rows in a date range. */
  RR.rangeStats = (rows) => {
    if (!rows.length) return null;
    let hi = rows[0], lo = rows[0], sum = 0;
    rows.forEach((r) => {
      if (r.p > hi.p) hi = r;
      if (r.p < lo.p) lo = r;
      sum += r.p;
    });
    return { highest: hi, lowest: lo, average: sum / rows.length, n: rows.length };
  };

  /* Gap of one place against the reference place in the same month. */
  RR.gapVsReference = (value, refValue) => {
    const php = value - refValue;
    return { php, pct: (php / refValue) * 100 };
  };

  /* Lookup: value of a series on a given month key ("YYYY-MM"). */
  RR.indexByMonth = (rows) => {
    const m = new Map();
    rows.forEach((r) => m.set(RR.monthKey(r.d), r.p));
    return m;
  };

  /* Sorted union of month keys across several series. */
  RR.unionMonths = (seriesList) => {
    const set = new Set();
    seriesList.forEach((rows) => rows.forEach((r) => set.add(RR.monthKey(r.d))));
    return [...set].sort();
  };

  /* Reference place first, then the rest in the order given. */
  RR.orderLocations = (ids, referenceId) => {
    const rest = ids.filter((i) => i !== referenceId).sort((a, b) => a.localeCompare(b));
    return ids.includes(referenceId) ? [referenceId, ...rest] : rest;
  };

  /* Checks that the saved forecast is built on the newest price we show. */
  RR.forecastIsCurrent = (forecastEntry, rows) => {
    if (!forecastEntry || !rows.length) return false;
    return forecastEntry.previous_month === RR.monthKey(rows[rows.length - 1].d) &&
      Math.abs(forecastEntry.previous_price - rows[rows.length - 1].p) < 0.005;
  };

    const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july",
        "august", "september", "october", "november", "december"];

    /* Month search. key = "YYYY-MM". Accepts, for example:
       "January", "Jan", "jan 2025", "January 2025", "2025", "2025-01", "2025/1", "01/2025".
       Every word typed must match. Returns true when the query is empty. */
    RR.monthMatches = (key, query) => {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return true;
        const year = key.slice(0, 4), mon = +key.slice(5, 7), name = MONTH_NAMES[mon - 1];
        const ym = q.match(/^(\d{4})[-\/](\d{1,2})$/);
        if (ym) return ym[1] === year && +ym[2] === mon;
        const my = q.match(/^(\d{1,2})[-\/](\d{4})$/);
        if (my) return my[2] === year && +my[1] === mon;
        return q.split(/[\s,]+/).filter(Boolean).every((t) => {
            if (/^\d{4}$/.test(t)) return t === year;
            return t.length >= 3 && name.startsWith(t);
        });
    };

  if (typeof module !== "undefined" && module.exports) module.exports = RR;
  root.RR = RR;
})(typeof window !== "undefined" ? window : globalThis);
