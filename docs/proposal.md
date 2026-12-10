# Project Proposal

**Project Title:** RICECAST-PH: Machine Learning Analysis and Forecasting of Regular-Milled Rice Retail Prices in the Philippines and Cebu

**Project Type:** Web Development Application with AI  
**Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B

## 1. Technology Stack and Tools
- **Languages:** Python
- **Data and ML:** pandas, NumPy, scikit-learn (Linear Regression, Random Forest Regression), SciPy (exponential smoothing optimisation)
- **Web application:** Streamlit (multi-page), Plotly charts, matplotlib (report charts)
- **Data source:** Philippine Statistics Authority (PSA) OpenSTAT, 2018-based retail price series
- **Version control and hosting:** Git and GitHub, Streamlit Community Cloud
- **Testing:** pytest

## 2. Main Features
1. **Dashboard:** latest Philippines and Cebu prices, month and year change, trend label, Cebu gap, next-month estimate.
2. **Historical data:** monthly records from January 2018, filter by year and series, search, CSV download.
3. **Trend analysis:** monthly trend, year-by-year comparison, percentage change between selected months, Cebu vs Philippines gap and correlation.
4. **AI price forecast:** 1 to 3 month estimates with prediction ranges, actual-vs-predicted backtest chart, model comparison table.
5. **Reports:** printable report with history, comparison, forecast, and model performance, plus CSV exports.
6. **Data and method page:** source, data-quality checks, method, and limitations.

## 3. AI Component
- **Algorithms:** Linear Regression and Random Forest Regression (supervised machine learning), compared with damped-trend exponential smoothing and three baselines (naive, naive with drift, seasonal naive).
- **AI service/API:** none. Models are trained by the team on official PSA data using scikit-learn; no external AI API is used.
- **Purpose:** prediction. The system estimates the next 1 to 3 monthly average retail prices of regular-milled rice for the Philippines and for Cebu.
- **Evaluation:** walk-forward backtesting on chronological data, MAE, RMSE and MAPE, compared against a last-price baseline.

## 4. Dataset
PSA OpenSTAT, "Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period". Rice, Regular-Milled, 1 KG; Geolocation: Philippines and Cebu; monthly, January 2018 to the latest available month; PHP per kg. Verified complete (no missing months) for both areas.

## 5. Deployment / Hosting Platform
Streamlit Community Cloud (free), deployed from a GitHub repository. Instructors can open the public link without installing anything.
