"""Train on the full history, produce next-month forecasts and save everything the app needs."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import sklearn

from . import config
from .evaluate import backtest, interval_offsets, metrics_table, pick_best
from .models import all_models, model_by_name


def run_all(prices: pd.DataFrame, verbose: bool = True) -> dict:
    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    summary = {
        "trained_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "commodity": config.COMMODITY,
        "data_first_month": prices.index.min().strftime("%Y-%m"),
        "data_last_month": prices.index.max().strftime("%Y-%m"),
        "n_months": int(len(prices)),
        "min_train_months": config.MIN_TRAIN_MONTHS,
        "interval_level": config.INTERVAL_LEVEL,
        "sklearn_version": sklearn.__version__,
        "series": {},
    }
    forecast_rows = []
    for name in prices.columns:
        if verbose:
            print(f"[{name}] backtesting {len(prices) - config.MIN_TRAIN_MONTHS} origins ...")
        s = prices[name]
        bt = backtest(s)
        bt.to_csv(config.RESULTS_DIR / f"backtest_{name.lower()}.csv", index=False)
        full = metrics_table(bt, horizon=1)
        last12 = metrics_table(bt, horizon=1, last_n_months=12)
        by_h = {h: metrics_table(bt, horizon=h).round(4).to_dict("records")
                for h in range(1, config.MAX_HORIZON + 1)}
        best = pick_best(bt)
        offsets = interval_offsets(bt, best["model"])
        # final models are fitted on ALL data
        best_ml_row = full[full["kind"] == "Machine learning"].iloc[0]
        for role, mname in (("selected", best["model"]), ("best_ml", best_ml_row["model"])):
            offsets = interval_offsets(bt, mname)
            model = model_by_name(mname).fit(s)
            pred = model.forecast(s, config.MAX_HORIZON)
            for h in range(1, config.MAX_HORIZON + 1):
                date = s.index[-1] + pd.DateOffset(months=h)
                lo, hi = offsets[h]
                forecast_rows.append({
                    "series": name, "role": role, "horizon": h, "date": date.strftime("%Y-%m-%d"),
                    "model": mname, "forecast": round(float(pred[h - 1]), 2),
                    "lower": round(float(pred[h - 1] + lo), 2),
                    "upper": round(float(pred[h - 1] + hi), 2),
                })
        # forecasts from every model (for the comparison table)
        every = {}
        for m in all_models():
            m.fit(s)
            every[m.name] = [round(float(v), 2) for v in m.forecast(s, config.MAX_HORIZON)]
        summary["series"][name] = {
            "best": best,
            "best_ml": str(best_ml_row["model"]),
            "metrics_h1_all": full.round(4).to_dict("records"),
            "metrics_h1_last12": last12.round(4).to_dict("records"),
            "metrics_by_horizon": by_h,
            "all_model_forecasts": every,
        }
        if verbose:
            print(full.round(3).to_string(index=False))
            print(f"  -> best: {best['model']}  (RMSE {best['RMSE']:.3f}; "
                  f"{best['improvement_vs_naive_pct']:.1f}% vs naive; beats naive: {best['beats_naive']})\n")
    pd.DataFrame(forecast_rows).to_csv(config.RESULTS_DIR / "forecast.csv", index=False)
    (config.RESULTS_DIR / "summary.json").write_text(json.dumps(summary, indent=2, default=str))
    return summary


def load_results() -> tuple[dict, pd.DataFrame]:
    p = config.RESULTS_DIR / "summary.json"
    f = config.RESULTS_DIR / "forecast.csv"
    if not p.exists() or not f.exists():
        return {}, pd.DataFrame()
    return json.loads(p.read_text()), pd.read_csv(f, parse_dates=["date"])


def load_backtest(series: str) -> pd.DataFrame:
    p = config.RESULTS_DIR / f"backtest_{series.lower()}.csv"
    if not p.exists():
        return pd.DataFrame()
    return pd.read_csv(p, parse_dates=["origin", "date"])
