"""Step 1. Turn the PSA CSV into data/processed/prices.csv and a data-quality report.

Usage:
    python scripts/prepare_data.py data/raw/<your_psa_file>.csv
    python scripts/prepare_data.py data/raw/<file>.csv --interpolate   (only if months are missing)
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ricecast import data  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", help="PSA OpenSTAT CSV file")
    ap.add_argument("--interpolate", action="store_true", help="fill gaps of up to 3 months")
    ap.add_argument("--end", default=None, help="last month to keep, e.g. 2026-09")
    a = ap.parse_args()
    try:
        long = data.read_psa_csv(a.csv)
        wide, rep = data.build_monthly_table(long, interpolate=a.interpolate, end=a.end)
    except data.DataError as e:
        print("\nDATA PROBLEM:", e)
        sys.exit(1)
    data.save_prepared(wide, rep)
    print(rep.to_json())
    print(f"\nSaved {len(wide)} months ({rep.first_month} to {rep.last_month}) to data/processed/prices.csv")
    print(wide.tail(6))


if __name__ == "__main__":
    main()
