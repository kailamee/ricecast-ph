import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_fake_psa import fake_prices  # noqa: E402
from ricecast import analysis  # noqa: E402
from ricecast.evaluate import backtest, metrics_table, pick_best, interval_offsets  # noqa: E402
from ricecast.models import all_models, build_training_set  # noqa: E402


def test_every_model_forecasts_three_values():
    s, _ = fake_prices()
    for m in all_models():
        m.fit(s.iloc[:80])
        out = m.forecast(s.iloc[:80], 3)
        assert len(out) == 3 and np.isfinite(out).all(), m.name


def test_no_leakage_in_training_set():
    s, _ = fake_prices()
    X1, y1 = build_training_set(s.iloc[:60])
    s2 = s.copy()
    s2.iloc[60:] = 999.0      # change the future
    X2, y2 = build_training_set(s2.iloc[:60])
    assert np.allclose(X1, X2) and np.allclose(y1, y2)


def test_backtest_uses_only_past_and_reports_metrics():
    s, _ = fake_prices(n_months=60)
    bt = backtest(s, min_train=36, max_h=3)
    assert (bt["origin"] < bt["date"]).all()
    t = metrics_table(bt, 1)
    assert {"MAE", "RMSE", "RMSE_vs_naive"} <= set(t.columns)
    best = pick_best(bt)
    assert best["model"] in set(bt["model"])
    off = interval_offsets(bt, best["model"])
    assert off[1][0] < off[1][1]


def test_trend_label():
    idx = pd.date_range("2024-01-01", periods=12, freq="MS")
    up = pd.Series(np.linspace(40, 44, 12), idx)
    flat = pd.Series(np.full(12, 40.0), idx)
    assert analysis.trend_label(up)[0] == "Increasing"
    assert analysis.trend_label(flat)[0] == "Relatively stable"
