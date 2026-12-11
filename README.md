# RICECAST-PH

**Rice Price Analysis and Forecasting for the Philippines and Cebu**

RICECAST-PH is a web application that turns official Philippine Statistics Authority (PSA) monthly retail prices of regular-milled rice (1 kg) into charts, place comparisons, trend labels, and a one-month-ahead estimate. The estimate comes from a model that was tested against past data. The project uses no generative AI and no external AI API.

- **Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B
- **Track:** Web Development Application with AI (machine-learning prediction model)
- **Live application:** add the URL here after deployment
- **Repository:** https://github.com/kailamee/ricecast-ph

## What the Project Does

| Page | Purpose |
|---|---|
| Overview (`index.html`) | Introduces the system, shows latest prices and estimates, explains the method and limits |
| Dashboard (`app.html`) | Headline price, next-month estimate, three-month trend, year-to-year change, place comparison |
| Historical Prices | Month-by-month table, year range, month search (for example `January`, `Jan 2025`, `2025-01`), sort, CSV download |
| Trends | Three-month direction and yearly averages for each selected place. Partial years are flagged |
| Forecast | Next-month estimate with its 80% range, and every model's estimate |
| Model Performance | Walk-forward test results for every model, including the last-price baseline |
| About | Data source, technology, team, limitations |

### Comparing places

- **Add Place** in the top bar adds any place in the data to the comparison. Each selected place is a removable chip.
- **Location** (top bar) sets the headline place, which the dashboard numbers describe.
- **Compare Against** chooses the place that gaps are measured against. The default is the Philippines national average. Any two places can be compared, in either direction.

The chart draws one line per selected place. Four or five lines are the easiest to read.

## Method in Brief

1. **Data:** PSA OpenSTAT, *Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (2018-based series). Rice, Regular-Milled, 1 KG. The current download covers the Philippines and Cebu, January 2018 to November 2026, 107 monthly records per place.
2. **Checks:** missing months, duplicate rows, zero or negative prices, and month-to-month jumps above 15% are checked by `scripts/prepare_data.py`. Annual rows are excluded.
3. **Models:** Naive (last price), Naive with drift, Seasonal naive, damped-trend exponential smoothing, Linear Regression, and Random Forest Regression. The machine-learning models predict the monthly change from earlier changes, momentum, and calendar month.
4. **Testing:** walk-forward backtest. Each model is trained only on months before each forecast. Testing starts after 36 months, giving 70 one-month test forecasts per place. Nothing is shuffled.
5. **Selection:** for each place, the model with the lowest one-month RMSE is used. For Cebu, no model beat the last-price baseline, so the baseline is used.

Verified results (`results/summary.json`):

| Place | Selected model | RMSE | Baseline RMSE | Estimate for Dec 2026 |
|---|---|---:|---:|---:|
| Philippines | Random Forest Regression | 0.932 | 1.051 | ₱49.87 |
| Cebu | Naive (last price) | 1.558 | 1.558 | ₱49.37 |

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
│   │   ├── data.js               Loads Supabase data, falls back to the saved copy
│   │   ├── overview.js           Overview page
│   │   ├── app.js                Dashboard views
│   │   └── topbar.js             Dashboard top bar controls (no data logic)
│   ├── data/                     Exported JSON (generated, do not edit by hand)
│   └── images/logo.png
├── data/
│   ├── 2M4ARN01.csv              Original PSA download (kept unchanged)
│   └── processed/                Cleaned monthly prices and quality report
├── results/                      Backtest results, forecasts, summary,
│                                 Supabase update SQL
├── ricecast/                     Python package
│   ├── config.py                 Settings (places, reference, backtest options)
│   ├── data.py                   Reads and checks the PSA file
│   ├── analysis.py               Trend, yearly and summary calculations
│   ├── models.py                 Forecasting models
│   ├── evaluate.py               Walk-forward backtest and error measures
│   └── forecast.py               Runs all models and selects the best per place
├── scripts/
│   ├── prepare_data.py           Step 1: raw PSA CSV to clean monthly table
│   ├── train.py                  Step 2: backtest and forecast
│   ├── export_web_data.py        Step 3: results to website JSON and Supabase SQL
│   └── export_supabase_rows.py   Optional: rows for importing new places into Supabase
├── tests/
│   ├── test_data.py              Python tests: data reading and checks
│   ├── test_models.py            Python tests: models and backtest
│   ├── make_fake_psa.py          Builds sample PSA files for tests
│   └── web/
│       ├── logic.test.js         Node tests: website calculations
│       ├── smoke.js              Node test: website pages with the real data
│       └── overview_smoke.js     Node test: overview page
├── docs/                         Proposal and presentation outline
├── verify_supabase.py            Checks the database connection and read-only access
├── requirements.txt
├── run.bat                       Opens the site locally on Windows
├── .env.example                  Template for local settings (copy to .env)
└── GUIDE.md                      Setup, update, and deployment guide
```

## Quick Start

Requirements: Python 3.10 or later, Node.js 18 or later (for the website tests), and a modern browser.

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

On Windows PowerShell, use `python` and backslashes in paths, for example `python scripts\prepare_data.py data\2M4ARN01.csv`.

## Adding More Places

The pipeline analyses every place in the PSA file by default (`SERIES = None` in `ricecast/config.py`). To add provinces:

1. Download the provinces from PSA OpenSTAT using the same table and steps as the original download.
2. Run `prepare_data.py`, `train.py`, and `export_web_data.py`.
3. Optional: run `scripts/export_supabase_rows.py` to create a CSV for importing the new places into Supabase. Then import it in the Supabase Table Editor.

Training takes about 12 seconds per place, so run long jobs from a terminal rather than an editor.

See `GUIDE.md` for updating the data, configuring the database, and deploying.

## Configuration and Security

- `web/js/config.js` holds the **publishable** Supabase key. It can read the public tables and cannot write. Never place a service-role or secret key in `web/`.
- `.env` is for local Python scripts only. It is listed in `.gitignore`. Copy `.env.example` to `.env` and fill in your values. Never commit `.env`.

## Limitations

- PSA prices are averages from selected survey outlets, not live store prices.
- Forecasts use past prices only. They cannot account for policy changes, weather, import decisions, or supply shocks.
- About 107 monthly observations per place limit what the models can learn.
- The model comparison uses one test period. The selected model's advantage may not hold in future months.
- Cebu's price rose about 18% from December 2021 to January 2022. The data-quality check flags this month for review.
- The Print Report button prints the current view. A separate report generator is not built.

## Acknowledgment

Source data: Philippine Statistics Authority (PSA) OpenSTAT. All figures in the application are traceable to the file `data/2M4ARN01.csv` through `scripts/prepare_data.py`, `scripts/train.py`, and `scripts/export_web_data.py`.