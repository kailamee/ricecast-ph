"""Update the "Where to Buy Cheaper in Cebu" page.

Where the prices come from
    DA-7 (Department of Agriculture, Central Visayas) checks rice prices in Cebu public markets
    and posts a "Weekly Price Watch" for each market on its official Facebook page. Copy the newest
    posts into data/cebu_markets.csv (one row per market, kind of rice and origin), then run:

        .\\.venv\\Scripts\\python.exe scripts\\update_cebu_markets.py

    The script checks every row and writes web/data/cebu_markets.json for the website.

The website hides prices older than 30 days and warns when they are older than 7 days,
so update at least once a week.

data/cebu_markets.csv columns
    date        YYYY-MM-DD, the last day of the Price Watch week (e.g. Dec 7-11 -> 2026-12-11)
    market      e.g. Carbon Public Market
    city        e.g. Cebu City
    kind        regular ("Regular Well Milled, 20-40% bran streak"), well-milled ("Well Milled, 1-19%"),
                premium ("Premium, 5% broken") or special ("Other Special Rice, White")
    origin      local or imported (leave empty if the post does not say)
    low         the LOW column (PHP per kg, may be empty)
    average     the AVG. column (PHP per kg, required)
    high        the HIGH column (PHP per kg, may be empty)
    source_url  link to the DA-7 post you copied from

"""
from __future__ import annotations

import csv
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARKETS_CSV = ROOT / "data" / "cebu_markets.csv"
OUT_JSON = ROOT / "web" / "data" / "cebu_markets.json"

KINDS = ("regular", "well-milled", "premium", "special")
ORIGINS = ("", "local", "imported")
MARKET_COLS = ["date", "market", "city", "kind", "origin", "low", "average", "high", "source_url"]
MIN_PRICE, MAX_PRICE = 15.0, 150.0   # anything outside this is almost surely a typo
FRESH_DAYS, MAX_DAYS = 7, 30          # same rules the website uses


def _price(text: str, label: str, line: int, required: bool) -> float | None:
    text = (text or "").strip().replace("₱", "").replace("P", "").replace(",", "")
    if not text:
        if required:
            raise ValueError(f"line {line}: '{label}' is required")
        return None
    try:
        value = float(text)
    except ValueError:
        raise ValueError(f"line {line}: '{label}' must be a number, got '{text}'") from None
    if not MIN_PRICE <= value <= MAX_PRICE:
        raise ValueError(f"line {line}: '{label}' = {value} is outside {MIN_PRICE:.0f}-{MAX_PRICE:.0f} per kg (typo?)")
    return round(value, 2)


def _date(text: str, line: int, today: date) -> date:
    try:
        d = datetime.strptime((text or "").strip(), "%Y-%m-%d").date()
    except ValueError:
        raise ValueError(f"line {line}: date must look like 2026-12-15, got '{text}'") from None
    if d > today:
        raise ValueError(f"line {line}: date {d} is in the future")
    return d


def _read(path: Path, columns: list[str]) -> list[tuple[int, dict]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        missing = [c for c in columns if c not in (reader.fieldnames or [])]
        if missing:
            raise ValueError(f"{path.name}: missing column(s): {', '.join(missing)}")
        return [(i, row) for i, row in enumerate(reader, start=2)
                if any((v or "").strip() for v in row.values())]


def load_markets(path: Path = MARKETS_CSV, today: date | None = None) -> list[dict]:
    today = today or date.today()
    rows, seen = [], set()
    for line, r in _read(path, MARKET_COLS):
        kind = (r["kind"] or "").strip().lower()
        origin = (r["origin"] or "").strip().lower()
        market = (r["market"] or "").strip()
        if not market:
            raise ValueError(f"line {line}: 'market' is required")
        if kind not in KINDS:
            raise ValueError(f"line {line}: kind must be one of {', '.join(KINDS)}, got '{kind}'")
        if origin not in ORIGINS:
            raise ValueError(f"line {line}: origin must be local, imported or empty, got '{origin}'")
        d = _date(r["date"], line, today)
        low = _price(r["low"], "low", line, False)
        avg = _price(r["average"], "average", line, True)
        high = _price(r["high"], "high", line, False)
        if low is not None and low > avg:
            raise ValueError(f"line {line}: low ({low}) is higher than average ({avg})")
        if high is not None and high < avg:
            raise ValueError(f"line {line}: high ({high}) is lower than average ({avg})")
        key = (d, market.lower(), kind, origin)
        if key in seen:
            raise ValueError(f"line {line}: duplicate row for {market}, {kind} {origin} on {d}")
        seen.add(key)
        rows.append({"date": d.isoformat(), "market": market, "city": (r["city"] or "").strip(),
                     "kind": kind, "origin": origin, "low": low, "average": avg, "high": high,
                     "source_url": (r["source_url"] or "").strip()})
    return rows


def latest_only(rows: list[dict]) -> list[dict]:
    """Keep only the newest row for each market + kind + origin, so old copies never show."""
    best: dict[tuple, dict] = {}
    for r in rows:
        k = (r["market"].lower(), r["kind"], r["origin"])
        if k not in best or r["date"] > best[k]["date"]:
            best[k] = r
    return sorted(best.values(), key=lambda r: (r["market"], r["kind"], r["origin"]))


def build(today: date | None = None) -> dict:
    today = today or date.today()
    rows = latest_only(load_markets(today=today))
    dates = [r["date"] for r in rows]
    return {
        "about": "Rice prices in Cebu public markets from DA-7 Price Watch. Made by scripts/update_cebu_markets.py from data/cebu_markets.csv. Do not edit by hand.",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "latest_check": max(dates) if dates else None,
        "fresh_days": FRESH_DAYS,
        "max_days": MAX_DAYS,
        "source": {"name": "DA-7 Weekly Price Watch (Department of Agriculture, Central Visayas, official Facebook page)", "url": "https://www.facebook.com/DA7centralvisayas"},
        "rows": rows,
    }


def main() -> int:
    today = date.today()
    try:
        data = build(today)
    except ValueError as err:
        print(f"ERROR in the CSV: {err}\nNothing was changed. Fix the row and run again.")
        return 1
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    rows = data["rows"]
    print(f"Saved {OUT_JSON.relative_to(ROOT)}: {len(rows)} market prices.")
    if not rows:
        print("WARNING: no market prices yet. The page will say prices are not available.")
        return 0
    age = (today - date.fromisoformat(data["latest_check"])).days
    print(f"Newest check: {data['latest_check']} ({age} day(s) ago).")
    old = [r for r in rows if (today - date.fromisoformat(r["date"])).days > MAX_DAYS]
    if old:
        print(f"WARNING: {len(old)} price(s) are older than {MAX_DAYS} days and will be hidden on the website.")
    elif age > FRESH_DAYS:
        print(f"WARNING: the newest prices are older than {FRESH_DAYS} days. The website will show 'may be outdated'.")
    shown = [r for r in rows if (today - date.fromisoformat(r["date"])).days <= MAX_DAYS]
    print("\nCheapest average price per kind of rice (as the website will show it):")
    for kind in KINDS:
        k = [r for r in shown if r["kind"] == kind]
        if k:
            best = min(k, key=lambda r: r["average"])
            origin = f" ({best['origin']})" if best["origin"] else ""
            print(f"  {kind:12} PHP {best['average']:.2f}  {best['market']}, {best['city']}{origin}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
