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
| Dashboard (`app.html`) | Headline prices, estimate, three-month trend, year-to-year change, place comparison |
| Historical Prices | Month-by-month table, year range filter, month search, sort, CSV download |
| Trends | Three-month direction and yearly averages for each selected place |
| Forecast | Next-month estimate with its 80% range, and every model's estimate |
| Model Performance | Walk-forward test results for every model, including the last-price baseline |
| About | Data source, technology, team, limitations |

Places are selectable. The first selected place is the headline. Every other selected place is compared against the Philippines national average in the same month.

## Method in Brief

1. **Data:** PSA OpenSTAT, *Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (2018-based series). Rice, Regular-Milled, 1 KG; Philippines and Cebu; January 2018 to November 2026; 107 monthly records per place.
2. **Checks:** missing months, duplicate rows, zero or negative prices, and month-to-month jumps above 15% are checked (`scripts/prepare_data.py`). Annual rows are excluded.
3. **Models:** Naive (last price), Naive with drift, Seasonal naive, damped-trend exponential smoothing, Linear Regression, and Random Forest Regression. The machine-learning models predict the monthly change from earlier changes, momentum, and calendar month.
4. **Testing:** walk-forward backtest. Each model is trained only on months before each forecast. Testing starts after 36 months, giving 70 one-month test forecasts per place. Nothing is shuffled.
5. **Selection:** the model with the lowest one-month RMSE is used for each place. For Cebu, no model beat the last-price baseline, so the baseline is used.

Verified results (`results/summary.json`):

| Place | Selected model | RMSE | Baseline RMSE | Estimate for Dec 2026 |
|---|---|---:|---:|---:|
| Philippines | Random Forest Regression | 0.932 | 1.051 | ₱49.87 |
| Cebu | Naive (last price) | 1.558 | 1.558 | ₱49.37 |

These are estimates from past prices. They are not guaranteed market prices.

## Repository Layout

```text
ricecast-ph/
├── web/                      Website (static files, can be hosted anywhere)
│   ├── index.html            Overview page
│   ├── app.html              Dashboard application
│   ├── css/styles.css
│   ├── js/config.js          Data source and place settings
│   ├── js/logic.js           Calculations (tested in Node)
│   ├── js/data.js            Loads Supabase data, falls back to saved copy
│   ├── js/overview.js
│   ├── js/app.js             Dashboard views
│   ├── data/                 Exported JSON (generated, do not edit by hand)
│   └── images/logo.png
├── data/
│   ├── 2M4ARN01.csv          Original PSA download (kept unchanged)
│   └── processed/            Cleaned monthly prices and quality report
├── results/                  Backtest results, forecasts, summary, SQL update
├── ricecast/                 Python package: data, models, evaluation, forecast
├── scripts/
│   ├── prepare_data.py       Step 1: raw PSA CSV to clean monthly table
│   ├── train.py              Step 2: backtest and forecast
│   └── export_web_data.py    Step 3: results to website JSON and SQL
├── tests/                    Python tests and Node tests for the website
├── verify_supabase.py        Checks the database connection and read-only access
├── requirements.txt
├── run.bat                   Opens the site locally on Windows
└── GUIDE.md                  Step-by-step setup, update, and deployment guide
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
python -m http.server 5500 --directory web
```

Then open http://localhost:5500. On Windows, `run.bat` does the server step.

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

## Acknowledgment

Source data: Philippine Statistics Authority (PSA) OpenSTAT. All figures in the application are traceable to the file `data/2M4ARN01.csv` through `scripts/prepare_data.py`, `scripts/train.py`, and `scripts/export_web_data.py`.
