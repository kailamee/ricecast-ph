# Project Proposal

**Project Title:** RICECAST-PH: Machine Learning Analysis and Forecasting of Rice Retail Prices in the Philippines and Cebu

**Project Type:** Web Development Application with AI
**Team:** Kyla May Mangubat and Alien Rey Largo, BSIT 3-B

## 1. Technology Stack and Tools
- **Data and machine learning:** Python, pandas, NumPy, scikit-learn (Linear Regression, Random Forest Regression), SciPy (exponential smoothing optimisation)
- **First experiment:** Google Colab (Linear Regression, regular-milled rice). The final pipeline is in `scripts/` and `ricecast/`.
- **Website:** HTML, CSS and JavaScript (static website), Chart.js for charts
- **Database:** Supabase (PostgreSQL) with Row Level Security: the public can read only
- **Feedback by email:** EmailJS (Web3Forms as a backup)
- **Data source:** Philippine Statistics Authority (PSA) OpenSTAT, 2018-based retail price series
- **Version control and hosting:** Git and GitHub; Netlify (static hosting, publish folder `web`)
- **Testing:** pytest (Python) and Node.js tests (website)

## 2. Main Features
1. **Home page:** latest prices, a price chart, the next-month estimate, and a link to the dashboard.
2. **Dashboard:** latest price, next-month estimate, three-month trend, year-to-year change, price chart, CSV download, print report.
3. **Price History:** highest, lowest and average price, yearly and monthly records, full records, CSV download.
4. **Price Changes:** three-month direction and average price by year or by month.
5. **Compare Places and Compare Kinds of Rice:** side-by-side charts and price differences.
6. **Next 3 Months:** estimates for the next three months, each with an 80% likely range and a step-by-step explanation.
7. **Forecast Accuracy:** how far off each method usually was in testing, and why the selected method was chosen.
8. **Help and Support:** search, glossary, guided tour, About, Privacy and Terms, Send Feedback.
9. **English and Filipino** on every page.

## 3. AI Component
- **Algorithms:** Linear Regression and Random Forest Regression (supervised machine learning), compared with damped-trend exponential smoothing and three baselines (naive, naive with drift, seasonal naive).
- **AI service/API:** none. The models are trained by the team on official PSA data using scikit-learn. No generative AI and no external AI API are used.
- **Purpose:** prediction. The system estimates the monthly average retail price of rice for the next 1 to 3 months, for each place and kind of rice.
- **Features:** price changes over the last 1, 2 and 3 months, 3- and 6-month momentum, and the calendar month. The models predict the change in price, not the price itself.
- **Evaluation:** walk-forward backtesting (70 one-month test forecasts per series), MAE, RMSE and MAPE, compared with the last-price baseline. A machine-learning model is used only if it beats the baseline.
- **Why up to 3 months only:** in testing, errors grew every month, and after 3 months the model no longer beat the last-price baseline.

## 4. Dataset
PSA OpenSTAT, "Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period". Rice, Regular-Milled, 1 KG; Rice, Well-Milled, 1 KG; Rice, Special, 1 KG. Geolocation: Philippines and Cebu. Monthly, January 2018 to November 2026 (107 months per place and kind of rice, 642 records in total), PHP per kg. Checked for missing months, duplicates, zero or negative prices, and large jumps.

## 5. Deployment / Hosting Platform
Netlify (free), deployed from the GitHub repository with `web` as the publish folder. Price history is read from Supabase. If the database cannot be reached, the website shows a saved copy of the same PSA records.

## 6. Changes From the Original Plan
- **Streamlit was replaced by a static HTML/CSS/JavaScript website** with Chart.js. This allowed a custom design, faster pages, English and Filipino, and free hosting on Netlify.
- **Supabase was added** as an online database for the price history, with read-only public access.
- **Well-milled and special rice were added** from the same PSA table.
- **The first model was built in Google Colab** with Linear Regression. It did not beat the last-price baseline for the Philippines, so the final pipeline compares six methods with walk-forward testing.