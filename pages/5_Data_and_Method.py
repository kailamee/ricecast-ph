import pandas as pd
import streamlit as st

from ricecast import config, ui

ui.setup("Data and Method")
prices = ui.require_data()
summary, fc = ui.get_results()
q = ui.get_quality()

st.title("Data and method")

st.subheader("Data source")
st.markdown(f"""
- **Publisher:** {config.SOURCE_NAME}
- **Table:** {config.SOURCE_TABLE}
- **Commodity:** {config.COMMODITY}, monthly average retail price in {config.UNIT}
- **Areas:** Philippines (national average) and Cebu
- **Period used:** {q.get('first_month', '?')} to {q.get('last_month', '?')} ({q.get('n_months', len(prices))} months)
- **Link:** [{config.SOURCE_URL}]({config.SOURCE_URL})
""")

st.subheader("Data checks")
if q:
    a, b, c = st.columns(3)
    a.metric("Months", q["n_months"])
    b.metric("Missing months", sum(len(v) for v in q["missing_months"].values()))
    c.metric("Duplicates removed", q["duplicates_removed"])
    st.json(q, expanded=False)
else:
    st.info("Data quality report not found. Run scripts/prepare_data.py.")

st.subheader("How the forecast is made")
st.markdown(f"""
1. **Clean** the PSA file, keep monthly values only (the Annual rows are removed), and check for gaps and duplicates.
2. **Backtest** every model with a walk-forward method. Starting from month {config.MIN_TRAIN_MONTHS}, each model is trained
   only on earlier months and asked to predict the next 1 to {config.MAX_HORIZON} months. Data is never shuffled.
3. **Compare** with MAE and RMSE, and with a simple baseline that repeats the last price.
4. **Select** the model with the lowest one-month RMSE for each series. If the baseline wins, the baseline is used.
5. **Forecast** by retraining the selected model on all months. The range shown is the {int(config.INTERVAL_LEVEL*100)}% range of
   that model's past backtest errors at the same horizon.

| Model | Type | Idea |
|---|---|---|
| Naive (last price) | Baseline | Next month equals this month |
| Naive with drift | Baseline | Continue the average change since the start |
| Seasonal naive | Baseline | Same month last year |
| Exponential smoothing (damped trend) | Statistical | Weighted recent history with a trend that fades out |
| Linear Regression | Machine learning | Predicts next month's change from recent changes and the calendar month |
| Random Forest Regression | Machine learning | Many decision trees vote on next month's change |
""")

st.subheader("Limits")
st.markdown("""
- PSA prices are averages from selected survey outlets, not live prices in every store.
- Cebu is measured with fewer outlets than the national average, so it is noisier and harder to forecast.
- Rice prices respond to events (imports, tariffs, typhoons, policy) that this model does not see.
- Forecasts are estimates and can differ from actual prices. Check the official PSA release for the real figure.
""")
ui.source_note()
