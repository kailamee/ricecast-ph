import streamlit as st

from ricecast import config, ui

ui.setup("Historical Data")
prices = ui.require_data()

st.title("Historical rice prices")
st.write("Monthly average retail price of regular-milled rice, from PSA.")

c1, c2, c3 = st.columns([2, 2, 1])
series = c1.multiselect("Series", config.SERIES, default=config.SERIES)
years = sorted(prices.index.year.unique())
chosen = c2.multiselect("Year", years, default=years)
newest_first = c3.checkbox("Newest first", value=True)

if not series or not chosen:
    st.info("Pick at least one series and one year.")
    st.stop()

view = prices.loc[prices.index.year.isin(chosen), series].copy()
if len(series) == 2:
    view["Cebu minus Philippines"] = view["Cebu"] - view["Philippines"]
view.index = view.index.strftime("%B %Y")
view.index.name = "Month"
if newest_first:
    view = view.iloc[::-1]

query = st.text_input("Search by month or year (for example: March, 2022)")
if query:
    view = view[view.index.str.contains(query, case=False)]

st.dataframe(view.round(2))
st.download_button("Download this table (CSV)", view.round(2).to_csv().encode("utf-8"),
                   file_name="ricecast_history.csv", mime="text/csv")

st.plotly_chart(ui.line_chart(prices.loc[prices.index.year.isin(chosen)], series, height=320), key="hist_chart")
ui.source_note()
