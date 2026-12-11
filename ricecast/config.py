"""Central settings. Change values here, not inside the other modules."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
RESULTS_DIR = ROOT / "results"

PRICES_FILE = PROCESSED_DIR / "prices.csv"
QUALITY_FILE = PROCESSED_DIR / "data_quality.json"

# Places to analyse.
#   None  = every place found in the PSA file (recommended: adding a province needs no code change)
#   list  = only these places, e.g. ["Philippines", "Cebu"]. Names must match GEO_ALIASES below.
SERIES = None

# The national reference. The "Compare Against" default on the website and the gap column use this name.
REFERENCE = "Philippines"

# PSA rows to skip when SERIES is None (regions, totals or other groupings). Names as shown in PSA.
EXCLUDE = []

# Used only when SERIES is an explicit list: maps PSA labels (lowercase, no dots) to the names above.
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
