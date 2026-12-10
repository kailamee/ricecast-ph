"""Step 2. Backtest every model and save forecasts to results/.

Usage:  python scripts/train.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ricecast import data  # noqa: E402
from ricecast.forecast import run_all  # noqa: E402

if __name__ == "__main__":
    prices = data.load_prices()
    run_all(prices)
    print("Done. Results are in the results/ folder.")
