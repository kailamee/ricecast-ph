"""Descriptive analysis used by the dashboard and trend pages."""
from __future__ import annotations

import numpy as np
import pandas as pd

from . import config


def pct_change_between(series: pd.Series, start, end) -> float:
    a, b = float(series.loc[pd.Timestamp(start)]), float(series.loc[pd.Timestamp(end)])
    return (b / a - 1) * 100


def trend_label(series: pd.Series, window: int = config.TREND_WINDOW,
                threshold: float = config.TREND_THRESHOLD_PCT) -> tuple[str, float]:
    """Label the latest movement from the % change over the last `window` months."""
    if len(series) <= window:
        return "Not enough data", float("nan")
    change = (series.iloc[-1] / series.iloc[-1 - window] - 1) * 100
    if change > threshold:
        return "Increasing", change
    if change < -threshold:
        return "Decreasing", change
    return "Relatively stable", change


def summary(series: pd.Series) -> dict:
    last = float(series.iloc[-1])
    prev = float(series.iloc[-2])
    yoy = float(series.iloc[-13]) if len(series) > 12 else float("nan")
    label, chg = trend_label(series)
    return {
        "latest_date": series.index[-1], "latest": last,
        "mom_pct": (last / prev - 1) * 100,
        "yoy_pct": (last / yoy - 1) * 100 if not np.isnan(yoy) else float("nan"),
        "max": float(series.max()), "max_date": series.idxmax(),
        "min": float(series.min()), "min_date": series.idxmin(),
        "trend": label, "trend_change_pct": chg,
    }


def yearly_table(series: pd.Series) -> pd.DataFrame:
    g = series.groupby(series.index.year)
    out = pd.DataFrame({"average": g.mean(), "lowest": g.min(), "highest": g.max(), "months": g.count()})
    out["change_vs_prev_year_%"] = out["average"].pct_change() * 100
    return out.round(2)


def month_profile(series: pd.Series) -> pd.Series:
    """Average price gap from each year's mean, by calendar month (seasonality hint)."""
    gap = series - series.groupby(series.index.year).transform("mean")
    return gap.groupby(gap.index.month).mean()


def gap_table(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame({"Philippines": df["Philippines"], "Cebu": df["Cebu"]})
    out["gap_php"] = out["Cebu"] - out["Philippines"]
    out["gap_pct"] = out["gap_php"] / out["Philippines"] * 100
    return out


def correlation_of_changes(df: pd.DataFrame) -> float:
    ch = df[["Philippines", "Cebu"]].pct_change().dropna()
    return float(ch["Philippines"].corr(ch["Cebu"]))
