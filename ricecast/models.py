"""Forecasting models. Every model has the same interface:

    model.fit(history)            history = pandas Series of monthly prices (MS index)
    model.forecast(history, h)    returns numpy array with h future values

The ML models predict the *change* from last month (not the price itself) and are
applied recursively for horizons above 1. This keeps Random Forest from being stuck
inside the price range it saw during training.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression

from . import config


# ----------------------------------------------------------------------------
# simple baselines
# ----------------------------------------------------------------------------
class Naive:
    name = "Naive (last price)"
    kind = "Baseline"

    def fit(self, history):
        return self

    def forecast(self, history, h):
        return np.repeat(float(history.iloc[-1]), h)


class NaiveDrift:
    name = "Naive with drift"
    kind = "Baseline"

    def fit(self, history):
        return self

    def forecast(self, history, h):
        n = len(history)
        slope = (float(history.iloc[-1]) - float(history.iloc[0])) / max(n - 1, 1)
        return float(history.iloc[-1]) + slope * np.arange(1, h + 1)


class SeasonalNaive:
    name = "Seasonal naive (same month last year)"
    kind = "Baseline"

    def fit(self, history):
        return self

    def forecast(self, history, h):
        vals = history.to_numpy(dtype=float)
        if len(vals) < 12:
            return np.repeat(vals[-1], h)
        return np.array([vals[-12 + ((k) % 12)] for k in range(h)])


# ----------------------------------------------------------------------------
# damped-trend exponential smoothing (Holt), written with scipy so it has no extra dependency
# ----------------------------------------------------------------------------
class DampedHolt:
    name = "Exponential smoothing (damped trend)"
    kind = "Statistical"

    def __init__(self):
        self.alpha = self.beta = 0.5
        self.phi = 0.9

    @staticmethod
    def _run(y, alpha, beta, phi):
        level, trend = y[0], y[1] - y[0] if len(y) > 1 else 0.0
        sse = 0.0
        for t in range(1, len(y)):
            pred = level + phi * trend
            err = y[t] - pred
            sse += err * err
            new_level = pred + alpha * err
            trend = phi * trend + alpha * beta * err
            level = new_level
        return sse, level, trend

    def fit(self, history):
        y = history.to_numpy(dtype=float)
        best = None
        for x0 in ([0.6, 0.2, 0.9], [0.3, 0.1, 0.8]):
            res = minimize(lambda p: self._run(y, *p)[0], x0,
                           bounds=[(0.01, 0.99), (0.01, 0.99), (0.8, 0.98)], method="L-BFGS-B")
            if best is None or res.fun < best.fun:
                best = res
        self.alpha, self.beta, self.phi = best.x
        return self

    def forecast(self, history, h):
        y = history.to_numpy(dtype=float)
        _, level, trend = self._run(y, self.alpha, self.beta, self.phi)
        damp = np.cumsum([self.phi ** k for k in range(1, h + 1)])
        return level + damp * trend


# ----------------------------------------------------------------------------
# machine learning models (supervised regression)
# ----------------------------------------------------------------------------
FEATURE_NAMES = ["change_1m", "change_2m", "change_3m", "momentum_3m", "momentum_6m",
                 "month_sin", "month_cos"]


def make_features(y: np.ndarray, month: int, t: int) -> list[float]:
    """Features for predicting y[t] using ONLY values before t (no leakage)."""
    return [
        y[t - 1] - y[t - 2],
        y[t - 2] - y[t - 3],
        y[t - 3] - y[t - 4],
        y[t - 1] - y[t - 4],
        y[t - 1] - y[t - 7],
        np.sin(2 * np.pi * month / 12),
        np.cos(2 * np.pi * month / 12),
    ]


def build_training_set(history: pd.Series):
    y = history.to_numpy(dtype=float)
    months = history.index.month.to_numpy()
    X, target = [], []
    for t in range(7, len(y)):
        X.append(make_features(y, months[t], t))
        target.append(y[t] - y[t - 1])
    return np.array(X), np.array(target)


class _ChangeRegressor:
    kind = "Machine learning"
    name = "ML"

    def _make(self):
        raise NotImplementedError

    def fit(self, history):
        X, target = build_training_set(history)
        self.model = self._make().fit(X, target)
        return self

    def forecast(self, history, h):
        y = list(history.to_numpy(dtype=float))
        idx = history.index
        out = []
        for step in range(1, h + 1):
            nxt = idx[-1] + pd.DateOffset(months=step)
            arr = np.array(y)
            t = len(arr)
            feats = make_features(np.append(arr, 0.0), nxt.month, t)
            delta = float(self.model.predict(np.array([feats]))[0])
            y.append(arr[-1] + delta)
            out.append(y[-1])
        return np.array(out)


class LinearRegressionModel(_ChangeRegressor):
    name = "Linear Regression"

    def _make(self):
        return LinearRegression()

# ----------------------------------------------------------------------------
#           RANDOM FOREST REGRESSOR (Created
# ----------------------------------------------------------------------------
class RandomForestModel(_ChangeRegressor):
    name = "Random Forest Regression"

    def _make(self):
        return RandomForestRegressor(n_estimators=300, min_samples_leaf=3, max_features=0.6,
                                     random_state=config.RANDOM_STATE, n_jobs=1)


def all_models():
    return [Naive(), NaiveDrift(), SeasonalNaive(), DampedHolt(),
            LinearRegressionModel(), RandomForestModel()]


def model_by_name(name: str):
    for m in all_models():
        if m.name == name:
            return m
    raise KeyError(name)
