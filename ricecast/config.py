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

# PSA rows to skip when SERIES is None. Bohol was removed in December 2026 (the system now focuses on Cebu).
EXCLUDE = ["Cebu City", "Bohol"]

# Used only when SERIES is an explicit list: maps PSA labels (lowercase, no dots) to the names above.
GEO_ALIASES = {
    "Philippines": ["philippines"],
    "Cebu": ["cebu"],
}

SOURCE_NAME = "Philippine Statistics Authority (PSA) OpenSTAT"
SOURCE_TABLE = ("Cereals: Retail Prices of Agricultural Commodities by "
                "Geolocation, Commodity, Year and Period (2018-based series)")
SOURCE_URL = "https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__2M__2018NEW/?tablelist=true"
UNIT = "PHP per kg"

# Kinds of rice in the PSA file. The key is used in file paths and on the website.
#   psa_name : the Commodity text exactly as PSA writes it
#   label    : the name shown on the website
#   match    : lowercase text that finds the PSA row (together with the word "rice")
#   name     : the commodity name written into the exported JSON files
COMMODITIES = {
    "regular": {"psa_name": "RICE, REGULAR-MILLED, 1 KG", "label": "Regular-milled rice, 1 kg",
                "match": "regular", "name": "Rice, Regular-Milled, 1 KG"},
    "well-milled": {"psa_name": "RICE, WELL-MILLED, 1 KG", "label": "Well-milled rice, 1 kg",
                    "match": "well-milled", "name": "Rice, Well-Milled, 1 KG"},
    "special": {"psa_name": "RICE, SPECIAL, 1 KG", "label": "Special rice, 1 kg",
                "match": "special", "name": "Rice, Special, 1 KG"},
}
DEFAULT_COMMODITY = "regular"

# Regular-milled keeps the original folders (data/processed, results), so the verified results do not move.
# Other kinds get their own sub-folder, e.g. data/processed/special and results/special.
BASE_PROCESSED_DIR = PROCESSED_DIR
BASE_RESULTS_DIR = RESULTS_DIR

COMMODITY_KEY = DEFAULT_COMMODITY
COMMODITY = COMMODITIES[DEFAULT_COMMODITY]["name"]
COMMODITY_MATCH = COMMODITIES[DEFAULT_COMMODITY]["match"]


def use_commodity(key: str) -> None:
    """Switch every path and label in this module to one kind of rice."""
    global COMMODITY_KEY, COMMODITY, COMMODITY_MATCH
    global PROCESSED_DIR, RESULTS_DIR, PRICES_FILE, QUALITY_FILE
    if key not in COMMODITIES:
        raise ValueError(f"Unknown commodity '{key}'. Choose from: {', '.join(COMMODITIES)}")
    COMMODITY_KEY = key
    COMMODITY = COMMODITIES[key]["name"]
    COMMODITY_MATCH = COMMODITIES[key]["match"]
    if key == DEFAULT_COMMODITY:
        PROCESSED_DIR, RESULTS_DIR = BASE_PROCESSED_DIR, BASE_RESULTS_DIR
    else:
        PROCESSED_DIR, RESULTS_DIR = BASE_PROCESSED_DIR / key, BASE_RESULTS_DIR / key
    PRICES_FILE = PROCESSED_DIR / "prices.csv"
    QUALITY_FILE = PROCESSED_DIR / "data_quality.json"

# Backtesting
MIN_TRAIN_MONTHS = 36      # first forecast origin uses at least 3 years of data
MAX_HORIZON = 3            # forecast 1, 2 and 3 months ahead
INTERVAL_LEVEL = 0.80      # prediction interval (10th to 90th percentile of past errors)
RANDOM_STATE = 42

# Trend labels (3-month percentage change)
TREND_WINDOW = 3
TREND_THRESHOLD_PCT = 1.0  # more than +1% = Increasing, less than -1% = Decreasing
