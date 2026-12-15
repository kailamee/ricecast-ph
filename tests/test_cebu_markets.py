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
