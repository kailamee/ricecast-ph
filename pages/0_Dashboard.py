"""RICECAST-PH home page (Dashboard). Run with:  streamlit run streamlit_app.py"""
import streamlit as st

from ricecast import analysis, config, ui

ui.setup("Dashboard")
prices = ui.require_data()
summary, fc = ui.get_results()

st.title("RICECAST-PH")
st.markdown("Rice price watch for the **Philippines** and **Cebu**: official PSA prices, trends, and "
            "a forecast that is tested before it is shown.")

cols = st.columns(2)
stats = {s: analysis.summary(prices[s]) for s in config.SERIES}
for col, s in zip(cols, config.SERIES):
    a = stats[s]
    with col:
        ui.price_card(f"{s}, {a['latest_date']:%B %Y}", a["latest"],
                      f"{ui.signed(a['mom_pct'])} vs last month · {ui.signed(a['yoy_pct'])} vs last year",
                      ui.COLORS[s])
        st.caption(f"Recent movement: **{a['trend']}** ({ui.signed(a['trend_change_pct'])} over "
                   f"{config.TREND_WINDOW} months)")

st.plotly_chart(ui.line_chart(prices, config.SERIES), key="dash_chart")

gap = analysis.gap_table(prices)["gap_php"]
st.markdown(f"Cebu was **₱{gap.iloc[-1]:+.2f}** per kg compared with the national average in "
            f"{prices.index[-1]:%B %Y}. Over the whole period the average gap was ₱{gap.mean():+.2f}.")

if summary and not fc.empty:
    st.subheader("Next month")
    c1, c2 = st.columns(2)
    for col, s in zip((c1, c2), config.SERIES):
        row = fc[(fc["series"] == s) & (fc["role"] == "selected") & (fc["horizon"] == 1)].iloc[0]
        with col:
            st.metric(f"{s}: estimate for {row['date']:%B %Y}", ui.money(row["forecast"]),
                      help=f"Model: {row['model']}. Range {ui.money(row['lower'])} to {ui.money(row['upper'])}")
            st.caption(f"Likely range {ui.money(row['lower'])} to {ui.money(row['upper'])} · model: {row['model']}")
    ui.estimate_note()
else:
    st.info("Forecasts have not been generated yet. Run `python scripts/train.py`.")

st.subheader("Go to")
l1, l2, l3, l4 = st.columns(4)
l1.page_link("pages/1_Historical_Data.py", label="Historical data")
l2.page_link("pages/2_Trend_Analysis.py", label="Trend analysis")
l3.page_link("pages/3_Price_Forecast.py", label="Price forecast")
l4.page_link("pages/4_Reports.py", label="Reports")
ui.source_note()

