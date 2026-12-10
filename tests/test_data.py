import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_fake_psa import write_long, write_wide  # noqa: E402
from ricecast import data  # noqa: E402


def test_long_layout_drops_annual_and_cebu_city(tmp_path):
    p = tmp_path / "a.csv"
    write_long(p)
    long = data.read_psa_csv(p)
    wide, rep = data.build_monthly_table(long)
    assert list(wide.columns) == ["Philippines", "Cebu"]
    assert rep.n_months == 106 and rep.passed
    assert wide["Philippines"].max() < 90          # the fake 'Annual' value 99 was excluded
    assert (wide["Cebu"] - wide["Philippines"]).abs().max() < 4   # Cebu, not Cebu City (+3)


def test_wide_layout(tmp_path):
    p = tmp_path / "w.csv"
    write_wide(p)
    wide, rep = data.build_monthly_table(data.read_psa_csv(p))
    assert rep.first_month == "2018-01" and rep.n_months == 106


def test_missing_month_raises_then_interpolates(tmp_path):
    p = tmp_path / "m.csv"
    write_long(p, drop=["2020-05"])
    long = data.read_psa_csv(p)
    with pytest.raises(data.DataError):
        data.build_monthly_table(long)
    wide, rep = data.build_monthly_table(long, interpolate=True)
    assert rep.imputed_months["Cebu"] == ["2020-05"]
    assert not wide.isna().any().any()


def test_unknown_geolocation_gives_helpful_error(tmp_path):
    p = tmp_path / "x.csv"
    write_long(p)
    txt = p.read_text().replace("Philippines", "Nation")
    p.write_text(txt)
    with pytest.raises(data.DataError) as e:
        data.read_psa_csv(p)
    assert "GEO_ALIASES" in str(e.value)
