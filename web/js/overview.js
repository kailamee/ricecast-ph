/* Landing page: latest price and next-month estimate for each place. */
(function () {
  "use strict";
  const RR = window.RR;
  const box = document.getElementById("live");

  function card(loc, data) {
    const rows = data.series[loc.id];
    const latest = rows[rows.length - 1];
    const prev = rows[rows.length - 2];
    const change = latest.p - prev.p;
    const f = data.forecasts && data.forecasts.locations[loc.id];
    const h = f && f.horizons[0];
    const estimate = h
      ? `<div class="meta">Estimate for ${RR.monthLabel(h.date)}: <b>${RR.peso(h.forecast)}</b></div>`
      : `<div class="meta">No estimate saved yet.</div>`;
    return `<article class="card kpi" style="--c:${loc.color}">
      <div class="kicker">${RR.esc(loc.label)}${loc.note ? " · " + RR.esc(loc.note) : ""}</div>
      <div class="big">${RR.peso(latest.p)}</div>
      <div class="meta">Latest PSA price, ${RR.monthLabel(latest.d)} <span class="${RR.dirClass(change)}">(${RR.signedPeso(change)} vs previous month)</span></div>
      ${estimate}
    </article>`;
  }

  (async () => {
    try {
      const data = await RR.load();
      const shown = data.locations.slice(0, 4);
      const notice = data.source === "saved"
        ? `<p class="meta notice span-all">Showing the saved copy of the PSA records because the live database could not be reached.</p>`
        : "";
      box.innerHTML = shown.map((loc) => card(loc, data)).join("") + notice;
    } catch (e) {
      box.innerHTML = `<div class="note err span-all"><b>Prices are not available right now.</b><br>${RR.esc(e.message)}</div>`;
    }
  })();
})();
