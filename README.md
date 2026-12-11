# RICECAST-PH

**Rice Price Analysis and Forecasting for the Philippines and Cebu**

RICECAST-PH is a web application that turns official Philippine Statistics Authority (PSA) monthly retail prices of rice into charts, place comparisons, trend labels, and a one-month-ahead estimate. It covers three kinds of rice: **regular-milled, well-milled, and special rice (1 kg)**. Each estimate comes from a model that was tested against past data. The project uses no generative AI and no external AI API.

- **Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B
- **Track:** Web Development Application with AI (machine-learning prediction model)
- **Live application:** add the URL here after deployment
- **Repository:** https://github.com/kailamee/ricecast-ph

## What the Project Does

| Page | Purpose |
|---|---|
| Overview (`index.html`) | Introduces the system and shows the latest regular-milled prices with a price chart |
| Dashboard (`app.html`) | Latest price, next-month estimate, three-month trend, year-to-year change, place comparison, Print Report |
| Historical Prices | Price chart by year range, highest/lowest/average, yearly records (click any row to see that year's monthly prices), monthly table with search and sort, CSV download |
| Trends | Three-month direction for each place and average price by year. Partial years are flagged |
| Forecast | Next-month estimate with its 80% range, and every model's estimate |
| Model Performance | Walk-forward test results for every model, including the last-price baseline |
| About | Data source, technology, team, limitations |

### Using the top bar

| Control | What it does |
|---|---|
| **Location** (pin icon) | Sets the headline place that the dashboard numbers describe |
| **Kind of rice** (leaf icon) | Switches every page between regular-milled, well-milled, and special rice. The choice is remembered |
| **Date range** (calendar icon) | Choose a year and a month for **From** and **To**. Sets the period on the dashboard chart. **All dates** resets it |
| **Compare** | Choose a second place to compare with the current location. The chart and the gap column show both |
| **Badge** | **Live data** = prices read from the database. **Saved copy** = the database could not be reached, so the same PSA records are read from `web/data/prices.json` |

### Historical Prices details

- **Yearly records:** click anywhere on a year's row to open a pop-up with that year's monthly prices, the average, lowest and highest price, and the change from the previous month.
- **Monthly price records:** every month in the chosen year range. Sort newest or oldest first, and search by month (for example `January`, `Jan 2025`, `2025-01`).
- **Download CSV:** the selected places and years, with the project name, kind of rice, unit, places, coverage, data source, and date generated at the top.

## Method in Brief

1. **Data:** PSA OpenSTAT, *Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (2018-based series). Rice, Regular-Milled, 1 KG; Rice, Well-Milled, 1 KG; and Rice, Special, 1 KG. The current download covers the Philippines and Cebu, January 2018 to November 2026: 107 monthly records per place and kind of rice, **642 records in total** (3 kinds × 2 places × 107 months).
2. **Checks:** missing months, duplicate rows, zero or negative prices, and month-to-month jumps above 15% are checked by `scripts/prepare_data.py` for each kind of rice. PSA "Annual" columns and unpublished months (shown as `.`) are excluded. Large jumps are flagged and **kept, not removed**.
3. **Models:** Naive (last price), Naive with drift, Seasonal naive (same month last year), Exponential smoothing (damped trend), Linear Regression, and Random Forest Regression (scikit-learn). The machine-learning models predict the monthly change in price from earlier changes, three- and six-month momentum, and the calendar month.
4. **Testing:** walk-forward backtest for every place and kind of rice. Each model is trained only on months before each forecast. Testing starts after 36 months, giving 70 one-month test forecasts per series. Nothing is shuffled.
5. **Selection:** for each place and kind of rice, a model is used only if it has a lower one-month RMSE than the last-price baseline. Otherwise the baseline is used.

### Verified results (`results/summary.json`, `results/well-milled/`, `results/special/`)

| Rice | Place | Selected model | MAE | RMSE | MAPE | Baseline RMSE | Estimate for Dec 2026 |
|---|---|---|---:|---:|---:|---:|---:|
| Regular-milled | Philippines | Random Forest Regression | 0.537 | 0.932 | 1.17% | 1.050 | ₱49.87 |
| Regular-milled | Cebu | Naive (last price) | 1.008 | 1.558 | 2.17% | 1.558 | ₱49.37 |
| Well-milled | Philippines | Random Forest Regression | 0.526 | 0.946 | 1.02% | 1.079 | ₱55.71 |
| Well-milled | Cebu | Naive (last price) | 1.230 | 2.266 | 2.29% | 2.266 | ₱56.83 |
| Special | Philippines | Random Forest Regression | 0.447 | 0.769 | 0.74% | 0.897 | ₱64.15 |
| Special | Cebu | Naive (last price) | 1.550 | 3.278 | 1.54% | 3.278 | ₱89.89 |

For the national prices, Random Forest beat the last-price baseline for all three kinds of rice (11.3%, 12.3% and 14.7% lower RMSE). For Cebu, no model beat the baseline, so the baseline is used.

These are estimates from past prices. They are not guaranteed market prices.

## Repository Layout

```text
ricecast-ph/
├── web/                          Website (static files, can be hosted anywhere)
│   ├── index.html                Overview page (uses css/overview.css)
│   ├── app.html                  Dashboard (uses css/styles.css and css/topbar.css)
│   ├── css/
│   │   ├── overview.css          Overview page styles
│   │   ├── styles.css            Dashboard styles
│   │   └── topbar.css            Dashboard top bar styles
│   ├── js/
│   │   ├── config.js             Data source and place display settings
│   │   ├── logic.js              Calculations (tested in Node)
│   │   ├── data.js               Loads one kind of rice from Supabase, falls back to the saved copy
│   │   ├── overview.js           Overview page
│   │   ├── app.js                Dashboard views, kind-of-rice selector, year pop-up, CSV, print header
│   │   └── topbar.js             Top bar controls: location, date range, compare (no data logic)
│   ├── data/                     Exported JSON (generated, do not edit by hand)
│   └── images/logo.png
├── data/
│   ├── 2M4ARN01.csv              Original PSA download, all three kinds of rice (kept unchanged)
│   └── processed/                Cleaned monthly prices and quality report
│       ├── prices.csv            Regular-milled
│       ├── well-milled/          Well-milled
│       └── special/              Special
├── results/                      Backtest results, forecasts, summary (regular-milled),
│   ├── well-milled/              the same for well-milled,
│   ├── special/                  the same for special,
│   ├── supabase_update.sql       SQL that updates the regular-milled forecast rows
│   └── supabase_new_commodities.sql  SQL that adds well-milled and special rice
├── ricecast/                     Python package
│   ├── config.py                 Settings (places, reference, kinds of rice, backtest options)
│   ├── data.py                   Reads and checks the PSA file for one kind of rice
│   ├── analysis.py               Trend, yearly and summary calculations
│   ├── models.py                 Forecasting models
│   ├── evaluate.py               Walk-forward backtest and error measures
│   └── forecast.py               Runs all models and selects the best per place
├── scripts/
│   ├── prepare_data.py           Step 1: raw PSA CSV to clean monthly tables
│   ├── train.py                  Step 2: backtest and forecast
│   ├── export_web_data.py        Step 3: results to website JSON
│   └── export_supabase_commodities.py  Step 4: SQL that adds new kinds of rice to Supabase
├── tests/
│   ├── test_data.py              Python tests: data reading and checks
│   ├── test_models.py            Python tests: models and backtest
│   ├── test_commodities.py       Python tests: three kinds of rice, regular results unchanged
│   ├── make_fake_psa.py          Builds sample PSA files for tests (invented numbers, tests only)
│   └── web/
│       ├── logic.test.js         Node tests: website calculations
│       ├── smoke.js              Node test: every page, for every kind of rice, with the real data
│       └── overview_smoke.js     Node test: overview page
├── docs/                         Proposal and presentation outline
├── verify_supabase.py            Checks the database connection and read-only access
├── requirements.txt
├── run.bat                       Opens the site locally on Windows
├── .env.example                  Template for local settings (copy to .env)
└── GUIDE.md                      Setup, update, and deployment guide
```

## Quick Start

Requirements: Python 3.10 or later (developed with 3.12), Node.js 18 or later (for the website tests), and a modern browser.

```bash
pip install -r requirements.txt
python scripts/prepare_data.py data/2M4ARN01.csv
python scripts/train.py
python scripts/export_web_data.py
python -m pytest -q
node --test tests/web/logic.test.js
node tests/web/smoke.js
node tests/web/overview_smoke.js
python -m http.server 5500 --directory web
```

Then open http://localhost:5500 for the overview, or http://localhost:5500/app.html for the dashboard. On Windows, `run.bat` starts the local server.

On Windows PowerShell, use the project's own Python and backslashes in paths, for example:

```powershell
.\.venv\Scripts\python.exe scripts\prepare_data.py data\2M4ARN01.csv
```

### One kind of rice at a time

`prepare_data.py` and `train.py` handle all three kinds of rice by default. To run only one:

```bash
python scripts/prepare_data.py data/2M4ARN01.csv --commodity special
python scripts/train.py --commodity special
python scripts/export_web_data.py
```

The keys are `regular`, `well-milled` and `special` (set in `COMMODITIES` in `ricecast/config.py`). Regular-milled files stay in `data/processed/` and `results/`. The other kinds use their own sub-folder. Training takes about 12 seconds per place and kind of rice (about 2 to 3 minutes in total).

### Website data files

`export_web_data.py` writes `web/data/prices.json`, `forecasts.json` and `model_metrics.json`. Each file keeps regular-milled rice at the top level and has a `commodities` section with every kind of rice. The export stops with an error if the prices, results and forecasts disagree.

## Database (Supabase)

| Table | Columns used | Unique key |
|---|---|---|
| `rice_historical_prices` | location, commodity, price_date, price | (location, commodity, price_date) |
| `rice_price_forecasts` | location, commodity, forecast_month, previous_price, predicted_price, algorithm | (location, commodity, forecast_month) |

The `commodity` column uses the PSA names: `Rice, Regular-Milled, 1 KG`, `Rice, Well-Milled, 1 KG` and `Rice, Special, 1 KG`. The website asks for one kind of rice at a time (`commodity=eq.…`), so different kinds of rice are never mixed.

To add the well-milled and special rows after a new export:

1. Run `python scripts/export_supabase_commodities.py`. It writes `results/supabase_new_commodities.sql` from the exported JSON. Nothing is typed by hand.
2. Open the Supabase **SQL Editor** as the project owner, paste the file, and click **Run**.

The SQL runs as one block, so if any part fails nothing is saved. It skips rows that already exist, so running it twice does no harm. For regular-milled forecasts, run `results/supabase_update.sql` the same way.

## Adding More Places

The pipeline analyses every place in the PSA file by default (`SERIES = None` in `ricecast/config.py`). To add provinces:

1. Download the provinces from PSA OpenSTAT using the same table and steps as the original download.
2. Run `prepare_data.py`, `train.py`, and `export_web_data.py`.
3. Add the new rows to Supabase, then add a display entry in `LOCATIONS` in `web/js/config.js` if you want a custom label or colour.

See `GUIDE.md` for updating the data, configuring the database, and deploying.

## Testing

| Command | What it checks |
|---|---|
| `python -m pytest -q` | Data reading, quality checks, models, no data leakage, the three kinds of rice, and that the verified regular-milled results are unchanged (14 tests) |
| `node --test tests/web/logic.test.js` | Website calculations |
| `node tests/web/smoke.js` | Every page renders for every kind of rice, with the real exported data. Also run with `--live`, `--cebu-first` and `--stale` |
| `node tests/web/overview_smoke.js` | Overview page buttons, latest prices, and the message shown when the database cannot be reached |

## Configuration and Security

- `web/js/config.js` holds the **publishable** Supabase key. Row Level Security allows it to **read only** (`SELECT` policies for `anon` and `authenticated`). It cannot insert, update or delete. Never place a service-role or secret key in `web/`.
- New rows are added only by the project owner in the Supabase SQL Editor.
- `.env` is for local Python scripts only. It is listed in `.gitignore`. Copy `.env.example` to `.env` and fill in your values. Never commit `.env`.

## Libraries, Frameworks, and AI Models

| Part | Used |
|---|---|
| Website | HTML, CSS, JavaScript, Chart.js 4.4.1 |
| Database | Supabase (PostgreSQL) with Row Level Security |
| Data processing | Python 3.12, pandas, NumPy |
| AI / machine learning | scikit-learn: Linear Regression and Random Forest Regression |
| Baseline and statistical models | Naive (last price), Naive with drift, Seasonal naive, Exponential smoothing (damped trend) |
| Testing | pytest, Node.js |

## Limitations

- PSA prices are averages from selected survey outlets, not live store prices.
- Forecasts use past prices only. They cannot account for policy changes, weather, import decisions, or supply shocks.
- About 107 monthly observations per place and kind of rice limit what the models can learn.
- The model comparison uses one test period. The selected model's advantage may not hold in future months.
- Some Cebu prices change by more than 15% in one month in the PSA source: regular-milled (January 2022), well-milled (August and September 2021) and special (June 2025). The data-quality check flags these months for review. They were kept, not removed.
- The overview page shows regular-milled rice only. All three kinds of rice are on the dashboard.
- Print Report prints the current page with a report header (logo, report title, kind of rice, unit, places, data coverage, source, and date generated). A separate PDF generator is not built.

## Acknowledgment

Source data: Philippine Statistics Authority (PSA) OpenSTAT. All figures in the application are traceable to the file `data/2M4ARN01.csv` through `scripts/prepare_data.py`, `scripts/train.py`, `scripts/export_web_data.py`, and `scripts/export_supabase_commodities.py`.