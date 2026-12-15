"""Checks for scripts/update_cebu_markets.py (Where to Buy Cheaper in Cebu)."""
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import update_cebu_markets as u  # noqa: E402

HEADER = "date,market,city,kind,origin,low,average,high,source_url\n"
TODAY = date(2026, 12, 15)


def write(tmp_path, body):
    p = tmp_path / "m.csv"
    p.write_text(HEADER + body, encoding="utf-8")
    return p


def test_reads_good_rows(tmp_path):
    p = write(tmp_path, "2026-12-15,Carbon Public Market,Cebu City,regular,local,46,49,52,https://x\n")
    rows = u.load_markets(p, TODAY)
    assert rows[0]["average"] == 49.0 and rows[0]["kind"] == "regular"


@pytest.mark.parametrize("line, message", [
    ("2026-12-15,Carbon,Cebu City,brown,local,,49,,", "kind must be one of"),
    ("2026-12-15,Carbon,Cebu City,regular,local,50,49,,", "higher than average"),
    ("2026-12-15,Carbon,Cebu City,regular,local,,490,,", "outside"),
    ("2027-01-01,Carbon,Cebu City,regular,local,,49,,", "future"),
    ("15/12/2026,Carbon,Cebu City,regular,local,,49,,", "date must look like"),
    ("2026-12-15,Carbon,Cebu City,regular,local,,,,", "required"),
])
def test_rejects_bad_rows(tmp_path, line, message):
    with pytest.raises(ValueError, match=message):
        u.load_markets(write(tmp_path, line + "\n"), TODAY)


def test_keeps_only_newest_price_per_market(tmp_path):
    p = write(tmp_path,
              "2026-12-01,Carbon,Cebu City,regular,local,,47,,\n"
              "2026-12-15,Carbon,Cebu City,regular,local,,49,,\n")
    rows = u.latest_only(u.load_markets(p, TODAY))
    assert len(rows) == 1 and rows[0]["average"] == 49.0


def test_duplicate_row_is_an_error(tmp_path):
    p = write(tmp_path,
              "2026-12-15,Carbon,Cebu City,regular,local,,49,,\n"
              "2026-12-15,Carbon,Cebu City,regular,local,,48,,\n")
    with pytest.raises(ValueError, match="duplicate"):
        u.load_markets(p, TODAY)


def test_all_53_cebu_towns_have_coordinates_inside_cebu():
    towns = u.load_places(u.TOWNS_CSV, "name", ["type", "island"])
    names = {t["name"] for t in towns}
    assert len(towns) == 53 and len(names) == 53          # 44 municipalities + 6 cities + 3 HUCs
    assert {"Bantayan", "Cebu City", "Mandaue City", "Lapu-Lapu City", "Santander", "Daanbantayan"} <= names


def test_every_market_with_prices_has_a_location():
    # Exact pins from cebu_market_locations.csv, or the town center when a market has no pin.
    located = {m["name"] for m in u.build(TODAY)["market_locations"]}
    priced = {r["market"] for r in u.load_markets(u.MARKETS_CSV, TODAY)}
    assert priced <= located, f"missing location for: {priced - located}"


def test_place_outside_cebu_is_rejected(tmp_path):
    p = tmp_path / "t.csv"
    p.write_text("name,type,island,lat,lon\nManila,city,,14.60,120.98\n", encoding="utf-8")
    with pytest.raises(ValueError, match="outside Cebu"):
        u.load_places(p, "name", ["type", "island"])


def test_new_town_market_uses_town_center(tmp_path, monkeypatch):
    """A market from a new town needs only price rows; its town center is used for distance."""
    import csv
    import shutil
    m = tmp_path / "m.csv"
    shutil.copy(u.MARKETS_CSV, m)
    with m.open("a", newline="", encoding="utf-8") as fh:
        csv.writer(fh, lineterminator="\r\n").writerow(
            ["2026-12-11", "Bogo Public Market", "Bogo City", "regular", "local", "45", "46", "48", "https://example.org"])
    orig = u.load_markets
    monkeypatch.setattr(u, "load_markets", lambda today=None: orig(m, today))
    loc = [x for x in u.build(TODAY)["market_locations"] if x["name"] == "Bogo Public Market"]
    assert loc and loc[0]["barangay"] == "(town center)" and round(loc[0]["lat"], 3) == 11.053


def test_source_name_defaults_to_da7_and_keeps_town_sources():
    rows = u.load_markets(today=TODAY)
    names = {r["market"]: r["source_name"] for r in rows}
    assert names["Carbon Public Market"] == "DA-7 Weekly Price Watch"
    assert names["Tambongon Public Market"].startswith("Bigasan Hub San Remigio")


def test_kind_any_is_allowed_for_sources_without_a_kind():
    rows = u.load_markets(today=TODAY)
    bogo = [r for r in rows if r["city"] == "Bogo City"]
    assert bogo and all(r["kind"] == "any" for r in bogo)
    assert "not official" in bogo[0]["source_name"]
