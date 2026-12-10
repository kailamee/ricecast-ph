"""Rolling-origin (walk-forward) backtesting.

At every forecast origin the models are trained ONLY on months before the origin, then asked to
predict the next 1 to 3 months that were not used for training. This is the time-series version
of a train/test split and it never shuffles the data.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd

from . import config
from .models import all_models


def backtest(series: pd.Series, min_train: int = config.MIN_TRAIN_MONTHS,
             max_h: int = config.MAX_HORIZON) -> pd.DataFrame:
    """Return one row per (model, origin, horizon) with actual and predicted values."""
    series = series.astype(float)
    rows = []
    n = len(series)
    for origin in range(min_train, n - 1):
        history = series.iloc[:origin]
        horizon = min(max_h, n - origin)
        for model in all_models():
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                model.fit(history)
                pred = model.forecast(history, horizon)
            for h in range(1, horizon + 1):
                target_date = series.index[origin + h - 1]
                rows.append({
                    "model": model.name, "kind": model.kind,
                    "origin": history.index[-1], "horizon": h,
                    "date": target_date,
                    "actual": series.iloc[origin + h - 1],
                    "predicted": float(pred[h - 1]),
                })
    out = pd.DataFrame(rows)
    out["error"] = out["actual"] - out["predicted"]
    return out


def metrics_table(bt: pd.DataFrame, horizon: int = 1, last_n_months: int | None = None) -> pd.DataFrame:
    """MAE, RMSE, MAPE per model, plus RMSE compared with the naive baseline."""
    d = bt[bt["horizon"] == horizon]
    if last_n_months:
        cutoff = d["date"].sort_values().unique()[-last_n_months]
        d = d[d["date"] >= cutoff]
    g = d.groupby(["model", "kind"])
    res = g.apply(lambda x: pd.Series({
        "MAE": np.mean(np.abs(x["error"])),
        "RMSE": np.sqrt(np.mean(x["error"] ** 2)),
        "MAPE_%": np.mean(np.abs(x["error"] / x["actual"])) * 100,
        "n_tests": len(x),
    }), include_groups=False).reset_index()
    naive_rmse = res.loc[res["model"].str.startswith("Naive (last"), "RMSE"].iloc[0]
    res["RMSE_vs_naive"] = res["RMSE"] / naive_rmse
    return res.sort_values("RMSE").reset_index(drop=True)


def pick_best(bt: pd.DataFrame) -> dict:
    """Choose the model with the lowest 1-month RMSE and say honestly whether it beats naive."""
    t = metrics_table(bt, horizon=1)
    best = t.iloc[0]
    naive = t[t["model"].str.startswith("Naive (last")].iloc[0]
    improvement = (1 - best["RMSE"] / naive["RMSE"]) * 100
    return {
        "model": best["model"], "RMSE": float(best["RMSE"]), "MAE": float(best["MAE"]),
        "naive_RMSE": float(naive["RMSE"]),
        "improvement_vs_naive_pct": float(improvement),
        "beats_naive": bool(best["model"] != naive["model"] and improvement >= 2.0),
    }


def interval_offsets(bt: pd.DataFrame, model_name: str, level: float = config.INTERVAL_LEVEL) -> dict:
    """Empirical interval: lower/upper quantiles of past errors for each horizon."""
    lo_q, hi_q = (1 - level) / 2, 1 - (1 - level) / 2
    out = {}
    for h, grp in bt[bt["model"] == model_name].groupby("horizon"):
        out[int(h)] = (float(grp["error"].quantile(lo_q)), float(grp["error"].quantile(hi_q)))
    return out
