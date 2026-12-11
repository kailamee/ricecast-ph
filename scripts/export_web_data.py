"""Step 3. Export the verified pipeline output to web/data/*.json for the website.

The website must never contain numbers typed by hand. This script reads:
    data/processed/prices.csv      (monthly prices, output of prepare_data.py)
    results/summary.json           (backtest metrics and selected model, output of train.py)
    results/forecast.csv           (next 1 to 3 month forecasts and 80% intervals)
and writes:
    web/data/prices.json           (fallback copy of the historical prices)
    web/data/forecasts.json        (forecasts used by the website)
    web/data/model_metrics.json    (model comparison used by the Model Performance page)

It stops with an error if the files disagree with each other, so a broken export never ships.

Usage:
    python scripts/export_web_data.py
"""
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from ricecast import config  # noqa: E402

WEB_DATA = ROOT / "web" / "data"


def fail(msg: str):
    print(f"EXPORT STOPPED: {msg}")
    sys.exit(1)


def main():
    prices_path = config.PRICES_FILE
    summary_path = config.RESULTS_DIR / "summary.json"
    forecast_path = config.RESULTS_DIR / "forecast.csv"
    for p in (prices_path, summary_path, forecast_path):
        if not p.exists():
            fail(f"{p.relative_to(ROOT)} is missing. Run prepare_data.py and train.py first.")

    prices = pd.read_csv(prices_path, parse_dates=["date"]).set_index("date")
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    fc = pd.read_csv(forecast_path, parse_dates=["date"])

    last_month = prices.index.max().strftime("%Y-%m")
    if last_month != summary["data_last_month"]:
        fail(f"prices.csv ends {last_month} but results were trained up to {summary['data_last_month']}. "
             "Re-run train.py after prepare_data.py.")
    if prices.isna().any().any():
        fail("prices.csv contains empty values. Fix the data before exporting.")

    # 1. Historical prices (fallback copy for the website)
    series = {}
    for name in prices.columns:
        series[name] = [{"date": d.strftime("%Y-%m-%d"), "price": round(float(v), 2)}
                        for d, v in prices[name].items()]
    prices_json = {
        "source": config.SOURCE_NAME,
        "table": config.SOURCE_TABLE,
        "source_url": config.SOURCE_URL,
        "commodity": config.COMMODITY,
        "unit": config.UNIT,
        "first_month": prices.index.min().strftime("%Y-%m"),
        "last_month": last_month,
        "locations": series,
    }

    # 2. Forecasts (selected model per location, plus every candidate for one month ahead)
    locations_fc = {}
    for name in prices.columns:
        s = summary["series"][name]
        best = s["best"]
        selected = fc[(fc["series"] == name) & (fc["role"] == "selected")].sort_values("horizon")
        if selected.empty or selected["model"].nunique() != 1:
            fail(f"forecast.csv has no single selected model for {name}.")
        if selected["model"].iloc[0] != best["model"]:
            fail(f"forecast.csv model for {name} does not match summary.json.")
        locations_fc[name] = {
            "previous_month": last_month,
            "previous_price": round(float(prices[name].iloc[-1]), 2),
            "selected_model": best["model"],
            "beats_naive": best["beats_naive"],
            "improvement_vs_naive_pct": round(best["improvement_vs_naive_pct"], 1),
            "horizons": [
                {"h": int(r.horizon), "date": r.date.strftime("%Y-%m-%d"),
                 "forecast": float(r.forecast), "lower": float(r.lower), "upper": float(r.upper)}
                for r in selected.itertuples()
            ],
            "all_models_next_month": {m: float(v[0]) for m, v in s["all_model_forecasts"].items()},
        }
        # the first forecast month must follow the last observed month
        first = pd.Timestamp(selected["date"].iloc[0])
        if first.strftime("%Y-%m") != (prices.index.max() + pd.DateOffset(months=1)).strftime("%Y-%m"):
            fail(f"forecast month for {name} does not follow {last_month}.")

    forecasts_json = {
        "generated_at_utc": summary["trained_at_utc"],
        "data_last_month": last_month,
        "forecast_month": (prices.index.max() + pd.DateOffset(months=1)).strftime("%Y-%m"),
        "interval": f"{int(config.INTERVAL_LEVEL * 100)}%",
        "note": "Estimates from past PSA prices. Not guaranteed market prices.",
        "locations": locations_fc,
    }

    # 3. Model comparison (one-month-ahead walk-forward backtest)
    metrics_json = {
        "generated_at_utc": summary["trained_at_utc"],
        "method": "Walk-forward (rolling-origin) backtest, one-month-ahead forecasts",
        "min_train_months": config.MIN_TRAIN_MONTHS,
        "locations": {},
    }
    for name in prices.columns:
        s = summary["series"][name]
        rows = []
        for r in s["metrics_h1_all"]:
            rows.append({
                "model": r["model"], "kind": r["kind"],
                "mae": round(r["MAE"], 3), "rmse": round(r["RMSE"], 3),
                "mape_pct": round(r["MAPE_%"], 2), "rmse_vs_naive": round(r["RMSE_vs_naive"], 3),
                "tests": int(r["n_tests"]),
            })
        metrics_json["locations"][name] = {
            "selected_model": s["best"]["model"],
            "beats_naive": s["best"]["beats_naive"],
            "improvement_vs_naive_pct": round(s["best"]["improvement_vs_naive_pct"], 1),
            "models": rows,
        }

    WEB_DATA.mkdir(parents=True, exist_ok=True)
    for name, obj in (("prices.json", prices_json),
                      ("forecasts.json", forecasts_json),
                      ("model_metrics.json", metrics_json)):
        (WEB_DATA / name).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote web/data/{name}")
    # SQL that brings the Supabase forecast table in line with the pipeline (run in the Supabase SQL editor)
    sql = ["-- Generated by scripts/export_web_data.py. Run in the Supabase SQL editor as the project owner.",
           "-- Changes only the forecast rows for the forecast month. Public users cannot run this."]
    for name, f in locations_fc.items():
        h = f["horizons"][0]
        sql.append(
            "update public.rice_price_forecasts set "
            f"previous_price = {f['previous_price']:.2f}, predicted_price = {h['forecast']:.2f}, "
            f"algorithm = '{f['selected_model']}', generated_at = now() "
            f"where location = '{name}' and forecast_month = '{h['date']}';")
    (config.RESULTS_DIR / "supabase_update.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    print("wrote results/supabase_update.sql")
    print(f"Exported {len(prices)} months for {', '.join(prices.columns)}. Last month: {last_month}.")


if __name__ == "__main__":
    main()
