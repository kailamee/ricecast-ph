"""Build a printable HTML report (open it in a browser and choose Print > Save as PDF)."""
from __future__ import annotations

import base64
import html
import io
from datetime import datetime

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from . import analysis, config  # noqa: E402

COLORS = {"Philippines": "#1F5F7A", "Cebu": "#C98A12"}


def _png(fig) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=130, bbox_inches="tight")
    plt.close(fig)
    return base64.b64encode(buf.getvalue()).decode()


def _history_chart(prices: pd.DataFrame) -> str:
    fig, ax = plt.subplots(figsize=(8, 3.4))
    for s in config.SERIES:
        ax.plot(prices.index, prices[s], label=s, color=COLORS[s], lw=2)
    ax.set_ylabel("PHP per kg")
    ax.grid(alpha=.25)
    ax.legend(frameon=False)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    return _png(fig)


def _forecast_chart(prices, fc, series) -> str:
    fig, ax = plt.subplots(figsize=(8, 3.4))
    recent = prices[series].iloc[-24:]
    ax.plot(recent.index, recent.values, color=COLORS[series], lw=2, label="Actual")
    f = fc[(fc["series"] == series) & (fc["role"] == "selected")].sort_values("horizon")
    xs = [recent.index[-1]] + list(f["date"])
    ax.plot(xs, [recent.iloc[-1]] + list(f["forecast"]), "--o", color="#333", label="Forecast")
    ax.fill_between(f["date"], f["lower"], f["upper"], alpha=.2, color="#333", label="80% interval")
    ax.set_ylabel("PHP per kg")
    ax.set_title(series, loc="left", fontsize=10)
    ax.grid(alpha=.25)
    ax.legend(frameon=False)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    return _png(fig)


def _table(df: pd.DataFrame) -> str:
    return df.to_html(index=False, border=0, classes="t", float_format=lambda v: f"{v:,.2f}", escape=True)


def build_report(prices: pd.DataFrame, summary: dict, fc: pd.DataFrame, quality: dict) -> str:
    esc = html.escape
    parts = [f"""<!doctype html><html><head><meta charset="utf-8"><title>RICECAST-PH report</title>
<style>
body{{font-family:Georgia,serif;max-width:820px;margin:32px auto;padding:0 18px;color:#1d2a22;line-height:1.5}}
h1{{font-size:26px;margin-bottom:2px}} h2{{margin-top:30px;border-bottom:1px solid #ccd5c9;padding-bottom:4px}}
.t{{border-collapse:collapse;width:100%;font-size:13px;font-family:Arial,sans-serif}}
.t th,.t td{{padding:5px 8px;border-bottom:1px solid #dde3da;text-align:right}} .t th:first-child,.t td:first-child{{text-align:left}}
.note{{background:#f3efe0;padding:10px 14px;border-left:4px solid #c98a12;font-size:14px}}
img{{max-width:100%}} @media print{{body{{margin:0}} h2{{break-after:avoid}} img,table{{break-inside:avoid}}}}
</style></head><body>
<h1>RICECAST-PH Report</h1>
<div>Regular-milled rice, retail price, Philippines and Cebu. Generated {datetime.now():%B %d, %Y}.</div>
<p>Source: {esc(config.SOURCE_NAME)}, table "{esc(config.SOURCE_TABLE)}". Data from
{esc(quality.get('first_month', ''))} to {esc(quality.get('last_month', ''))} ({quality.get('n_months', len(prices))} monthly observations).</p>
<div class="note"><b>Forecasts are estimates.</b> They are based on patterns in past PSA prices. They are not guaranteed
market prices and do not replace official price announcements.</div>
<h2>1. Historical summary</h2><img src="data:image/png;base64,{_history_chart(prices)}">"""]
    rows = []
    for s in config.SERIES:
        a = analysis.summary(prices[s])
        rows.append({"Series": s, "Latest month": a["latest_date"].strftime("%b %Y"), "Latest price": a["latest"],
                     "Month change %": a["mom_pct"], "Year change %": a["yoy_pct"],
                     "Highest": a["max"], "Lowest": a["min"], "Trend": a["trend"]})
    parts.append(_table(pd.DataFrame(rows)))
    for s in config.SERIES:
        parts.append(f"<h3>{s}: yearly averages</h3>")
        parts.append(_table(analysis.yearly_table(prices[s]).reset_index().rename(columns={"index": "Year", "date": "Year"})))
    g = analysis.gap_table(prices)
    parts.append(f"<h2>2. Cebu compared with the Philippines</h2><p>Average gap: PHP {g['gap_php'].mean():.2f} per kg "
                 f"({g['gap_pct'].mean():.1f}%). Correlation of monthly price changes: "
                 f"{analysis.correlation_of_changes(prices):.2f}.</p>")
    parts.append("<h2>3. Forecast</h2>")
    if fc.empty:
        parts.append("<p>No forecast results found. Run scripts/train.py first.</p>")
    else:
        for s in config.SERIES:
            info = summary["series"][s]["best"]
            parts.append(f"<h3>{s}</h3><img src=\"data:image/png;base64,{_forecast_chart(prices, fc, s)}\">")
            f = fc[(fc["series"] == s) & (fc["role"] == "selected")].copy()
            f["date"] = f["date"].dt.strftime("%b %Y")
            parts.append(_table(f[["horizon", "date", "model", "forecast", "lower", "upper"]]))
            verdict = ("beat" if info["beats_naive"] else "did not clearly beat")
            parts.append(f"<p>Selected model: <b>{esc(info['model'])}</b>. In rolling backtests its one-month RMSE was "
                         f"PHP {info['RMSE']:.2f}; it {verdict} the simple last-price baseline "
                         f"({info['improvement_vs_naive_pct']:.1f}% lower error).</p>")
            m = pd.DataFrame(summary["series"][s]["metrics_h1_all"])[["model", "MAE", "RMSE", "MAPE_%", "RMSE_vs_naive"]]
            parts.append(_table(m))
    parts.append("<h2>4. Method and limits</h2><ul>"
                 "<li>Walk-forward backtesting: each model is trained only on months before the test month.</li>"
                 f"<li>Prediction interval: {int(config.INTERVAL_LEVEL*100)}% range taken from the model's past backtest errors.</li>"
                 "<li>PSA prices come from selected survey outlets, not every store.</li>"
                 "<li>Cebu uses fewer outlets than the national average, so it is noisier.</li></ul>")
    parts.append("</body></html>")
    return "\n".join(parts)
