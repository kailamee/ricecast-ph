"""Step 3. Export the verified pipeline output to web/data/*.json for the website.

The website must never contain numbers typed by hand. For each kind of rice this script reads:
    data/processed[/<kind>]/prices.csv     (monthly prices, output of prepare_data.py)
    results[/<kind>]/summary.json          (backtest metrics and selected model, output of train.py)
    results[/<kind>]/forecast.csv          (next 1 to 3 month forecasts and 80% intervals)
Regular-milled uses the folders without /<kind>. It writes:
    web/data/prices.json           (fallback copy of the historical prices)
    web/data/forecasts.json        (forecasts used by the website)
    web/data/model_metrics.json    (model comparison used by the Model Performance page)

Each file keeps its original top-level fields for regular-milled rice (the current website reads those),
and adds a "commodities" section with the same fields for every kind of rice that has results.

It stops with an error if the files disagree with each other, so a broken export never ships.

Usage:
    python scripts/export_web_data.py
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from ricecast import config  # noqa: E402

WEB_DATA = ROOT / "web" / "data"


def fail(msg: str):
    print(f"EXPORT STOPPED: {msg}")
    sys.exit(1)


def has_results() -> bool:
    return all(p.exists() for p in (config.PRICES_FILE,
                                    config.RESULTS_DIR / "summary.json",
                                    config.RESULTS_DIR / "forecast.csv"))


def build(key: str) -> dict:
    """Build the three website objects for one kind of rice (config must already be switched)."""
    tag = f"[{key}] "
    prices_path = config.PRICES_FILE
    summary_path = config.RESULTS_DIR / "summary.json"
    forecast_path = config.RESULTS_DIR / "forecast.csv"
    for p in (prices_path, summary_path, forecast_path):
        if not p.exists():
            fail(f"{tag}{p.relative_to(ROOT)} is missing. Run prepare_data.py and train.py first.")

    prices = pd.read_csv(prices_path, parse_dates=["date"]).set_index("date")
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    fc = pd.read_csv(forecast_path, parse_dates=["date"])

    if summary.get("commodity", config.COMMODITY) != config.COMMODITY:
        fail(f"{tag}summary.json was trained for {summary['commodity']}, not {config.COMMODITY}.")
    last_month = prices.index.max().strftime("%Y-%m")
    if last_month != summary["data_last_month"]:
        fail(f"{tag}prices.csv ends {last_month} but results were trained up to {summary['data_last_month']}. "
             "Re-run train.py after prepare_data.py.")
    if prices.isna().any().any():
        fail(f"{tag}prices.csv contains empty values. Fix the data before exporting.")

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
            fail(f"{tag}forecast.csv has no single selected model for {name}.")
        if selected["model"].iloc[0] != best["model"]:
            fail(f"{tag}forecast.csv model for {name} does not match summary.json.")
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
            fail(f"{tag}forecast month for {name} does not follow {last_month}.")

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
    return {"prices": prices_json, "forecasts": forecasts_json, "metrics": metrics_json,
            "months": len(prices), "places": list(prices.columns)}


def main():
    built = {}
    for key, meta in config.COMMODITIES.items():
        config.use_commodity(key)
        if key != config.DEFAULT_COMMODITY and not has_results():
            print(f"[{key}] skipped: no prepared prices or results yet.")
            continue
        built[key] = build(key)
        built[key]["meta"] = meta
    config.use_commodity(config.DEFAULT_COMMODITY)

    main_key = config.DEFAULT_COMMODITY
    last_months = {k: b["prices"]["last_month"] for k, b in built.items()}
    if len(set(last_months.values())) != 1:
        fail(f"The kinds of rice end in different months: {last_months}. Prepare and train them all again.")

    def section(part: str, fields: list) -> dict:
        out = {}
        for k, b in built.items():
            obj = {"label": b["meta"]["label"], "psa_name": b["meta"]["psa_name"]}
            obj.update({f: b[part][f] for f in fields})
            out[k] = obj
        return out

    # Top level stays regular-milled (what the current website reads); "commodities" holds every kind.
    prices_json = dict(built[main_key]["prices"])
    prices_json["default_commodity"] = main_key
    prices_json["commodities"] = section(
        "prices", ["commodity", "unit", "first_month", "last_month", "locations"])

    forecasts_json = dict(built[main_key]["forecasts"])
    forecasts_json["default_commodity"] = main_key
    forecasts_json["commodities"] = section(
        "forecasts", ["generated_at_utc", "data_last_month", "forecast_month", "interval", "locations"])

    metrics_json = dict(built[main_key]["metrics"])
    metrics_json["default_commodity"] = main_key
    metrics_json["commodities"] = section("metrics", ["generated_at_utc", "locations"])

    # Record the actual date and time these website files are exported.
    exported_at_utc = (
        datetime.now(timezone.utc)
        .isoformat(timespec="seconds")
        .replace("+00:00", "Z")
    )

    # Add export metadata to all three JSON files.
    for obj in (prices_json, forecasts_json, metrics_json):
        obj["exported_at_utc"] = exported_at_utc

        for commodity in obj["commodities"].values():
            commodity["exported_at_utc"] = exported_at_utc

    WEB_DATA.mkdir(parents=True, exist_ok=True)
    for name, obj in (("prices.json", prices_json),
                      ("forecasts.json", forecasts_json),
                      ("model_metrics.json", metrics_json)):
        (WEB_DATA / name).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote web/data/{name}")

    # SQL that brings the Supabase forecast table in line with the pipeline (regular-milled only, as before).
    # Rows for the other kinds of rice are added to Supabase in a later step.
    sql = ["-- Generated by scripts/export_web_data.py. Run in the Supabase SQL editor as the project owner.",
           "-- Changes only the forecast rows for the forecast month. Public users cannot run this."]
    for name, f in built[main_key]["forecasts"]["locations"].items():
        h = f["horizons"][0]
        sql.append(
            "update public.rice_price_forecasts set "
            f"previous_price = {f['previous_price']:.2f}, predicted_price = {h['forecast']:.2f}, "
            f"algorithm = '{f['selected_model']}', generated_at = now() "
            f"where location = '{name}' and forecast_month = '{h['date']}';")
    (config.RESULTS_DIR / "supabase_update.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    print("wrote results/supabase_update.sql")

    for k, b in built.items():
        print(f"Exported {k}: {b['months']} months for {', '.join(b['places'])}. "
              f"Last month: {b['prices']['last_month']}.")


if __name__ == "__main__":
    main()