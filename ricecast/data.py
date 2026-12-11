"""Load the PSA OpenSTAT CSV, clean it, validate it, and save a tidy monthly table.

The PSA website can export the table in a few layouts, so the loader accepts:
  1. LONG layout   : one row per Geolocation/Commodity/Year/Period with a value column
  2. WIDE layout   : one row per Geolocation/Commodity, one column per "Year Month"
  3. TIDY layout   : columns date, geolocation, price (what this project saves)
Whatever it reads, the output is one row per month with one column per series.
"""
from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass, field, asdict
from pathlib import Path

import numpy as np
import pandas as pd

from . import config

MONTHS = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july",
     "august", "september", "october", "november", "december"], start=1)}
MONTH_ABBR = {k[:3]: v for k, v in MONTHS.items()}


class DataError(ValueError):
    """Raised with a message that tells the student what to fix."""


# ----------------------------------------------------------------------------
# helpers
# ----------------------------------------------------------------------------
def clean_label(text: object) -> str:
    """PSA labels often start with dots for hierarchy, e.g. '......Cebu'."""
    s = str(text).strip().strip(".").strip()
    s = re.sub(r"\(.*?\)", "", s)           # drop '(Province)' style notes
    return re.sub(r"\s+", " ", s).strip().lower()


def parse_month(text: object) -> int | None:
    s = str(text).strip().lower().strip(".")
    if s in MONTHS:
        return MONTHS[s]
    if s[:3] in MONTH_ABBR and len(s) <= 4:
        return MONTH_ABBR[s[:3]]
    return None


def to_number(series: pd.Series) -> pd.Series:
    """PSA uses '..', '...', '-' or 'x' for missing values. Those become NaN."""
    cleaned = series.astype(str).str.replace(",", "", regex=False).str.strip()
    return pd.to_numeric(cleaned, errors="coerce")


def _read_text(path: Path) -> str:
    raw = Path(path).read_bytes()
    for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    raise DataError("Could not read the file text encoding.")


def _read_table(path: Path) -> pd.DataFrame:
    text = _read_text(path)
    lines = [ln for ln in text.splitlines() if ln.strip()]
    try:
        sep = csv.Sniffer().sniff("\n".join(lines[:20]), delimiters=",;\t").delimiter
    except csv.Error:
        sep = ","
    rows = [r for r in csv.reader(lines, delimiter=sep)]
    # PXWeb files sometimes have title lines first: the header is the first row with the widest layout.
    widest = max(len(r) for r in rows[:15])
    start = next(i for i, r in enumerate(rows[:15]) if len(r) == widest)
    header = [str(c).strip() for c in rows[start]]
    body = [r + [""] * (widest - len(r)) for r in rows[start + 1:]]
    df = pd.DataFrame([r[:widest] for r in body], columns=header, dtype=str)
    return df


def _find_col(df: pd.DataFrame, *keys: str) -> str | None:
    for c in df.columns:
        if any(k in c.lower() for k in keys):
            return c
    return None


def display_name(text: object) -> str:
    """'......Cebu City (Province)' -> 'Cebu City'. Keeps the PSA spelling and capitals."""
    s = str(text).strip().strip(".").strip()
    s = re.sub(r"\(.*?\)", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _label_to_series(label: str) -> str | None:
    if config.SERIES is None:                       # use every place in the file
        name = display_name(label)
        excluded = {clean_label(x) for x in config.EXCLUDE}
        if not name or clean_label(name) in excluded:
            return None
        return name
    for name, aliases in config.GEO_ALIASES.items():
        if clean_label(label) in aliases:
            return name
    return None

# ----------------------------------------------------------------------------
# layouts -> long table with columns [date, series, price]
# ----------------------------------------------------------------------------
def _from_tidy(df: pd.DataFrame) -> pd.DataFrame | None:
    dcol, gcol, pcol = _find_col(df, "date"), _find_col(df, "geolocation", "geo"), _find_col(df, "price")
    if dcol and gcol and pcol:
        out = pd.DataFrame({
            "date": pd.to_datetime(df[dcol], errors="coerce"),
            "label": df[gcol],
            "price": to_number(df[pcol]),
        })
        return out
    return None


def _keep_commodity(work: pd.DataFrame, ccol: str) -> pd.DataFrame:
    """Keep only the rows of the selected kind of rice (config.COMMODITY_MATCH)."""
    text = work[ccol].astype(str).str.lower()
    mask = text.str.contains("rice") & text.str.contains(config.COMMODITY_MATCH, regex=False)
    if not mask.any():
        raise DataError(
            f"No '{config.COMMODITY}' rows were found in the Commodity column. "
            f"Commodities in the file: {sorted(work[ccol].unique())[:10]}")
    return work[mask]


def _from_long(df: pd.DataFrame) -> pd.DataFrame | None:
    ycol = _find_col(df, "year")
    pcol = _find_col(df, "period", "month")
    gcol = _find_col(df, "geolocation", "geo", "area", "region")
    if not (ycol and pcol and gcol):
        return None
    ccol = _find_col(df, "commodity")
    work = df.copy()
    if ccol is not None:
        work = _keep_commodity(work, ccol)
    known = {ycol, pcol, gcol, ccol}
    value_cols = [c for c in work.columns if c not in known]
    if not value_cols:
        raise DataError("Could not find the price column in the file.")
    # use the right-most column that actually has numbers
    vcol = None
    for c in reversed(value_cols):
        if to_number(work[c]).notna().any():
            vcol = c
            break
    if vcol is None:
        raise DataError("The file has no numeric price column.")
    months = work[pcol].map(parse_month)
    year = pd.to_numeric(work[ycol], errors="coerce")
    keep = months.notna() & year.notna()          # drops 'Annual' rows
    date = pd.to_datetime(
        pd.DataFrame({"year": year[keep].astype(int), "month": months[keep].astype(int), "day": 1}))
    return pd.DataFrame({"date": date.values, "label": work.loc[keep, gcol].values,
                         "price": to_number(work.loc[keep, vcol]).values})


def _from_wide(df: pd.DataFrame) -> pd.DataFrame | None:
    pat = re.compile(r"((?:19|20)\d{2}).*?([A-Za-z]{3,9})")
    parsed = {}
    for c in df.columns:
        m = pat.search(c)
        if m and parse_month(m.group(2)):
            parsed[c] = pd.Timestamp(int(m.group(1)), parse_month(m.group(2)), 1)
    if len(parsed) < 12:
        return None
    id_cols = [c for c in df.columns if c not in parsed]
    gcol = _find_col(df[id_cols], "geolocation", "geo", "area", "region") or id_cols[0]
    ccol = _find_col(df[id_cols], "commodity")
    work = df
    if ccol is not None:
        work = _keep_commodity(work, ccol)
    rows = []
    for _, r in work.iterrows():
        for c, d in parsed.items():
            rows.append((d, r[gcol], r[c]))
    out = pd.DataFrame(rows, columns=["date", "label", "price"])
    out["price"] = to_number(out["price"])
    return out


def read_psa_csv(path: str | Path) -> pd.DataFrame:
    """Return a long table [date, series, price] for the configured series."""
    df = _read_table(Path(path))
    long = None
    for fn in (_from_tidy, _from_long, _from_wide):
        long = fn(df)
        if long is not None:
            break
    if long is None:
        raise DataError(
            "Could not recognise the CSV layout. Columns found: "
            f"{list(df.columns)[:12]}. Expected Geolocation, Year, Period and a price column.")
    long["series"] = long["label"].map(_label_to_series)

    # Keep readable PSA labels for helpful error messages.
    found = sorted({display_name(x) for x in long["label"].dropna().unique()})
    present = set(long["series"].dropna())

    # When SERIES is an explicit list, verify that every requested place exists.
    if config.SERIES is not None:
        missing = [name for name in config.SERIES if name not in present]
        if missing:
            raise DataError(
                f"Could not find {missing} in the Geolocation column. Labels in the file "
                f"(first 25): {found[:25]}. Edit GEO_ALIASES in ricecast/config.py to match."
            )

    # Always require the configured reference place.
    if config.REFERENCE not in present:
        raise DataError(
            f"The reference place '{config.REFERENCE}' was not found in the Geolocation column. "
            f"Labels in the file (first 25): {found[:25]}. "
            "Check REFERENCE and GEO_ALIASES in ricecast/config.py."
        )

    long = long.dropna(subset=["series", "date"])
    return long[["date", "series", "price"]]


# ----------------------------------------------------------------------------
# validation
# ----------------------------------------------------------------------------
@dataclass
class QualityReport:
    source: str = config.SOURCE_NAME
    table: str = config.SOURCE_TABLE
    commodity: str = field(default_factory=lambda: config.COMMODITY)
    unit: str = config.UNIT
    first_month: str = ""
    last_month: str = ""
    n_months: int = 0
    expected_months: int = 0
    series: list = field(default_factory=list)
    duplicates_removed: int = 0
    missing_months: dict = field(default_factory=dict)
    imputed_months: dict = field(default_factory=dict)
    nonpositive_values: int = 0
    large_jumps: dict = field(default_factory=dict)   # month-to-month change above 15%
    min_price: dict = field(default_factory=dict)
    max_price: dict = field(default_factory=dict)
    passed: bool = False
    notes: list = field(default_factory=list)

    def to_json(self) -> str:
        return json.dumps(asdict(self), indent=2)


def build_monthly_table(long: pd.DataFrame, interpolate: bool = False,
                        end: str | None = None) -> tuple[pd.DataFrame, QualityReport]:
    """Pivot to one row per month, check quality, return (table, report)."""
    rep = QualityReport()
    dup = int(long.duplicated(["date", "series"]).sum())
    rep.duplicates_removed = dup
    if dup:
        conflict = long.groupby(["date", "series"])["price"].nunique(dropna=True)
        if (conflict > 1).any():
            raise DataError("Duplicate months with different prices were found. "
                            "Check the download: each month must appear once.")
        long = long.drop_duplicates(["date", "series"])
    wide = long.pivot(index="date", columns="series", values="price").sort_index()
    if wide.empty or len(wide.columns) == 0:
        raise DataError("No usable place series were found in the PSA file.")

    # Put the national reference first, then list every other place alphabetically.
    if config.REFERENCE not in wide.columns:
        raise DataError(
            f"The reference place '{config.REFERENCE}' is missing from the prepared data."
        )
    ordered = [config.REFERENCE] + sorted(
        name for name in wide.columns if name != config.REFERENCE
    )
    wide = wide[ordered]
    rep.series = list(wide.columns)

    if end:
        wide = wide[wide.index <= pd.Timestamp(end)]
    # trim the tail: the latest complete month is the last one where ALL series have a price
    complete = wide.dropna(how="any")
    if complete.empty:
        raise DataError("No month has prices for all series.")
    last = complete.index.max()
    wide = wide[wide.index <= last]
    full = pd.date_range(wide.index.min(), last, freq="MS")
    wide = wide.reindex(full)
    wide.index.name = "date"

    rep.first_month, rep.last_month = full[0].strftime("%Y-%m"), last.strftime("%Y-%m")
    rep.expected_months = len(full)
    for s in wide.columns:
        miss = wide.index[wide[s].isna()]
        if len(miss):
            rep.missing_months[s] = [d.strftime("%Y-%m") for d in miss]
    if rep.missing_months:
        if not interpolate:
            raise DataError(
                f"Missing months found: {rep.missing_months}. Re-check the download, or run "
                "with --interpolate to fill short gaps (they will be reported as imputed).")
        for s, months in rep.missing_months.items():
            wide[s] = wide[s].interpolate(method="linear", limit=3, limit_area="inside")
            rep.imputed_months[s] = months
        if wide.isna().any().any():
            raise DataError("Some gaps are longer than 3 months and cannot be filled safely.")
        rep.notes.append("Short gaps were filled by linear interpolation (listed in imputed_months).")

    rep.n_months = len(wide)
    rep.nonpositive_values = int((wide <= 0).sum().sum())
    if rep.nonpositive_values:
        raise DataError("Zero or negative prices found. Check the file.")
    for s in wide.columns:
        jumps = wide[s].pct_change().abs()
        big = jumps[jumps > 0.15]
        if len(big):
            rep.large_jumps[s] = [d.strftime("%Y-%m") for d in big.index]
        rep.min_price[s] = round(float(wide[s].min()), 2)
        rep.max_price[s] = round(float(wide[s].max()), 2)
    if rep.large_jumps:
        rep.notes.append("Month-to-month changes above 15% exist; review them in the Data Quality page.")
    rep.passed = True
    return wide, rep


def save_prepared(wide: pd.DataFrame, rep: QualityReport) -> None:
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    wide.reset_index().to_csv(config.PRICES_FILE, index=False, date_format="%Y-%m-%d")
    config.QUALITY_FILE.write_text(rep.to_json())


def load_prices() -> pd.DataFrame:
    """Read the processed monthly table (used by the app and the training script)."""
    if not config.PRICES_FILE.exists():
          raise DataError(f"{config.PRICES_FILE} not found. Run: python scripts/prepare_data.py")
    df = pd.read_csv(config.PRICES_FILE, parse_dates=["date"]).set_index("date")
    df.index.freq = "MS"
    return df


def load_quality() -> dict:
    if not config.QUALITY_FILE.exists():
        return {}
    return json.loads(config.QUALITY_FILE.read_text())
