# RICECAST-PH

**Rice Price Analysis and Forecasting for the Philippines, Bohol and Cebu**

RICECAST-PH is a web application that turns official Philippine Statistics Authority (PSA) monthly retail prices of rice into charts, place comparisons, trend labels, and estimates for the next 3 months. It covers three kinds of rice from the same PSA table: **regular-milled, well-milled, and special rice (1 kg)**. Each estimate comes from a model that was tested against past data. The project uses no generative AI and no external AI API.

- **Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B
- **Track:** Web Development Application with AI (machine-learning prediction model)
- **Development:** first experiment with Linear Regression in Google Colab; the final pipeline is in `scripts/` and `ricecast/`
- **Live application:** https://ricecast-ph.netlify.app
- **Repository:** https://github.com/kailamee/ricecast-ph

## What the Project Does

| Page | Purpose |
|---|---|
| Overview (`index.html`) | Introduces the system and shows the latest regular-milled prices with a price chart, the next-month estimate, and a Send Feedback pop-up |
| Dashboard (`app.html`) | Latest price, next-month estimate, three-month trend, year-to-year change, latest prices side by side with the price difference when comparing, price chart (actual prices in the place colour, estimates in purple), Download CSV, Print Report. **Compare Kinds of Rice** shows regular-milled, well-milled and special rice for 1 to 3 places, each place in its own small chart on the same price scale. A short guided tour is offered on the first visit |
| Price History | Highest, lowest and average price, then the price chart for the date range; yearly records (click a row to see that year's months); View Full Records (every month in the date range, grouped by year with each year's average, printable); CSV download |
| Price Changes | Three-month direction for each selected place and the average price By Year or By Month. Partial years are flagged |
| Next 3 Months | One card per forecast month with its likely range (80%), the chart, and two closed-by-default explanations: what the likely range means, and how the estimate was calculated step by step with the real numbers. Places that use the last price get a short note explaining why all 3 months show the same estimate. Print Report |
| Forecast Accuracy | How far off each method usually was, using the technical method names (Naive, Naive with Drift, Seasonal Naive, Damped-Trend Exponential Smoothing, Linear Regression, Random Forest Regression). Simple rules have a short plain-language line under their name. Each method has a one-line "Guess =" rule and its next-month estimate. Dropdowns explain The Methods We Compared (Simple Rules, Statistical Model, Machine Learning) and How We Tested. Technical scores (MAE, RMSE, MAPE) are under "Technical details" |
| Help and Support | Help and Glossary (search, common questions, glossary dropdown, Take the Tour), About, Privacy and Terms, Send Feedback |

### Language

The language menu (English / Filipino) on the home page and in the dashboard top bar changes every page to Filipino. The choice is shared, so a visitor who picks Filipino on the home page also gets the dashboard in Filipino.

Each visit from the home page starts the dashboard on the Philippines and asks once whether the visitor wants the guided tour. Dashboard translations are in `web/js/lang.js`; home page translations are in `web/js/overview.js`.

### Top bar controls

- **Location** sets the one place that the dashboard numbers describe (the current location). Choosing another place replaces it.
- **Commodity** (leaf icon) chooses the kind of rice: regular-milled, well-milled, or special. Every page, the CSV download and the printed report follow this choice. The choice is remembered on the next visit.
- **Date range** sets the period shown on the dashboard chart, with a separate Year and Month for *From* and *To*. The headline values always use the newest month.
- **Compare** adds up to 2 more places to the current location with *Compare Against* (3 places at most). Each place under *Shown on the Chart* has an × to remove it. The gap column measures the difference against the Philippines when it is shown, otherwise against the current location.
- **Search** (magnifier, or Ctrl+K) finds pages, places, kinds of rice, glossary words and actions.
- The badge on the right shows **Live Data** when prices come from the database, or **Saved copy** when the website uses the exported copy of the same PSA records.

## Data Definitions

- **Retail price:** the price at which retailers sell rice to consumers in the marketplace, per kilogram. This is not a farmgate price (paid to farmers for palay) or a wholesale price (paid by stores to traders).
- **Monthly average:** PSA collects prices through its Retail Price Survey in selected markets and publishes a monthly average for each place.
- **Places:** the Philippines (national average), and Bohol and Cebu, the two provinces of Central Visayas (Region VII) since Negros Oriental and Siquijor moved to the Negros Island Region in June 2024 (RA 12000). Each province is shown separately; the system does not compute a regional average.

## Method in Brief

1. **Data:** PSA OpenSTAT, *Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (2018-based series, table 2M4ARN01). Three commodities: Rice, Regular-Milled, 1 KG; Rice, Well-Milled, 1 KG; Rice, Special, 1 KG. The current download covers the Philippines, Bohol and Cebu, January 2018 to November 2026: 107 monthly records per place and kind of rice, **963 records in total**.
2. **Checks:** missing months, duplicate rows, zero or negative prices, and month-to-month changes above 15% are checked by `scripts/prepare_data.py` for each kind of rice. PSA "Annual" columns and unpublished months (shown as `.`) are excluded. Large changes are flagged and kept, not removed.
3. **Models:** three simple rules (Naive, Naive with drift, Seasonal naive), one statistical model (damped-trend exponential smoothing), and two machine-learning models (Linear Regression and Random Forest Regression, scikit-learn). The machine-learning models predict the monthly price change from earlier changes, three- and six-month momentum, and the calendar month.
4. **Testing:** walk-forward backtest for every place and kind of rice. Each model is trained only on months before each forecast. Testing starts after 36 months, giving 70 one-month test forecasts per series. Nothing is shuffled.
5. **Selection:** for each place and kind of rice, the model with the lowest one-month RMSE is used. A machine-learning model is used only if it beats the last-price baseline (Naive). For Bohol and Cebu, no model beat the baseline for any kind of rice, so the baseline is used.
6. **Likely range (80%):** the selected model's own test errors at each horizon, from the 10th to the 90th percentile, added to the estimate. The range can be wider on one side when past misses were larger in that direction.
7. **Horizon:** estimates go up to 3 months ahead. In testing, errors grew every month, and beyond 3 months the model no longer beat the last-price baseline.

Verified results (`results/summary.json`, `results/well-milled/summary.json`, `results/special/summary.json`):

| Rice | Place | Selected model | MAE | RMSE | MAPE | Baseline RMSE | Estimate for Dec 2026 |
|---|---|---|---:|---:|---:|---:|---:|
| Regular-milled | Philippines | Random Forest Regression | 0.537 | 0.932 | 1.17% | 1.050 | ₱49.87 |
| Regular-milled | Bohol | Naive (last price) | 1.102 | 1.687 | 2.42% | 1.687 | ₱53.41 |
| Regular-milled | Cebu | Naive (last price) | 1.008 | 1.558 | 2.17% | 1.558 | ₱49.37 |
| Well-milled | Philippines | Random Forest Regression | 0.526 | 0.946 | 1.02% | 1.079 | ₱55.71 |
| Well-milled | Bohol | Naive (last price) | 0.848 | 1.152 | 1.70% | 1.152 | ₱57.13 |
| Well-milled | Cebu | Naive (last price) | 1.230 | 2.266 | 2.29% | 2.266 | ₱56.83 |
| Special | Philippines | Random Forest Regression | 0.447 | 0.769 | 0.74% | 0.897 | ₱64.15 |
| Special | Bohol | Naive (last price) | 0.647 | 1.112 | 1.20% | 1.112 | ₱60.81 |
| Special | Cebu | Naive (last price) | 1.550 | 3.278 | 1.54% | 3.278 | ₱89.89 |

For the national series, Random Forest Regression had 11% to 15% lower RMSE than the last-price baseline. These are estimates from past prices. They are not guaranteed market prices.

## Repository Layout

```text
ricecast-ph/
├── web/                          Website (static files, published by Netlify)
│   ├── index.html                Overview page (uses css/overview.css)
│   ├── app.html                  Dashboard (uses css/styles.css and css/topbar.css)
│   ├── css/
│   │   ├── overview.css          Overview page styles
│   │   ├── styles.css            Dashboard styles
│   │   └── topbar.css            Dashboard top bar styles
│   ├── js/
│   │   ├── config.js             Data source, place display settings and feedback keys
│   │   ├── lang.js               English and Filipino for the dashboard
│   │   ├── logic.js              Calculations (tested in Node)
│   │   ├── data.js               Loads Supabase data per kind of rice, falls back to the saved copy
│   │   ├── overview.js           Overview page
│   │   ├── app.js                Dashboard views, Compare Kinds of Rice and the commodity selector
│   │   └── topbar.js             Top bar controls: location, compare, date range, search
│   ├── data/                     Exported JSON (generated, do not edit by hand)
│   └── images/logo.png
├── data/
│   ├── 2M4ARN01.csv              Original PSA download, all three kinds of rice (kept unchanged)
│   └── processed/                Cleaned monthly prices and quality report
│       ├── prices.csv            Regular-milled
│       ├── well-milled/          Well-milled
│       └── special/              Special
├── results/                      Backtest results, forecasts and summary
│   │                             (regular-milled in this folder),
│   │                             Supabase SQL files
│   ├── well-milled/              Well-milled results
│   └── special/                  Special results
├── ricecast/                     Python package
│   ├── config.py                 Settings (kinds of rice, places, reference, backtest options)
│   ├── data.py                   Reads and checks the PSA file
│   ├── analysis.py               Trend, yearly and summary calculations
│   ├── models.py                 Forecasting models
│   ├── evaluate.py               Walk-forward backtest and error measures
│   └── forecast.py               Runs all models and selects the best per place
├── scripts/
│   ├── prepare_data.py           Step 1: raw PSA CSV to clean monthly tables (per kind of rice)
│   ├── train.py                  Step 2: backtest and forecast (per kind of rice)
│   ├── export_web_data.py        Step 3: results to website JSON
│   └── export_supabase_commodities.py
│                                 Step 4: SQL that brings Supabase up to date
│                                 (all places and kinds of rice, prices and forecasts)
├── tests/
│   ├── test_data.py              Python tests: data reading and checks
│   ├── test_models.py            Python tests: models, backtest and no data leakage
│   ├── test_commodities.py       Python tests: three kinds of rice, unchanged regular-milled results
│   ├── make_fake_psa.py          Builds sample PSA files for tests (invented numbers, tests only)
│   └── web/
│       ├── logic.test.js         Node tests: website calculations
│       ├── smoke.js              Node test: every page for every kind of rice with the real data
│       └── overview_smoke.js     Node test: overview page
├── docs/                         Proposal, presentation outline and feedback email template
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
python scripts/export_supabase_commodities.py
python -m pytest -q
node --test tests/web/logic.test.js
node tests/web/smoke.js
node tests/web/overview_smoke.js
python -m http.server 5500 --directory web
```

Then open http://localhost:5500 for the overview, or http://localhost:5500/app.html for the dashboard. On Windows, `run.bat` starts the local server.

On Windows PowerShell, use backslashes in paths and the project's own Python, for example:

```powershell
.\.venv\Scripts\python.exe scripts\prepare_data.py data\2M4ARN01.csv
```

`prepare_data.py` and `train.py` process all three kinds of rice by default. To process one kind only, add `--commodity regular`, `--commodity well-milled`, or `--commodity special`. Training takes about 12 to 15 seconds per series, so a full run of nine series (3 places × 3 kinds of rice) takes about 2 to 3 minutes. Run it from a terminal rather than an editor.

Expected test results: `pytest` reports 14 passed, and each smoke test ends with *All smoke checks passed* or *Landing page checks passed*.

## Updating the Database

The website reads historical prices from the Supabase table `rice_historical_prices`, one kind of rice at a time (`commodity` column). Forecasts and model results come from the exported files in `web/data/`, so the website always matches the verified pipeline output.

When PSA publishes a new month (on Windows, use the project's own Python in `.venv`):

1. Download the new CSV from PSA OpenSTAT (same table and settings) and replace `data/2M4ARN01.csv`.
2. Run the four scripts in order:
   ```powershell
   .\.venv\Scripts\python.exe scripts\prepare_data.py data\2M4ARN01.csv
   .\.venv\Scripts\python.exe scripts\train.py
   .\.venv\Scripts\python.exe scripts\export_web_data.py
   .\.venv\Scripts\python.exe scripts\export_supabase_commodities.py
   ```
3. Open `results/supabase_new_commodities.sql`, paste it into the Supabase SQL Editor, and run it as the project owner **before** pushing. It adds new months for every place and kind of rice, corrects any price PSA revised, and refreshes the forecast rows. Running it twice does no harm, and it stops without changes if the database is not set up as expected.
4. Run `py verify_supabase.py`, then commit and push to GitHub. Netlify redeploys the website.

Public users can only read these tables.

If the database cannot be reached, or has no rows for a kind of rice, the website shows the saved copy of the same PSA records and says so.

## Adding More Places

The pipeline analyses every place in the PSA file by default (`SERIES = None` in `ricecast/config.py`). Bohol was added this way in December 2026. To add another province:

1. Download the same PSA OpenSTAT table again with the new province ticked, and replace `data/2M4ARN01.csv`.
2. Run the four scripts: `prepare_data.py`, `train.py`, `export_web_data.py`, and `export_supabase_commodities.py`.
3. Run `results/supabase_new_commodities.sql` in the Supabase SQL Editor, then `py verify_supabase.py`.
4. Optional: give the place a label, note and colour under `LOCATIONS` in `web/js/config.js`. Otherwise a colour is chosen automatically.
5. Run the tests and check the new place in Location, Compare, and Compare Kinds of Rice. At most 3 places are shown on a chart at the same time.

See `GUIDE.md` for updating the data, configuring the database, and deploying.

## Deployment

The website is hosted on **Netlify** (free plan) at https://ricecast-ph.netlify.app.

- Netlify is connected to this GitHub repository. Branch: `main`. Build command: none. **Publish directory: `web`**.
- Every push to `main` deploys the new version automatically in about a minute.
- On the free plan, each production deploy uses 15 of the monthly 300 credits, so changes are grouped and pushed together.
- New Netlify projects start private; the project was made public with **Make public**.
- Netlify AI features (Agent Runners) are turned off for the team.
- After changing a CSS or JavaScript file, raise its `?v=` number in `app.html` or `index.html` so browsers load the new file.

## Send Feedback by Email

The **Send Feedback** page (dashboard) and the **Send Feedback** pop-up (home page) email each message to the team. No server code is needed. Two free services are supported; the website uses the first one that is set up in `web/js/config.js`:

| Service | Email look | Free limit | Settings in config.js |
|---|---|---|---|
| **EmailJS** (recommended) | Our own RICECAST-PH design (`docs/feedback-email-template.html`) | 200 messages a month | `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY` |
| Web3Forms | Web3Forms' plain layout (custom design is a paid feature) | 250 messages a month | `FEEDBACK_ACCESS_KEY` |

EmailJS setup, in short: create a free account at emailjs.com, add Gmail as an Email Service, create an Email Template (paste `docs/feedback-email-template.html` into the code editor; subject `RICECAST-PH feedback: {{topic}}`; To Email = the team's address; Reply To = `{{reply_email}}`), then copy the Service ID, Template ID and Public Key into `config.js`.

These keys are public by design: they can only send messages to the team's own inbox and cannot read anything. Without any key, Send Feedback falls back to `FEEDBACK_EMAIL` (opens the visitor's email app) or a GitHub issue. The logo in the email loads from the live website.

## Configuration and Security

- `web/js/config.js` holds the **publishable** Supabase key. It can read the public tables and cannot write. Never place a service-role or secret key in `web/`.
- Both tables have Row Level Security with read-only (SELECT) access for public users. `verify_supabase.py` confirms that a public write is rejected.
- The website has no user accounts and collects no personal data. The email address in Send Feedback is optional and only used to reply.
- Only the team changes data, through the Supabase dashboard (its own login) and the SQL files above.
- `.env` is for local Python scripts only. It is listed in `.gitignore`. Copy `.env.example` to `.env` and fill in your values. Never commit `.env`.

## Limitations

- PSA prices are averages from selected survey outlets, not live store prices.
- Forecasts use past prices only. They cannot account for policy changes, weather, import decisions, or supply shocks.
- About 107 monthly observations per series limit what the models can learn.
- The model comparison uses one test period. The selected model's advantage may not hold in future months.
- Some Cebu prices change by more than 15% in one month in the PSA source: regular-milled (January 2022), well-milled (August and September 2021), and special (June 2025). The data-quality check flags these months. They were kept, not removed.
- Cebu special rice is priced much higher than the national average (₱89.89 compared with ₱63.93 in November 2026), so its gaps and errors in pesos are larger. The system shows PSA's prices; it does not explain their causes.
- Bohol and Cebu are shown as separate provinces. Before June 2024, Region VII also included Negros Oriental and Siquijor.
- Updating is manual (download, four scripts, SQL, push). Automatic monthly updates are future work.
- The overview page shows regular-milled rice only. The other kinds are on the dashboard.
- Print Report (Dashboard and Forecast pages) uses the browser's print view with a RICECAST-PH report header. A separate PDF generator is not built.

## References

- Philippine Statistics Authority. *OpenSTAT: Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period* (table 2M4ARN01). https://openstat.psa.gov.ph
- Philippine Statistics Authority. *OpenSTAT Terms of Use* (Open Data, Creative Commons Attribution). https://openstat.psa.gov.ph/Terms
- Breiman, L. (2001). Random Forests. *Machine Learning, 45*(1), 5–32. https://doi.org/10.1023/A:1010933404324
- Hyndman, R. J., & Athanasopoulos, G. *Forecasting: Principles and Practice*. OTexts. https://otexts.com/fpp3/
- Hewamalage, H., Ackermann, K., & Bergmeir, C. (2022). Forecast Evaluation for Data Scientists: Common Pitfalls and Best Practices. arXiv:2203.10716. https://arxiv.org/abs/2203.10716
- Duyapat, C. (2025). Forecasting Philippine Rice Prices: Comparison of Traditional Time Series and Machine Learning Models. *Journal of Mathematics and Statistics Studies*. https://doi.org/10.32996/jmss.2025.6.6.3
- Philippine Statistics Authority (2024). Press release on the June 2024 PSGC update (Negros Island Region, RA 12000). https://psa.gov.ph/system/files/scd/Press-Release-June2024PSGC.pdf

## Acknowledgment

Source data: Philippine Statistics Authority (PSA) OpenSTAT, used under PSA's open data licence (Creative Commons Attribution) with credit to PSA. RICECAST-PH cleans and analyses the data; the original values are unchanged. All figures in the application are traceable to the file `data/2M4ARN01.csv` through `scripts/prepare_data.py`, `scripts/train.py`, and `scripts/export_web_data.py`.