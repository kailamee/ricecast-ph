"""Step 1. Turn the PSA CSV into a clean monthly table and a data-quality report, per kind of rice.

Usage:
    python scripts/prepare_data.py data/2M4ARN01.csv                        (every kind of rice)
    python scripts/prepare_data.py data/2M4ARN01.csv --commodity special    (one kind only)
    python scripts/prepare_data.py data/<file>.csv --interpolate            (only if months are missing)

Regular-milled is saved to data/processed/prices.csv (unchanged location).
Other kinds are saved to data/processed/<kind>/prices.csv.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ricecast import config, data  # noqa: E402


def prepare_one(key, a):
    config.use_commodity(key)
    long = data.read_psa_csv(a.csv)
    wide, rep = data.build_monthly_table(long, interpolate=a.interpolate, end=a.end)
    data.save_prepared(wide, rep)
    where = config.PRICES_FILE.relative_to(config.ROOT)
    print(f"\n[{key}] {config.COMMODITY}")
    print(f"Saved {len(wide)} months ({rep.first_month} to {rep.last_month}) for "
          f"{', '.join(wide.columns)} to {where}")
    if rep.large_jumps:
        print(f"Month-to-month changes above 15% (kept, review them): {rep.large_jumps}")
    print(wide.tail(3))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", help="PSA OpenSTAT CSV file")
    ap.add_argument("--commodity", default="all", choices=["all", *config.COMMODITIES],
                    help="which kind of rice to prepare (default: all)")
    ap.add_argument("--interpolate", action="store_true", help="fill gaps of up to 3 months")
    ap.add_argument("--end", default=None, help="last month to keep, e.g. 2026-09")
    a = ap.parse_args()

    keys = list(config.COMMODITIES) if a.commodity == "all" else [a.commodity]
    failed = []
    for key in keys:
        try:
            prepare_one(key, a)
        except data.DataError as e:
            print(f"\n[{key}] NOT PREPARED. DATA PROBLEM: {e}")
            failed.append(key)
    config.use_commodity(config.DEFAULT_COMMODITY)

    if config.DEFAULT_COMMODITY in failed or len(failed) == len(keys):
        sys.exit(1)
    if failed:
        print(f"\nPrepared all kinds except: {', '.join(failed)}")


if __name__ == "__main__":
    main()