# RICECAST-PH

**Rice Price Analysis and Forecasting for the Philippines, Bohol and Cebu**

RICECAST-PH is a web application that turns official Philippine Statistics Authority (PSA) monthly retail prices of rice into charts, place comparisons, trend labels, and estimates for the next 3 months. It covers three kinds of rice: **regular-milled, well-milled, and special rice (1 kg)**. Each estimate comes from a model tested against historical data.

The project uses machine learning and statistical forecasting methods. It does not use generative AI or an external AI API.

- **Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B
- **Track:** Web Development Application with AI (Machine Learning Prediction Model)
- **Live Application:** Add the URL after deployment.
- **Repository:** https://github.com/kailamee/ricecast-ph

---

## Table of Contents

1. Project Overview
2. Project Objectives
3. Features
4. Data Source and Dataset
5. AI and Machine Learning Component
6. Database and Storage
7. Technology Stack
8. Project Structure
9. Quick Start
10. Updating the Database
11. Adding More Places
12. Configuration and Security
13. Limitations
14. Acknowledgment

---

## 1. Project Overview

Rice is one of the Philippines' most important staple commodities. Changes in its retail price affect household expenses and food affordability.

RICECAST-PH addresses the need for accessible rice price information by collecting and analyzing historical retail prices from PSA OpenSTAT. It provides users with an overview of rice price movements in the Philippines, Bohol and Cebu and uses tested forecasting methods to estimate future prices.

The application combines data processing, statistical analysis, interactive visualization, and machine learning in one web-based platform.

The system is intended for educational, analytical, and informational purposes. Forecasts are estimates and should not be treated as guaranteed market prices.

## 2. Project Objectives

The project aims to:

- Collect and organize official historical rice retail price data.
- Analyze monthly and yearly price movements.
- Compare rice prices across available locations.
- Compare the prices of different rice commodities.
- Apply machine learning and statistical methods to forecast future prices.
- Present historical data and forecasts through an interactive dashboard.
- Provide downloadable and printable reports.
- Support data-driven understanding of rice price trends.

## 3. Features

The application includes the following pages and functional areas:

| Page | Description |
|---|---|
| **Overview** | Introduces RICECAST-PH and displays the latest regular-milled rice prices and a historical price chart. |
| **Dashboard** | Displays the latest price, next-month estimate, price changes, trends, location comparison, and historical price chart. |
| **Price History** | Shows historical prices, yearly records, monthly details, and downloadable CSV data. |
| **Price Changes** | Presents three-month price trends and yearly or monthly average prices. |
| **Next 3 Months** | Displays the forecast estimates, likely ranges, and explanations of the forecasting process. |
| **Forecast Accuracy** | Compares the tested forecasting methods and presents their evaluation results. |
| **Help and Support** | Provides help information, glossary, guided tour, About, Privacy, and Terms sections. |

### Dashboard Features

The Dashboard includes:

- Latest rice price and previous-month price change.
- Next-month forecast estimate.
- Location selection and comparison.
- Historical price chart with forecast estimates.
- Date-range filtering.
- Download CSV and Print Report functions.
- A guided tour for first-time visitors.

### Location Comparison

Users can add up to 2 more places to the selected location with **Compare Against**, for a maximum of 3 places.

Every place under **Shown on the Chart** appears on the price chart with its latest price and price difference. Each place has an × to remove it.

### Rice Type Price Comparison

The Dashboard also includes a separate **Rice Type Price Comparison** section.

This feature allows users to:

- Compare regular-milled, well-milled, and special rice in one chart.
- Select 1 to 3 places (Philippines, Bohol, Cebu) with place buttons, independently of the main location and commodity controls. Each place gets its own small chart on the same price scale.
- View the monthly price history of all three rice types.
- See the latest price of each rice type.
- View the price ranking from most expensive to least expensive.

The comparison uses the same historical PSA data and date-range selection as the Dashboard.

### Top Bar Controls

- **Location:** Selects the one location represented by the Dashboard headline values. Choosing another place replaces it.
- **Commodity:** Selects regular-milled, well-milled, or special rice. The selection controls the main commodity displayed across the application.
- **Date Range:** Filters the historical price chart.
- **Compare:** Adds up to 2 more places to the selected location (3 places at most).
- **Language:** Switches the application between English and Filipino.
- **Data Status:** Indicates whether the application is using live database data or the saved copy.

The Rice Type Price Comparison has its own place buttons and does not change the main commodity selection.

## 4. Data Source and Dataset

**Primary Source:** Philippine Statistics Authority (PSA), OpenSTAT.

**Dataset:** *Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (2018-based series).

### Dataset Details

| Attribute | Description |
|---|---|
| Commodities | Regular-Milled, Well-Milled, and Special Rice |
| Unit | 1 kilogram |
| Locations | Philippines, Bohol and Cebu (the two provinces of Central Visayas, Region VII) |
| Frequency | Monthly |
| Price Unit | Philippine Peso (PHP) per kilogram |
| Historical Coverage | January 2018 – November 2026 |
| Records per Commodity and Location | 107 |
| Total Historical Records | 963 |

The dataset contains 107 monthly observations for each commodity and location.

Annual aggregate rows and unpublished months are excluded from the monthly analysis.

### Data Quality Checks

The data preparation process checks for:

- Missing observations and gaps.
- Duplicate records.
- Zero or negative prices.
- Unusual month-to-month price changes.
- Correct date ordering and monthly frequency.

Price changes above 15% are flagged for review. These observations are retained rather than automatically removed.

## 5. AI and Machine Learning Component

RICECAST-PH uses machine learning and statistical forecasting methods to estimate future rice prices.

The system does not use a generative AI model or an external AI API. Its machine learning component is developed using Python and Scikit-learn.

The first experiment was Linear Regression in Google Colab. It did not beat the last-price baseline for the Philippines, so the final pipeline (in `scripts/` and `ricecast/`) compares six methods with walk-forward testing. Every number on the website comes from this final pipeline.

### Forecasting Methods

The following methods are compared:

**Machine Learning and Statistical Models**
- Linear Regression
- Random Forest Regression
- Damped-Trend Exponential Smoothing

**Baseline Models**
- Naive Forecast (last price)
- Naive Forecast with Drift
- Seasonal Naive Forecast

### Feature Engineering

The machine learning models use:

- Previous monthly price changes.
- Three-month momentum.
- Six-month momentum.
- Calendar month represented through sine and cosine transformations.

The models predict the next month's price change using information available before the forecast period.

### Model Evaluation

The project uses walk-forward backtesting instead of randomly shuffled train-test splits.

- Testing begins after an initial 36-month training period.
- Each model is trained using only historical information available before each prediction.
- Each series has 70 one-month test forecasts.
- Models are compared using MAE, RMSE, and MAPE.
- The selected model is evaluated against the last-price baseline.

A machine learning model is selected only when it performs better than the last-price baseline.

### Verified Forecast Results

The following are the December 2026 forecast results generated by the current verified pipeline.

| Rice | Location | Selected Model | MAE | RMSE | MAPE | Baseline RMSE | December 2026 Estimate |
|---|---|---|---:|---:|---:|---:|---:|
| Regular-Milled | Philippines | Random Forest Regression | 0.537 | 0.932 | 1.17% | 1.050 | ₱49.87 |
| Regular-Milled | Bohol | Naive (Last Price) | 1.102 | 1.687 | 2.42% | 1.687 | ₱53.41 |
| Regular-Milled | Cebu | Naive (Last Price) | 1.008 | 1.558 | 2.17% | 1.558 | ₱49.37 |
| Well-Milled | Philippines | Random Forest Regression | 0.526 | 0.946 | 1.02% | 1.079 | ₱55.71 |
| Well-Milled | Bohol | Naive (Last Price) | 0.848 | 1.152 | 1.70% | 1.152 | ₱57.13 |
| Well-Milled | Cebu | Naive (Last Price) | 1.230 | 2.266 | 2.29% | 2.266 | ₱56.83 |
| Special | Philippines | Random Forest Regression | 0.447 | 0.769 | 0.74% | 0.897 | ₱64.15 |
| Special | Bohol | Naive (Last Price) | 0.647 | 1.112 | 1.20% | 1.112 | ₱60.81 |
| Special | Cebu | Naive (Last Price) | 1.550 | 3.278 | 1.54% | 3.278 | ₱89.89 |

For the Philippines, Random Forest Regression achieved approximately 11% to 15% lower RMSE than the last-price baseline.

For Bohol and Cebu, the last-price baseline performed better than the tested machine learning models. The system therefore uses the baseline instead.

Forecasts are estimates based on historical observations and are not guaranteed future prices.

## 6. Database and Storage

RICECAST-PH uses Supabase, powered by PostgreSQL, for centralized historical price and forecast storage.

### Historical Price Table

`rice_historical_prices`

Stores monthly historical rice retail prices for the available commodities and locations.

### Forecast Table

`rice_price_forecasts`

Stores generated forecast results, including:

- Location
- Commodity
- Forecast month
- Previous price
- Predicted price
- Forecasting algorithm
- Generation timestamp

### Website Data Integration

The website retrieves historical prices from Supabase, filtered by the selected commodity.

Forecasts and model performance information are generated through the Python pipeline and exported into JSON files under `web/data/`.

If the database is unavailable or historical records cannot be retrieved, the website uses the saved copy of the same PSA records.

### Database Security

- Row Level Security is enabled on the public data tables.
- Public users have read-only access.
- Database write operations are performed through authorized administrative processes.
- The publishable Supabase key is used by the website.
- Service-role keys and private credentials must never be included in frontend files.

## 7. Technology Stack

| Technology | Purpose |
|---|---|
| HTML | Website structure |
| CSS | Website layout and styling |
| JavaScript | Application functionality and data handling |
| Chart.js | Interactive price charts |
| Python | Data preparation and forecasting pipeline |
| Pandas | Data processing |
| NumPy | Numerical calculations |
| Scikit-learn | Machine learning models |
| SciPy | Statistical calculations |
| Supabase | Database and backend storage |
| PostgreSQL | Relational database |
| Node.js | JavaScript testing |
| Pytest | Python testing |
| Git | Version control |
| GitHub | Source code hosting and collaboration |

## 8. Project Structure

```text
ricecast-ph/
├── web/
│   ├── index.html
│   ├── app.html
│   ├── css/
│   │   ├── overview.css
│   │   ├── styles.css
│   │   └── topbar.css
│   ├── js/
│   │   ├── config.js
│   │   ├── logic.js
│   │   ├── data.js
│   │   ├── overview.js
│   │   ├── app.js
│   │   ├── topbar.js
│   │   └── lang.js
│   ├── data/
│   └── images/
│       └── logo.png
├── data/
│   ├── 2M4ARN01.csv
│   └── processed/
├── results/
│   ├── well-milled/
│   └── special/
├── ricecast/
├── scripts/
│   ├── prepare_data.py
│   ├── train.py
│   ├── export_web_data.py
│   └── export_supabase_commodities.py
├── tests/
│   ├── test_data.py
│   ├── test_models.py
│   ├── test_commodities.py
│   └── web/
├── docs/
├── verify_supabase.py
├── requirements.txt
├── run.bat
├── .env.example
├── README.md
└── GUIDE.md
```

## 9. Quick Start

### Requirements

- Python 3.10 or later.
- Node.js 18 or later for website tests.
- Git.
- A modern web browser.

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Prepare the Data and Generate Results

```bash
python scripts/prepare_data.py data/2M4ARN01.csv
python scripts/train.py
python scripts/export_web_data.py
python scripts/export_supabase_commodities.py
```

On Windows, use the project's own Python, for example `.\.venv\Scripts\python.exe scripts\train.py`.

The scripts prepare the PSA data, train and evaluate the forecasting methods, export the website data files, and write the SQL that brings the Supabase database up to date.

### Run the Tests

```bash
python -m pytest -q
node --test tests/web/logic.test.js
node tests/web/smoke.js
node tests/web/overview_smoke.js
```

### Run the Website Locally

```bash
python -m http.server 5500 --directory web
```

Open:

- Overview: `http://localhost:5500`
- Dashboard: `http://localhost:5500/app.html`

On Windows, `run.bat` can also be used to start the local server.

## Updating "Where to Buy Cheaper in Cebu" (every week)

Prices come from DA-7 (Department of Agriculture, Central Visayas). DA-7 checks rice prices in public markets and posts a "Weekly Price Watch" for each market on its official Facebook page. Use only Cebu markets (Dao and Cogon are in Tagbilaran, Bohol).

1. Open the newest DA-7 Price Watch post.
2. Open `data/cebu_markets.csv` in Excel or VS Code. Add one row per market, kind of rice and origin:
   `date,market,city,kind,origin,low,average,high,source_url`
   - `date`: the last day of the Price Watch week, like `2026-12-11` for Dec 7-11
   - `low`, `average`, `high`: the LOW, AVG. and HIGH columns
   - `kind`: `regular`, `well-milled`, `premium` or `special`
   - `origin`: `local`, `imported`, or empty
   - `source_url`: the link to the DA-7 post
   Old rows can stay. The website only uses the newest price for each market.
3. (Optional) Government cheap-rice outlets go in `data/cebu_rice_outlets.csv`.
4. Run: `.\.venv\Scripts\python.exe scripts\update_cebu_markets.py`
   It checks every row (typos, wrong dates, prices outside PHP 15-150) and writes `web/data/cebu_markets.json`. If a row is wrong, nothing is changed.
5. Commit and push. Netlify updates the site.

How the website keeps prices honest: prices up to 7 days old are shown normally, 8 to 30 days old are faded with a "days ago" warning, and prices older than 30 days are hidden.

### Faster: read the posters automatically (optional)

`scripts/read_price_watch.py` reads the DA-7 poster images with OCR (Tesseract) so the prices do not have to be typed.

1. One-time setup: install Tesseract OCR (https://github.com/UB-Mannheim/tesseract/wiki), then `.\.venv\Scripts\python.exe -m pip install pytesseract pillow`
2. Save that week's Cebu market posters into a folder, e.g. `data\price_watch\2026-12-11\`
3. Run `.\.venv\Scripts\python.exe scripts\read_price_watch.py data\price_watch\2026-12-11`. It prints every price it read, skips markets outside Cebu (Cogon and Dao are in Tagbilaran, Bohol) and writes `data\price_watch_draft.csv`. Rows marked CHECK look unusual.
4. Compare the printed prices with the posters and fix any mistake in the draft. In our test on the Dec 7-11, 2026 posters, 37 of 40 rows were read exactly right; the 3 mistakes were on the blurriest images. A person must always check.
5. Run it again with `--add`, then run `scripts\update_cebu_markets.py` and push.

## 10. Updating the Database

The website reads historical prices from the Supabase table `rice_historical_prices`.

To update the database:

1. Run the data preparation and forecasting pipeline.
2. Run `scripts/export_web_data.py`.
3. Run `scripts/export_supabase_commodities.py` when adding or updating the additional commodities.
4. Review the generated SQL files.
5. Execute the appropriate SQL in the Supabase SQL Editor as the project owner.
6. Verify the updated records.
7. Test the website using the updated data.

The website uses exported JSON files for forecasts and model performance information. Regenerate these files whenever the verified model results change.

## 11. Adding More Places

The data pipeline can process additional locations available in the PSA dataset.

To add another province:

1. Download the same PSA OpenSTAT table again with the new province ticked, and replace `data/2M4ARN01.csv`.
2. Update `ricecast/config.py` only if the province must be skipped or renamed (`SERIES = None` processes every place in the file).
3. Run the four scripts: `prepare_data.py`, `train.py`, `export_web_data.py`, and `export_supabase_commodities.py`.
4. Run `results/supabase_new_commodities.sql` in the Supabase SQL Editor, then `py verify_supabase.py`.
5. Optional: give the place a label, note, and colour under `LOCATIONS` in `web/js/config.js` (otherwise a colour is chosen automatically).
6. Run the tests and check the new place in Location, Compare, and Compare Kinds of Rice.

Bohol was added this way in December 2026. Bohol and Cebu are the two provinces of Central Visayas (Region VII) since Negros Oriental and Siquijor moved to the Negros Island Region in June 2024 (RA 12000). The website shows each province separately; it does not compute a regional average.

## 12. Configuration and Security

- `web/js/config.js` contains the publishable Supabase key used by the website.
- Public database access must remain read-only.
- Never commit `.env` files.
- Never place a service-role key or database password in frontend code.
- Use `.env.example` as the template for local environment configuration.
- Keep privileged database operations on the authorized server or administrative side.

## 13. Limitations

RICECAST-PH has the following limitations:

- PSA prices are averages from selected survey outlets, not live prices from every individual store.
- Forecasts use historical prices and cannot anticipate policy changes, weather disturbances, import decisions, or unexpected supply disruptions.
- Each series has approximately 107 monthly observations, which limits the amount of information available to the models.
- The model comparison uses a specific historical testing period. Results may change as new observations become available.
- Some Cebu prices have month-to-month changes above 15%. These observations are flagged for review but retained.
- Cebu special rice has a considerably higher recorded price than the national average.
- The Overview page currently focuses on regular-milled rice, while the Dashboard supports all three rice types.
- The system does not include an automatic PSA upload interface.
- Model training and website data exports are performed manually.
- Print Report uses the browser's print functionality. A separate PDF report generator is not implemented.

Forecasts are estimates for educational and analytical purposes. They are not substitutes for official price announcements.

## 14. Acknowledgment

RICECAST-PH uses publicly available historical retail price information from the Philippine Statistics Authority (PSA) OpenSTAT.

All historical observations, data transformations, model outputs, and generated forecasts are traceable to the source dataset and project scripts.

**RICECAST-PH — Understanding rice price trends through data and machine learning.**