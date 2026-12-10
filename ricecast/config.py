"""Central settings. Change values here, not inside the other modules."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
RESULTS_DIR = ROOT / "results"

PRICES_FILE = PROCESSED_DIR / "prices.csv"
QUALITY_FILE = PROCESSED_DIR / "data_quality.json"

# Series names used everywhere in the app.
SERIES = ["Philippines", "Cebu"]

# How the PSA geolocation labels are matched (after removing dots, spaces, case).
GEO_ALIASES = {
    "Philippines": ["philippines"],
    "Cebu": ["cebu"],
}

SOURCE_NAME = "Philippine Statistics Authority (PSA) OpenSTAT"
SOURCE_TABLE = ("Cereals: Retail Prices of Agricultural Commodities by "
                "Geolocation, Commodity, Year and Period (2018-based series)")
SOURCE_URL = "https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__2M__2018NEW/?tablelist=true"
COMMODITY = "Rice, Regular-Milled, 1 KG"
UNIT = "PHP per kg"

# Backtesting
MIN_TRAIN_MONTHS = 36      # first forecast origin uses at least 3 years of data
MAX_HORIZON = 3            # forecast 1, 2 and 3 months ahead
INTERVAL_LEVEL = 0.80      # prediction interval (10th to 90th percentile of past errors)
RANDOM_STATE = 42

# Trend labels (3-month percentage change)
TREND_WINDOW = 3
TREND_THRESHOLD_PCT = 1.0  # more than +1% = Increasing, less than -1% = Decreasing
