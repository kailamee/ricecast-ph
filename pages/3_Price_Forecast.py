import pandas as pd
import streamlit as st

from ricecast import config, ui

ui.setup("Price Forecast")
prices = ui.require_data()
summary, fc = ui.require_results()

st.title("Price forecast")
ui.estimate_note()
series = st.radio("Series", config.SERIES, horizontal=True)
info = summary["series"][series]
best = info["best"]
sel = fc[(fc["series"] == series) & (fc["role"] == "selected")]
ml = fc[(fc["series"] == series) & (fc["role"] == "best_ml")]

st.subheader("Estimated prices")
cols = st.columns(len(sel))
for col, (_, r) in zip(cols, sel.sort_values("horizon").iterrows()):
    col.metric(f"{r['date']:%B %Y}", ui.money(r["forecast"]),
               help=f"{int(config.INTERVAL_LEVEL*100)}% range: {ui.money(r['lower'])} to {ui.money(r['upper'])}")
    col.caption(f"Range {ui.money(r['lower'])} to {ui.money(r['upper'])}")
st.plotly_chart(ui.forecast_chart(prices[series], sel, series), key="fc_chart")

st.subheader("How reliable is it?")
verdict = (f"The selected model lowered the one-month error by **{best['improvement_vs_naive_pct']:.1f}%** "
           "compared with simply repeating last month's price."
           if best["beats_naive"] else
           "No model clearly beat the simple baseline of repeating last month's price in the tests, "
           "so the baseline is the selected forecast. This is a real result: rice prices in this data move "
           "slowly, and past patterns add little beyond the latest price.")
st.markdown(f"**Selected model:** {best['model']}. In walk-forward tests its average one-month error was "
            f"about **₱{best['MAE']:.2f}** per kg (RMSE ₱{best['RMSE']:.2f}). {verdict}")
if best["model"].startswith("Naive") and not ml.empty:
    st.markdown(f"For reference, the best machine-learning model, **{info['best_ml']}**, estimates "
                f"{ui.money(float(ml.sort_values('horizon').iloc[0]['forecast']))} for "
                f"{ml.sort_values('horizon').iloc[0]['date']:%B %Y}.")

tab1, tab2, tab3 = st.tabs(["Actual vs predicted", "Model comparison", "Longer horizons"])
bt = ui.get_backtest(series)
with tab1:
    models = list(bt["model"].unique())
    pick = st.selectbox("Model", models, index=models.index(best["model"]))
    st.plotly_chart(ui.backtest_chart(bt, pick, ui.COLORS[series]), key="fc_bt")
    st.caption("Each predicted point was made using only data from before that month.")
with tab2:
    period = st.radio("Test period", ["All test months", "Last 12 months"], horizontal=True)
    key = "metrics_h1_all" if period == "All test months" else "metrics_h1_last12"
    t = pd.DataFrame(info[key]).rename(columns={"model": "Model", "kind": "Type", "n_tests": "Tests",
                                                "RMSE_vs_naive": "RMSE vs naive"})
    st.dataframe(t[["Model", "Type", "MAE", "RMSE", "MAPE_%", "RMSE vs naive", "Tests"]], hide_index=True)
    st.caption("MAE and RMSE are in pesos per kg (lower is better). 'RMSE vs naive' below 1.00 means the model beat "
               "the last-price baseline.")
with tab3:
    h = st.selectbox("Months ahead", list(range(1, config.MAX_HORIZON + 1)))
    t = pd.DataFrame(info["metrics_by_horizon"][str(h)])
    st.dataframe(t[["model", "MAE", "RMSE", "MAPE_%", "RMSE_vs_naive"]], hide_index=True)
    st.caption("Errors grow as the forecast looks further ahead, so treat the 2nd and 3rd months with extra caution.")
st.caption(f"Trained {summary['trained_at_utc']} on data from {summary['data_first_month']} to {summary['data_last_month']}.")
ui.source_note()
