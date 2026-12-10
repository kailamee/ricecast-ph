import streamlit as st

from ricecast import config, data, report, ui

ui.setup("Reports")
prices = ui.require_data()
summary, fc = ui.require_results()
quality = ui.get_quality()

st.title("Reports")
st.write("Download a report with the price history, the Cebu and Philippines comparison, forecasts, and model "
         "results. Open the file in your browser and choose Print, then Save as PDF.")

html_report = report.build_report(prices, summary, fc, quality)
st.download_button("Download full report (HTML, printable)", html_report.encode("utf-8"),
                   file_name="ricecast_ph_report.html", mime="text/html")
c1, c2 = st.columns(2)
c1.download_button("Download monthly prices (CSV)", prices.reset_index().to_csv(index=False).encode("utf-8"),
                   file_name="ricecast_prices.csv", mime="text/csv")
c2.download_button("Download forecasts (CSV)", fc.to_csv(index=False).encode("utf-8"),
                   file_name="ricecast_forecasts.csv", mime="text/csv")
st.subheader("Report preview")
st.components.v1.html(html_report, height=700, scrolling=True)
ui.source_note()
