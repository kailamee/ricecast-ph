"""Read DA-7 Weekly Price Watch posters (images) and turn the rice prices into CSV rows.

Why: DA-7 posts its per-market rice prices only as pictures on Facebook. This script reads
the pictures with OCR (Tesseract), so nobody has to type the numbers by hand.
A person must still CHECK the result against the posters before it goes on the website.

Setup (once, on Windows):
    1. Install Tesseract OCR: https://github.com/UB-Mannheim/tesseract/wiki (keep the default folder)
    2. .\\.venv\\Scripts\\python.exe -m pip install pytesseract pillow

Every week:
    1. Save each market's Price Watch poster (right-click > Save image, or a clear screenshot)
       into a folder, e.g. data\\price_watch\\2026-12-11\\
    2. .\\.venv\\Scripts\\python.exe scripts\\read_price_watch.py data\\price_watch\\2026-12-11
       -> prints what it read and writes data\\price_watch_draft.csv
    3. Compare the printed table with the posters. Fix any wrong number in price_watch_draft.csv.
    4. .\\.venv\\Scripts\\python.exe scripts\\read_price_watch.py data\\price_watch\\2026-12-11 --add
       -> adds the rows to data\\cebu_markets.csv
    5. .\\.venv\\Scripts\\python.exe scripts\\update_cebu_markets.py   (checks everything, updates the website file)

Markets outside Cebu (e.g. Cogon and Dao in Tagbilaran, Bohol) are skipped.
"""
from __future__ import annotations

import argparse
import csv
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DRAFT = ROOT / "data" / "price_watch_draft.csv"
MARKETS_CSV = ROOT / "data" / "cebu_markets.csv"
COLUMNS = ["date", "market", "city", "kind", "origin", "low", "average", "high", "source_url"]
SOURCE = "https://www.facebook.com/DA7centralvisayas"

# Market name on the poster -> (name used on the website, city). Checked in this order.
CEBU_MARKETS = [
    ("BASAK MANDAUE", "Basak Mandaue Public Market", "Mandaue City"),
    ("MANDAUE", "Mandaue Public Market", "Mandaue City"),
    ("CARBON", "Carbon Public Market", "Cebu City"),
    ("LAHUG", "Lahug Public Market", "Cebu City"),
    ("PASIL", "Pasil Public Market", "Cebu City"),
    ("LAPU", "Lapu-Lapu Public Market", "Lapu-Lapu City"),
    ("TABUNOK", "Tabunok Public Market", "Talisay City"),
]
NOT_CEBU = {"COGON": "Tagbilaran City, Bohol", "DAO": "Tagbilaran City, Bohol"}
# Row label on the poster -> kind used on the website. Basmati, Glutinous and Japonica are not used.
KINDS = [("OTHER SPECIAL", "special"), ("PREMIUM", "premium"), ("REGULAR", "regular"), ("WELL MILLED", "well-milled")]
MONTHS = {m: i for i, m in enumerate(["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY",
                                      "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"], start=1)}


def number(tok: str) -> float | None:
    """'54.60' -> 54.6; '5460' (OCR lost the dot) -> 54.6; '54,60' -> 54.6."""
    tok = tok.replace(",", ".").strip(".")
    if re.fullmatch(r"\d{2,3}\.\d{2}", tok):
        return float(tok)
    if re.fullmatch(r"\d{4,5}", tok):
        return float(tok[:-2] + "." + tok[-2:])
    return None


def header(text: str) -> tuple[date | None, str]:
    """Find 'DECEMBER 7-11, 2026 - CARBON PUBLIC MARKET' -> (2026-12-11, 'CARBON PUBLIC MARKET')."""
    up = text.upper()
    m = re.search(r"(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+"
                  r"(\d{1,2})\s*[-–]\s*(\d{1,2}),?\s*(\d{4})\s*[-–]\s*([A-Z][A-Z .\-]+MARKET)", up)
    if not m:
        return None, ""
    end = date(int(m.group(4)), MONTHS[m.group(1)], int(m.group(3)))
    return end, re.sub(r"\s+", " ", m.group(5)).strip()


def parse_table(text: str) -> list[dict]:
    """Rice rows from the left table. The first rice block is IMPORTED, the second is LOCAL."""
    rows, origin, headers, seen = [], "imported", 0, set()
    for line in text.upper().splitlines():
        if "LOW" in line and "HIGH" in line:
            headers += 1
            origin = "imported" if headers <= 1 else "local"
            continue
        if "LOCAL" in line and "RICE" in line:
            origin = "local"
            continue
        if "CORN" in line or "POULTRY" in line:
            break
        label = re.sub(r"[^A-Z ]", " ", line)
        kind = next((k for key, k in KINDS if key in re.sub(r"\s+", " ", label)), None)
        if not kind:
            if origin == "imported" and seen and re.search(r"BASMATI|GLUTINOUS", label):
                origin = "local"  # a second list of rice kinds starts: this is the LOCAL block
            continue
        if origin == "imported" and kind in seen:
            origin = "local"      # the same kind again means we are in the LOCAL block
        if origin == "imported":
            seen.add(kind)
        nums = [n for n in (number(t) for t in re.findall(r"[\d.,]+", line)) if n is not None and 15 <= n <= 150]
        if len(nums) < 3:
            continue  # "-" means not available that week
        low, high, avg = nums[-4:-1] if len(nums) >= 4 else nums[-3:]
        rows.append({"kind": kind, "origin": origin, "low": low, "average": avg, "high": high,
                     # A range wider than 40% of the low price is unusual: often a misread digit.
                     "ok": low <= avg <= high and high <= low * 1.4})
    return rows


def read_image(path: Path) -> tuple[date | None, str, list[dict]]:
    import pytesseract
    from PIL import Image

    im = Image.open(path).convert("L")
    w, h = im.size
    big = im.resize((w * 2, h * 2))
    when, market = header(pytesseract.image_to_string(big, config="--psm 3"))
    # If the title was missed, read only the green title strip (top part of the poster), larger.
    for a, b in ((0.2, 0.45), (0.1, 0.5), (0.15, 0.35)):
        if when and market:
            break
        band = im.crop((0, int(h * a), w, int(h * b)))
        when, market = header(pytesseract.image_to_string(band.resize((band.width * 3, band.height * 3)), config="--psm 6"))
    # The rice table is on the left; find where the right-hand table ("FISH PRODUCTS") starts.
    data = pytesseract.image_to_data(big, output_type=pytesseract.Output.DICT)
    cut = next((data["left"][i] for i, t in enumerate(data["text"]) if t.upper().startswith("FISH")), int(w * 2 * 0.5))
    top = next((data["top"][i] for i, t in enumerate(data["text"]) if t.upper().startswith("IMPORTED")), 0)
    left = big.crop((0, max(0, top - 10), max(cut - 10, int(w * 0.6)), h * 2))
    left = left.resize((left.width * 2, left.height * 2))
    return when, market, parse_table(pytesseract.image_to_string(left, config="--psm 6"))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folder", type=Path, help="folder with the poster images (.png/.jpg)")
    ap.add_argument("--add", action="store_true", help="add the checked draft rows to data/cebu_markets.csv")
    args = ap.parse_args()

    if args.add:
        if not DRAFT.exists():
            print("No draft yet. Run without --add first.")
            return 1
        with DRAFT.open(encoding="utf-8", newline="") as fh:
            new = list(csv.DictReader(fh))
        with MARKETS_CSV.open("a", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=COLUMNS, lineterminator="\r\n")
            for r in new:
                w.writerow({k: r[k] for k in COLUMNS})
        print(f"Added {len(new)} rows to {MARKETS_CSV.relative_to(ROOT)}. Now run scripts/update_cebu_markets.py")
        return 0

    try:
        import pytesseract  # noqa: F401
    except ImportError:
        print("pytesseract is not installed. See the setup steps at the top of this file.")
        return 1

    images = sorted(p for p in args.folder.iterdir() if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
    if not images:
        print(f"No .png or .jpg files in {args.folder}")
        return 1

    out, problems = [], 0
    for img in images:
        when, market, rows = read_image(img)
        key = next(((name, city) for k, name, city in CEBU_MARKETS if k in market), None)
        skip = next((place for k, place in NOT_CEBU.items() if market.startswith(k)), None)
        print(f"\n{img.name}: {market or 'market name not found'} | week ending {when or 'date not found'}")
        if skip:
            print(f"  skipped: not in Cebu ({skip})")
            continue
        if not key or not when:
            print("  CHECK: could not read the market name or date. Add this poster by hand.")
            problems += 1
            continue
        for r in rows:
            flag = "" if r["ok"] else "   <-- CHECK this row on the poster (numbers look wrong)"
            problems += 0 if r["ok"] else 1
            print(f"  {r['origin']:8} {r['kind']:12} low {r['low']:6.2f}  avg {r['average']:6.2f}  high {r['high']:6.2f}{flag}")
            out.append({"date": when.isoformat(), "market": key[0], "city": key[1], "kind": r["kind"],
                        "origin": r["origin"], "low": f"{r['low']:.2f}", "average": f"{r['average']:.2f}",
                        "high": f"{r['high']:.2f}", "source_url": SOURCE})

    with DRAFT.open("w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNS, lineterminator="\r\n")
        w.writeheader()
        w.writerows(out)
    print(f"\nWrote {len(out)} rows to {DRAFT.relative_to(ROOT)}. {problems} thing(s) to check.")
    print("Compare with the posters, fix any mistake in the draft, then run again with --add.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
