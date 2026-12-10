# RICECAST-PH
### Analysis and Forecasting of Regular-Milled Rice Retail Prices in the Philippines and Cebu

RICECAST-PH is a web-based rice price analysis and forecasting application that uses official Philippine Statistics Authority (PSA) OpenSTAT data and machine learning models to examine historical retail rice prices and estimate future price movements.

The project focuses on **regular-milled rice (1 kg)** in the **Philippines** and **Cebu**. It aims to make historical price information easier to understand through interactive visualizations, location comparisons, and machine-learning-based forecasts.

No external AI API is used. The forecasting component relies on Python-based machine learning and statistical methods. Historical data and forecast results are stored in a Supabase database.

**Live Application:** _To be added after deployment._

**GitHub Repository:** https://github.com/kailamee/ricecast-ph

**Team Members:**
- Kyla May Mangubat
- Alien Rey Largo

**Section:** BSIT 3-B  
**Project Track:** Web Development Application with AI (Machine Learning Prediction Model)

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Project Objectives](#project-objectives)
3. [Features](#features)
4. [Data Source and Dataset](#data-source-and-dataset)
5. [AI and Machine Learning Component](#ai-and-machine-learning-component)
6. [Database and Storage](#database-and-storage)
7. [Technology Stack](#technology-stack)
8. [Project Structure](#project-structure)
9. [Installation and Local Setup](#installation-and-local-setup)
10. [Environment Configuration](#environment-configuration)
11. [Data Preparation and Model Training](#data-preparation-and-model-training)
12. [Deployment](#deployment)
13. [Updating the Dataset and Forecasts](#updating-the-dataset-and-forecasts)
14. [Project Development Roadmap](#project-development-roadmap)
15. [Limitations](#limitations)
16. [Team](#team)

---

## Project Overview

Rice is one of the Philippines' most important staple commodities. Changes in its retail price directly affect household expenses and food affordability.

RICECAST-PH addresses the need for accessible rice price information by collecting and analyzing historical retail prices from PSA OpenSTAT. It provides users with an overview of price movements in the Philippines and Cebu and uses machine learning to estimate future prices.

The application combines data processing, statistical analysis, interactive visualization, and machine learning in a centralized web-based platform.

The system is intended for educational, analytical, and informational purposes. Its forecasts are estimates and should not be treated as guaranteed market prices.

## Project Objectives

The project aims to:

- Collect and organize official historical regular-milled rice retail price data.
- Analyze monthly and yearly price movements in the Philippines and Cebu.
- Provide interactive charts and comparisons between locations.
- Apply machine learning techniques to forecast future rice prices.
- Present forecast results in an accessible web-based dashboard.
- Store historical data and forecast records in a centralized database.
- Support data-driven understanding of rice price trends.

## Features

The application is organized into the following pages and functional areas:

| Page | Description |
|---|---|
| **Main Overview** | Serves as the landing page of RICECAST-PH. Introduces the system, its objectives, available features, data source, and forecasting process. Provides an entry point to the actual application through the Explore the Dashboard button. |
| **Dashboard** | Provides an overview of the latest available rice prices, price changes, trend indicators, Cebu price gap, and forecast estimates. |
| **Historical Data** | Allows users to explore historical prices, filter by location and year, search records, and download data as CSV. |
| **Trend Analysis** | Visualizes monthly and yearly price movements, percentage changes, and comparisons between Cebu and the Philippines. |
| **Price Forecast** | Presents machine-learning-based price estimates, forecast ranges, actual-versus-predicted comparisons, and model evaluation results. |
| **Reports** | Provides printable HTML reports and downloadable CSV data. |
| **Data and Method** | Explains the dataset source, data preparation, methodology, validation checks, and limitations. |

### Application Navigation and Branding

The application uses a separate landing-page and dashboard-navigation experience.

- **Landing Page:** The Main Overview is displayed first when users open the application. It is contained in `streamlit_app.py` and introduces RICECAST-PH before users enter the actual application.
- **Explore the Dashboard:** A button on the Main Overview takes users to the Dashboard.
- **Custom Sidebar:** The actual application uses a customized sidebar with the RICECAST-PH logo and system name at the upper-left.
- **Main Overview Link:** A separate navigation link allows users to return to the landing page without placing Overview among the regular application pages.
- **Page Navigation:** Dashboard, Historical Data, Trend Analysis, Price Forecast, Reports, and Data and Method are displayed with individual navigation icons.
- **Visual Identity:** The application uses a green-and-gold visual identity associated with the RICECAST-PH logo.

The landing page and actual application navigation are managed through Streamlit's multipage navigation functionality.

*Feature availability depends on the current application implementation and integration stage.*

## Data Source and Dataset

**Primary Source:** Philippine Statistics Authority (PSA), OpenSTAT.

**Dataset/Table:** "Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period" (2018-based series).

**Dataset Details:**

| Attribute | Description |
|---|---|
| Commodity | Rice, Regular-Milled |
| Unit | 1 kilogram |
| Locations | Philippines and Cebu |
| Frequency | Monthly |
| Price Unit | Philippine Peso (PHP) per kilogram |
| Historical Coverage | January 2018 – November 2026 |
| Total Historical Records | 214 |
| Records per Location | 107 |

The dataset contains monthly retail price observations for the selected commodity and locations.

Annual aggregate rows are excluded from the monthly analysis.

### Data Quality Checks

The data preparation process checks for:

- Missing observations and gaps.
- Duplicate records.
- Unusual price movements.
- Invalid or unexpected values.
- Proper date ordering and monthly frequency.

Data preparation is handled by:

` scripts/prepare_data.py `

The generated data-quality report is saved to:

`data/processed/data_quality.json`

The processed historical dataset is saved to:

`data/processed/prices.csv`

The original PSA dataset should be preserved separately from processed files.

## AI and Machine Learning Component

RICECAST-PH uses supervised time-series regression and statistical forecasting methods to estimate future regular-milled rice retail prices.

The machine learning component is developed in Python. It does not depend on an external generative AI API.

### Implemented Linear Regression Model

The initial forecasting model implemented in RICECAST-PH uses Linear Regression from Scikit-learn.

Separate models were trained for Cebu and the Philippines using historical monthly rice prices retrieved from Supabase.

**Model Features:**
- Month Number
- Previous Price

**Target Variable:**
- Current Monthly Rice Price

The model was trained using 106 observations per location after preparing the previous-month price feature.

**Model Evaluation Results:**

| Location | MAE | RMSE |
|---|---:|---:|
| Cebu | 1.108 | 1.417 |
| Philippines | 1.099 | 1.353 |

The evaluation metrics are measured in PHP per kilogram.

**December 2026 Forecast Results:**

| Location | Previous Price | Predicted Price |
|---|---:|---:|
| Cebu | ₱49.37 | ₱49.30 |
| Philippines | ₱49.80 | ₱49.94 |

These results represent the currently implemented Linear Regression forecasting model. Additional candidate models and forecasting methods may be implemented and evaluated in future development.

### Forecasting Problem

The forecasting task estimates the next one to three months of rice prices using previously observed monthly prices.

### Models and Baselines

The project modeling pipeline includes the following candidate approaches:

**Machine Learning and Statistical Models**
- Linear Regression
- Random Forest Regression (Scikit-learn)
- Damped-trend Exponential Smoothing (custom implementation using SciPy)

**Baseline Models**
- Naive Forecast
- Naive Forecast with Drift
- Seasonal Naive Forecast

### Feature Engineering

The model features include:

- Previous monthly price changes.
- Three-month momentum.
- Six-month momentum.
- Calendar month represented through sine and cosine transformations.

The target variable is the next month's price change.

For multi-month forecasting, predictions are fed back recursively into the forecasting process.

Only information available before each prediction is used.

### Model Evaluation

The intended evaluation methodology uses walk-forward (rolling-origin) backtesting instead of randomly shuffled train-test splits.

The evaluation begins after an initial 36-month training period.

Performance metrics include:

- Mean Absolute Error (MAE).
- Root Mean Squared Error (RMSE).
- Mean Absolute Percentage Error (MAPE).
- RMSE relative to the naive baseline.

The model-selection procedure compares the one-month RMSE of the candidate models for each location. If a baseline performs better than the machine learning models, that result should be reported honestly.

### Forecast Ranges

An 80% prediction interval is calculated using the selected model's historical backtest errors at the corresponding forecast horizon.

### Existing Recorded Forecast Results

The Supabase database currently contains the following December 2026 forecast records:

| Location | Previous Price | Predicted Price | Algorithm |
|---|---:|---:|---|
| Cebu | ₱49.37 | ₱49.30 | Linear Regression |
| Philippines | ₱49.80 | ₱49.94 | Linear Regression |

These are the existing recorded forecast results, not guaranteed future retail prices.

**Important:** The recorded December 2026 forecasts should not be confused with the complete candidate-model comparison pipeline. Model comparisons, performance metrics, forecast intervals, and multi-month forecasts should only be presented as available application features when supported by the implemented code and verified results.

## Database and Storage

RICECAST-PH uses Supabase, powered by PostgreSQL, for centralized storage of historical rice prices and forecast results.

**Supabase Project:** RICECAST-PH

### Forecast Database Integration

The trained Python forecasting models are connected to Supabase through a Supabase Edge Function named `save-rice-forecasts`.

The integration process is as follows:

1. Retrieve the 214 historical rice price records from Supabase.
2. Prepare the historical data for model training.
3. Train separate Linear Regression models for Cebu and the Philippines.
4. Generate the December 2026 price forecasts.
5. Send the generated forecast results to the Supabase Edge Function.
6. Validate the submitted forecast data.
7. Save the results to the `rice_price_forecasts` table.

The Edge Function uses a custom authentication token and server-side Supabase credentials to protect database write operations.

The integration was successfully tested, and both forecast records were verified in the Supabase database.

### Database Tables

#### 1. `rice_historical_prices`

Stores historical monthly rice retail prices.

| Column | Type | Description |
|---|---|---|
| id | BIGINT | Primary key |
| location | TEXT | Philippines or Cebu |
| commodity | TEXT | Rice commodity |
| price_date | DATE | Historical observation date |
| price | NUMERIC(10,2) | Price per kilogram |
| created_at | TIMESTAMPTZ | Record creation timestamp |

Unique constraint:

`UNIQUE (location, commodity, price_date)`

Current records: **214**

#### 2. `rice_price_forecasts`

Stores machine learning forecast results.

| Column | Type | Description |
|---|---|---|
| id | BIGINT | Primary key |
| location | TEXT | Philippines or Cebu |
| commodity | TEXT | Rice commodity |
| forecast_month | DATE | Forecasted month |
| previous_price | NUMERIC(10,2) | Previous observed price |
| predicted_price | NUMERIC(10,2) | Forecasted price |
| algorithm | TEXT | Forecasting algorithm |
| generated_at | TIMESTAMPTZ | Forecast generation timestamp |

Unique constraint:

`UNIQUE (location, commodity, forecast_month)`

Current records: **2**

### Database Security

Row Level Security (RLS) is enabled on both tables.

Current access configuration:

- Anonymous users: SELECT access.
- Authenticated users: SELECT access.
- Public users: No direct INSERT, UPDATE, or DELETE privileges.
- Service role: Privileged database operations.

Database access and read-only permissions have been tested using the project's Supabase verification script.

Sensitive credentials must never be committed to the public repository.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Main programming language |
| Streamlit | Web application framework |
| Supabase | Database and backend storage |
| PostgreSQL | Relational database |
| Pandas | Data processing and manipulation |
| NumPy | Numerical computations |
| Scikit-learn | Machine learning models |
| SciPy | Statistical and forecasting calculations |
| Matplotlib | Data visualization |
| Plotly | Interactive charts |
| Pytest | Automated testing |
| Git | Version control |
| GitHub | Source code hosting and collaboration |

## Project Structure

```text
ricecast-ph/
│
├── streamlit_app.py
│
├── assets/
│   └── RICECAST-PH_logo.png
│
├── pages/
│   ├── 0_Dashboard.py
│   ├── 1_Historical_Data.py
│   ├── 2_Trend_Analysis.py
│   ├── 3_Price_Forecast.py
│   ├── 4_Reports.py
│   └── 5_Data_and_Method.py
│
├── ricecast/
│   ├── data.py
│   ├── models.py
│   ├── evaluate.py
│   ├── forecast.py
│   ├── analysis.py
│   ├── report.py
│   ├── ui.py
│   └── config.py
│
├── scripts/
│   ├── prepare_data.py
│   └── train.py
│
├── tests/
│   └── Unit tests and fixture data
│
├── data/
│   ├── raw/
│   └── processed/
│       ├── prices.csv
│       └── data_quality.json
│
├── results/
│   ├── Backtesting results
│   ├── Forecast results
│   └── summary.json
│
├── docs/
│   └── Project proposal and presentation notes
│
├── .streamlit/
│   └── config.toml
│
├── requirements.txt
├── .gitignore
├── README.md
├── GUIDE.md
└── verify_supabase.py
```

*This structure describes the project's intended organization. Refer to the actual repository for the current file inventory.*

## Installation and Local Setup

### Prerequisites

Install the following before running the application:

- Python 3.10 or a compatible version supported by the project dependencies.
- Git.
- A code editor or IDE, such as Visual Studio.
- Access to the RICECAST-PH GitHub repository.

### 1. Clone the repository

```bash
git clone https://github.com/kailamee/ricecast-ph.git
cd ricecast-ph
```

### 2. Create a virtual environment

**Windows PowerShell:**

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, use:

```powershell
.venv\Scripts\activate.bat
```

**macOS/Linux:**

```bash
python -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure the environment

Set up the required Supabase credentials as described in the Environment Configuration section.

### 5. Run the application

```bash
streamlit run streamlit_app.py
```

The application should open in the default browser.

The application opens on the Main Overview landing page. Select **Explore the Dashboard** to enter the main application and access the sidebar navigation.

### 6. Run automated tests

```bash
python -m pytest -q
```

## Environment Configuration

The application may use environment variables or Streamlit secrets to access Supabase.

For local development, a `.env` file can be used when supported by the application.

Example:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_KEY=your_public_or_publishable_key
```

For Streamlit deployment, configure the corresponding values through the application's secrets settings.

**Security requirements:**

- Never upload `.env` to GitHub.
- Never place a service-role key in frontend code.
- Never expose database passwords or private credentials.
- Use the minimum permissions necessary for each operation.
- Keep privileged database operations on the server side.

The actual environment variable names must match those used in the application code.

## Data Preparation and Model Training

The project includes scripts for preparing the PSA dataset and running the machine learning pipeline.

### 1. Prepare the historical dataset

Place the downloaded PSA CSV in:

`data/raw/`

Then run:

```bash
python scripts/prepare_data.py data/raw/<psa_file>.csv
```

This process prepares the monthly historical records and generates a data-quality report.

### 2. Train and evaluate the models

Run:

```bash
python scripts/train.py
```

The script is responsible for executing the model training and evaluation workflow defined in the project.

Generated results are stored in the `results/` directory.

### 3. Review the generated outputs

Review the processed dataset, data-quality report, backtesting results, and forecast summaries before using them in the application.

Do not replace existing verified results without reviewing the changes.

## Deployment

The intended hosting platform is **Streamlit Community Cloud**.

Deployment procedure:

1. Ensure the application runs locally.
2. Commit the required project files to GitHub.
3. Open Streamlit Community Cloud.
4. Connect the `kailamee/ricecast-ph` GitHub repository.
5. Select the `main` branch.
6. Set the main application file to:

   `streamlit_app.py`

7. Configure the required secrets.
8. Deploy the application.
9. Test the deployed URL.

The processed dataset and model results must be included in the repository if the deployed application reads those files directly.

If the application uses Supabase for live retrieval, ensure its credentials are configured securely in Streamlit secrets.

**Live Application URL:** To be added after successful deployment.

## Updating the Dataset and Forecasts

When a new PSA monthly dataset becomes available:

1. Download the updated PSA OpenSTAT CSV.
2. Place the file in `data/raw/`.
3. Run the data preparation script.
4. Review the generated data-quality report.
5. Execute the model training and evaluation workflow as required.
6. Review the updated forecast results.
7. Update the appropriate database records when database integration is implemented.
8. Test the application.
9. Commit and push the verified changes to GitHub.

The deployment platform can automatically redeploy the application after changes are pushed, provided automatic deployment is enabled.

Forecast records should respect the database's unique constraints to prevent duplicate entries.

## Project Development Roadmap

The project is being developed in phases.

| Phase | Description | Status |
|---|---|---|
| Phase 1 | Project conceptualization, dataset preparation, and initial machine learning development | Completed |
| Phase 2 | Supabase database setup, historical data import, forecast storage, security checks, and GitHub setup | Completed |
| Phase 3 | Frontend development, landing page, custom navigation, dashboard, charts, location selector, forecast display, and About page | In Progress |
Phase 4 | Model integration, forecast generation, and database updates | Completed |
| Phase 5 | Testing, deployment, documentation, and final presentation | Pending |

### Phase 3: Frontend Development

Planned features:

- Main Overview landing page.
- Custom sidebar navigation and RICECAST-PH branding.
- Dashboard.
- Latest rice price display.
- Predicted rice price display.
- Historical price charts.
- Cebu and Philippines location selector.
- Forecast information.
- Model performance section.
- About the System page.

### Phase 4: Model Integration

Planned features:

- Make the trained Python models usable by the application.
- Retrieve historical prices from Supabase.
- Connect the forecasting process to the database.
- Generate forecasts when updated data becomes available.
- Save forecast results to Supabase.
- Display updated forecasts on the dashboard.

## Limitations

RICECAST-PH has several limitations:

- PSA retail prices are survey-based averages from selected outlets and may not represent every individual retailer.
- Cebu's monthly price series may show more variability than the national series.
- The models cannot directly account for unexpected policy changes, import restrictions, weather disturbances, supply disruptions, or other external market events.
- The available dataset contains approximately 100 monthly observations per location, which limits the amount of historical information available for training.
- Simple forecasting baselines can perform competitively against more complex models.
- Forecasts are estimates based on historical patterns and are not guaranteed future prices.
- Model performance may change as new observations become available.

The system is intended for educational and analytical purposes, not as a substitute for official price announcements or professional market advice.

## Team

**RICECAST-PH Development Team**

| Name | Role |
|---|---|
| Kyla May Mangubat | Project Development |
| Alien Rey Largo | Project Development |

**Program:** Bachelor of Science in Information Technology  
**Section:** BSIT 3-B

---

## Acknowledgment

This project uses publicly available historical retail price information from the Philippine Statistics Authority (PSA) OpenSTAT.

All historical observations, data transformations, model outputs, and generated forecasts should be traceable to their corresponding source data and project code.

**RICECAST-PH — Understanding rice price trends through data and machine learning.**