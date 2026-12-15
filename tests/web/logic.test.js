// Run with:  node --test tests/web/
// The expected numbers below were produced by ricecast/analysis.py on data/processed/prices.csv,
// so these tests check the website against the Python results, not against themselves.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RR = require("../../web/js/logic.js");

const prices = JSON.parse(fs.readFileSync(path.join(__dirname, "../../web/data/prices.json"), "utf8"));
const forecasts = JSON.parse(fs.readFileSync(path.join(__dirname, "../../web/data/forecasts.json"), "utf8"));
const norm = (rows) => rows.map((r) => ({ d: r.date, p: r.price }));
const close = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

test("trend label matches analysis.trend_label for both places", () => {
  assert.equal(RR.trendLabel(prices.locations.Philippines.map((r) => r.price)).label, "Relatively Stable");
  const cebu = RR.trendLabel(prices.locations.Cebu.map((r) => r.price));
  assert.equal(cebu.label, "Increasing");
  close(cebu.change, 2.0041, 0.001);
});

test("trend label rules: up, down, flat and too-short series", () => {
  assert.equal(RR.trendLabel([40, 41, 42, 43]).label, "Increasing");   // +7.5% over 3 months
  assert.equal(RR.trendLabel([43, 42, 41, 40]).label, "Decreasing");
  assert.equal(RR.trendLabel([40, 40, 40, 40]).label, "Relatively Stable");
  assert.equal(RR.trendLabel([40, 41]).label, "Not Enough Data");
});

test("year-to-year change from the latest month matches Python", () => {
  const ph = prices.locations.Philippines;
  close(RR.pctChange(ph[ph.length - 1].price, ph[ph.length - 13].price), 23.6039, 0.001);
  const cebu = prices.locations.Cebu;
  close(RR.pctChange(cebu[cebu.length - 1].price, cebu[cebu.length - 13].price), 21.5411, 0.001);
});

test("yearly table matches yearly_table() and flags partial years", () => {
  const yt = RR.yearlyTable(norm(prices.locations.Philippines));
  const y2018 = yt.find((r) => r.year === "2018");
  close(y2018.average, 43.37);
  close(y2018.lowest, 40.66);
  close(y2018.highest, 46.58);
  assert.equal(y2018.change, null);
  const y2025 = yt.find((r) => r.year === "2025");
  close(y2025.average, 42.95);
  close(y2025.change, -14.79, 0.01);
  const y2026 = yt.find((r) => r.year === "2026");
  assert.equal(y2026.months, 11, "2026 has 11 months of data so the UI must mark it partial");
  close(y2026.average, 48.93);
  const cebu26 = RR.yearlyTable(norm(prices.locations.Cebu)).find((r) => r.year === "2026");
  close(cebu26.change, 12.14, 0.01);
});

test("range statistics find the highest, lowest and average", () => {
  const rows = prices.locations.Cebu.map((r) => ({ d: r.date, p: r.price }));
  const st = RR.rangeStats(rows);
  assert.equal(st.highest.p, 53.9);
  assert.equal(st.highest.d, "2024-01-01");
  assert.equal(st.lowest.p, 39.45);
  assert.equal(st.lowest.d, "2025-07-01");
  close(st.average, 46.607, 0.001);
  assert.equal(st.n, 107);
});

test("gap against the reference place is computed in the same month", () => {
  const gap = RR.gapVsReference(49.37, 49.8);
  close(gap.php, -0.43);
  close(gap.pct, -0.8635, 0.001);
});

test("locations are ordered with the reference place first, the rest alphabetically", () => {
  assert.deepEqual(RR.orderLocations(["Cebu", "Davao", "Philippines", "Iloilo"], "Philippines"),
    ["Philippines", "Cebu", "Davao", "Iloilo"]);
  assert.deepEqual(RR.orderLocations(["Cebu"], "Philippines"), ["Cebu"]);
});

test("forecast is flagged stale when it is not built on the newest price", () => {
  const rows = prices.locations.Philippines.map((r) => ({ d: r.date, p: r.price }));
  assert.equal(RR.forecastIsCurrent(forecasts.locations.Philippines, rows), true);
  const stale = { ...forecasts.locations.Philippines, previous_month: "2026-10" };
  assert.equal(RR.forecastIsCurrent(stale, rows), false);
});

test("month labels and peso formatting", () => {
  assert.equal(RR.monthLabel("2026-12-01"), "Dec 2026");
  assert.equal(RR.peso(49.8), "₱49.80");
  assert.equal(RR.signedPeso(-0.43), "-₱0.43");
  assert.equal(RR.signedPct(-14.79), "-14.8%");
  assert.equal(RR.signedPct(2), "+2.0%");
});

test("exported forecasts match the verified pipeline numbers", () => {
  const ph = forecasts.locations.Philippines;
  assert.equal(ph.selected_model, "Random Forest Regression");
  assert.equal(ph.horizons[0].forecast, 49.87);
  assert.equal(ph.horizons[0].lower, 49.23);
  assert.equal(ph.horizons[0].upper, 50.96);
  const cebu = forecasts.locations.Cebu;
  assert.equal(cebu.selected_model, "Naive (last price)");
  assert.equal(cebu.beats_naive, false);
  assert.equal(cebu.horizons[0].forecast, 49.37);
});
