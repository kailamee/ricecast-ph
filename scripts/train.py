"""Step 2. Backtest every model and save forecasts, per kind of rice.

Usage:
    python scripts/train.py                        (every kind that has prepared prices)
    python scripts/train.py --commodity special    (one kind only)

Regular-milled results go to results/. Other kinds go to results/<kind>/.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ricecast import config, data  # noqa: E402
from ricecast.forecast import run_all  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--commodity", default="all", choices=["all", *config.COMMODITIES],
                    help="which kind of rice to train (default: all that are prepared)")
    a = ap.parse_args()

    keys = list(config.COMMODITIES) if a.commodity == "all" else [a.commodity]
    done = []
    for key in keys:
        config.use_commodity(key)
        if not config.PRICES_FILE.exists():
            if a.commodity != "all":
                print(f"{config.PRICES_FILE} is missing. Run prepare_data.py first.")
                sys.exit(1)
            continue
        print(f"\n===== {config.COMMODITY} =====")
        run_all(data.load_prices())
        done.append(key)
    config.use_commodity(config.DEFAULT_COMMODITY)
    if not done:
        print("No prepared prices found. Run prepare_data.py first.")
        sys.exit(1)
    print(f"Done ({', '.join(done)}). Results are in the results/ folder.")


if __name__ == "__main__":
    main()