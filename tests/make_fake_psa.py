"""TEST FIXTURES ONLY. Generates invented prices in PSA-like layouts to test the code.
These numbers are NOT real and must never be used in the submitted project."""
import numpy as np
import pandas as pd

MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


def fake_prices(n_months=106, seed=1):
    rng = np.random.default_rng(seed)
    idx = pd.date_range("2018-01-01", periods=n_months, freq="MS")
    base = 40 + np.cumsum(rng.normal(0.05, 0.5, n_months))
    ph = pd.Series(base, idx).round(2)
    cebu = (ph + 1.5 + rng.normal(0, 0.4, n_months)).round(2)
    return ph, cebu


def write_long(path, with_annual=True, drop=None):
    ph, cebu = fake_prices()
    rows = []
    for label, s in (("Philippines", ph), ("......Cebu", cebu), ("......Cebu City", cebu + 3)):
        for d, v in s.items():
            if drop and label.endswith("Cebu") and d.strftime("%Y-%m") in drop:
                v = ".."
            rows.append((label, "Rice, Regular-Milled, 1 KG", d.year, MONTHS[d.month - 1], v))
    if with_annual:
        for y in range(2018, 2027):
            rows.append(("Philippines", "Rice, Regular-Milled, 1 KG", y, "Annual", 99.0))
    pd.DataFrame(rows, columns=["Geolocation", "Commodity", "Year", "Period", "Retail Price"]).to_csv(path, index=False)


def write_wide(path):
    ph, cebu = fake_prices()
    cols = [f"{d.year} {MONTHS[d.month-1]}" for d in ph.index]
    df = pd.DataFrame([["Philippines", "Rice, Regular-Milled, 1 KG"] + list(ph.values),
                       ["..Cebu", "Rice, Regular-Milled, 1 KG"] + list(cebu.values)],
                      columns=["Geolocation", "Commodity"] + cols)
    df.to_csv(path, index=False)
