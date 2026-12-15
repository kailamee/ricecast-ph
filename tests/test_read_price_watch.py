"""Checks for the text parsing in scripts/read_price_watch.py (no OCR needed)."""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import read_price_watch as r  # noqa: E402


def test_number_fixes_lost_decimal_point():
    assert r.number("54.60") == 54.6 and r.number("5460") == 54.6 and r.number("54,33") == 54.33
    assert r.number("-") is None


def test_header():
    when, market = r.header("WEEKLY\nDECEMBER 7-11, 2026 - CARBON PUBLIC MARKET\n")
    assert when == date(2026, 12, 11) and market == "CARBON PUBLIC MARKET"
    assert r.header("DECEMBER 7 - 11, 2026 - COGON PUBLIC MARKET")[1] == "COGON PUBLIC MARKET"


TABLE = """IMPORTED COMMERCIAL RICE LOW HIGH AVG. PREV.
Basmati - - - -
Other Special Rice, White 60.00 62.00 60.24 60.00
Premium, (5% Broken) 54.00 56.00 5532 56.00
Regular Well Milled, (20-40% bran steak) 50.00 52.00 50.40 50.00
Basmati - - - -
Glutinous 50.00 55.00 53.16 55.00
Premium, (5% Broken) 58.00 62.00 59.44 60.00
Well Milled, (1-19% bran steak) 50.00 55.00 51.90 52.00
Regular Well Milled, (20-40% bran steak) 47.00 90.00 50.40 50.00
CORN
"""


def test_table_imported_then_local():
    rows = r.parse_table(TABLE)
    got = [(x["origin"], x["kind"], x["average"]) for x in rows]
    assert got == [("imported", "special", 60.24), ("imported", "premium", 55.32), ("imported", "regular", 50.4),
                   ("local", "premium", 59.44), ("local", "well-milled", 51.9), ("local", "regular", 50.4)]
    assert rows[-1]["ok"] is False  # 47 -> 90 is flagged for checking
