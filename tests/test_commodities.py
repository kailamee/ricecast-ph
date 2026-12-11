"""Checks for the three kinds of rice (regular-milled, well-milled, special)."""
import json
import sys
from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_fake_psa import fake_prices, MONTHS  # noqa: E402
from ricecast import config, data  # noqa: E402

WEB_DATA = ROOT / "web" / "data"


@pytest.fixture(autouse=True)
def back_to_regular():
    yield
    config.use_commodity(config.DEFAULT_COMMODITY)


def write_three_kinds(path):
    """TEST FIXTURE ONLY: invented prices. Each kind is shifted so the test can tell them apart."""
    ph, cebu = fake_prices()
    shift = {"RICE, REGULAR-MILLED, 1 KG": 0, "RICE, WELL-MILLED, 1 KG": 100, "RICE, SPECIAL, 1 KG": 200}
    cols = [f"{d.year} {MONTHS[d.month - 1]}" for d in ph.index] + ["2026 Annual"]
    rows = []
    for commodity, add in shift.items():
        for label, s in (("Philippines", ph), ("....Cebu", cebu)):
            rows.append([label, commodity] + list((s + add).round(2).values) + [999])
    pd.DataFrame(rows, columns=["Geolocation", "Commodity"] + cols).to_csv(path, index=False, sep=";")


def test_each_kind_reads_only_its_own_rows(tmp_path):
    p = tmp_path / "three.csv"
    write_three_kinds(p)
    levels = {}
    for key in config.COMMODITIES:
        config.use_commodity(key)
        wide, rep = data.build_monthly_table(data.read_psa_csv(p))
        assert list(wide.columns) == ["Philippines", "Cebu"]
        assert rep.commodity == config.COMMODITIES[key]["name"]
        assert wide["Philippines"].max() < 900              # the Annual column was left out
        levels[key] = wide["Philippines"].mean()
    assert levels["regular"] < 100 < levels["well-milled"] < 200 < levels["special"]


def test_regular_keeps_original_folders_and_others_get_subfolders():
    config.use_commodity("regular")
    assert config.PRICES_FILE == config.BASE_PROCESSED_DIR / "prices.csv"
    assert config.RESULTS_DIR == config.BASE_RESULTS_DIR
    config.use_commodity("special")
    assert config.PRICES_FILE == config.BASE_PROCESSED_DIR / "special" / "prices.csv"
    assert config.RESULTS_DIR == config.BASE_RESULTS_DIR / "special"


def test_missing_kind_gives_helpful_error(tmp_path):
    p = tmp_path / "w.csv"
    ph, _ = fake_prices()
    cols = [f"{d.year} {MONTHS[d.month - 1]}" for d in ph.index]
    pd.DataFrame([["Philippines", "RICE, REGULAR-MILLED, 1 KG"] + list(ph.values)],
                 columns=["Geolocation", "Commodity"] + cols).to_csv(p, index=False)
    config.use_commodity("special")
    with pytest.raises(data.DataError) as e:
        data.read_psa_csv(p)
    assert "Special" in str(e.value)


def _load(name):
    p = WEB_DATA / name
    if not p.exists():
        pytest.skip(f"web/data/{name} not exported yet")
    return json.loads(p.read_text(encoding="utf-8"))


def test_regular_results_are_unchanged():
    """The verified regular-milled results must not move when other kinds are added."""
    fc = _load("forecasts.json")
    ph, cebu = fc["locations"]["Philippines"], fc["locations"]["Cebu"]
    assert ph["selected_model"] == "Random Forest Regression"
    assert ph["horizons"][0]["forecast"] == 49.87
    assert cebu["selected_model"] == "Naive (last price)"
    assert cebu["horizons"][0]["forecast"] == 49.37


def test_commodities_section_matches_top_level():
    for name in ("prices.json", "forecasts.json", "model_metrics.json"):
        obj = _load(name)
        if "commodities" not in obj:
            pytest.skip("export has no commodities section yet")
        assert obj["default_commodity"] == "regular"
        assert obj["commodities"]["regular"]["locations"] == obj["locations"], name
        for key, c in obj["commodities"].items():
            assert c["label"] == config.COMMODITIES[key]["label"]
            assert set(c["locations"]) == {"Philippines", "Cebu"}, f"{name} {key}"


def test_every_kind_has_107_months():
    obj = _load("prices.json")
    for key, c in obj.get("commodities", {}).items():
        for place, rows in c["locations"].items():
            assert len(rows) == 107, f"{key} {place}"