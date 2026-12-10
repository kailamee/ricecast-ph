# RICECAST-PH

Analysis and forecasting of regular-milled rice retail prices in the **Philippines** and **Cebu**,
using official **PSA OpenSTAT** data and machine learning models trained by this project.
No external AI API is used. Every number can be traced to the PSA table and to code in this repository.

**Live link:** _paste your Streamlit Cloud URL here_  
**Team:** Kyla May Mangubat, Alien Rey Largo (BSIT 3-B)  
**Track:** Web Development Application with AI (machine-learning prediction model)

## What it does
| Page | Purpose |
|---|---|
| Dashboard | Latest prices, month and year change, trend label, Cebu gap, next-month estimate |
| Historical Data | Filter by series and year, search, download CSV |
| Trend Analysis | Monthly trend, year-by-year comparison, % change between two months, Cebu vs Philippines |
| Price Forecast | 1 to 3 month estimates with ranges, actual vs predicted, model comparison, honest verdict vs baseline |
| Reports | Printable HTML report (save as PDF), CSV downloads |
| Data and Method | Source, data-quality checks, method, limits |

## Data
- Source: Philippine Statistics Authority, OpenSTAT, table "Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period" (2018-based series).
- Commodity: Rice, Regular-Milled, 1 KG. Geolocation: Philippines and Cebu. Monthly, January 2018 to the latest published month. Unit: PHP per kg.
- Annual rows are excluded. Gaps, duplicates and unusual jumps are checked by `scripts/prepare_data.py` and written to `data/processed/data_quality.json`.

## AI / machine learning component
- **Problem:** supervised time-series regression, forecasting the next 1 to 3 months.
- **Models compared:** Linear Regression, Random Forest Regression (scikit-learn), damped-trend exponential smoothing (own implementation with SciPy), and three baselines (naive, naive with drift, seasonal naive).
- **Features (ML models):** last 3 monthly changes, 3-month and 6-month momentum, calendar month (sin/cos). The target is next month's *change*, and multi-month forecasts feed predictions back recursively. Only past values are used for each prediction, which is covered by a leakage test.
- **Evaluation:** walk-forward (rolling-origin) backtest, never shuffled. First test origin after 36 months. Metrics: MAE, RMSE, MAPE, and RMSE relative to the naive baseline.
- **Selection:** the model with the lowest one-month RMSE per series. If the baseline wins, the app says so.
- **Ranges:** 80% interval from the selected model's own past backtest errors at the same horizon.
- **Purpose:** prediction and decision support. Forecasts are estimates, not guaranteed prices.

## Project structure
```
streamlit_app.py        Dashboard (home page)
pages/                  Other app pages
ricecast/               data.py (load + validate), models.py, evaluate.py, forecast.py,
                        analysis.py, report.py, ui.py, config.py
scripts/                prepare_data.py, train.py
tests/                  unit tests (use invented fixture data only)
data/raw/               PSA CSV goes here
data/processed/         prices.csv and data_quality.json (created by scripts)
results/                backtests, forecasts, summary.json (created by scripts)
docs/                   proposal and presentation notes
```

## Run locally
```
python -m venv .venv
.venv\Scripts\activate          (Windows)   or   source .venv/bin/activate
pip install -r requirements.txt
python scripts/prepare_data.py data/raw/<psa_file>.csv
python scripts/train.py
streamlit run streamlit_app.py
```
Run tests: `python -m pytest -q`

## Deployment
Streamlit Community Cloud, connected to this GitHub repository, main file `streamlit_app.py`.
The app reads the pre-computed files in `data/processed/` and `results/`, so those folders must be committed.

## Updating with a new month
Download the new PSA CSV, put it in `data/raw/`, run `prepare_data.py` and `train.py`, commit, push. The site redeploys itself.

## Limitations
PSA prices are survey averages from selected outlets. Cebu is noisier than the national series. The models cannot see
policy changes, imports, or weather events. With about 100 monthly points, simple baselines are hard to beat and the app reports this honestly.

## Libraries
Python, pandas, NumPy, scikit-learn, SciPy, matplotlib, Plotly, Streamlit, pytest.
