import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from ricecast import analysis, config, ui

ui.setup("Trend Analysis")
prices = ui.require_data()

st.title("Price trend analysis")
series = st.radio("Series", config.SERIES, horizontal=True)
s = prices[series]

tab1, tab2, tab3, tab4 = st.tabs(["Monthly trend", "Year by year", "Change between two months", "Cebu vs Philippines"])

with tab1:
    lo, hi = st.select_slider("Period", options=list(s.index), value=(s.index[0], s.index[-1]),
                              format_func=lambda d: d.strftime("%b %Y"))
    window = s.loc[lo:hi]
    st.plotly_chart(ui.line_chart(window.to_frame(series), [series]), key="trend_line")
    rolling = window.rolling(3).mean().dropna()
    label, chg = analysis.trend_label(window)
    st.markdown(f"Movement over the last {config.TREND_WINDOW} months of this period: "
                f"**{label}** ({ui.signed(chg)}). A change beyond ±{config.TREND_THRESHOLD_PCT:.0f}% "
                "counts as increasing or decreasing; anything smaller is relatively stable.")
    a = analysis.summary(window)
    m1, m2, m3 = st.columns(3)
    m1.metric("Highest", ui.money(a["max"]), a["max_date"].strftime("%b %Y"), delta_color="off")
    m2.metric("Lowest", ui.money(a["min"]), a["min_date"].strftime("%b %Y"), delta_color="off")
    m3.metric("Average", ui.money(float(window.mean())))

with tab2:
    st.write("Each line is one year, so you can compare the same month across years.")
    pivot = s.to_frame("price")
    pivot["year"], pivot["month"] = pivot.index.year, pivot.index.month
    table = pivot.pivot(index="month", columns="year", values="price")
    fig = go.Figure()
    for yr in table.columns:
        fig.add_trace(go.Scatter(x=["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
                                 y=table[yr].reindex(range(1, 13)).values, mode="lines+markers", name=str(yr)))
    fig.update_layout(height=400, margin=dict(l=10, r=10, t=30, b=10), yaxis_title="PHP per kg",
                      hovermode="x unified", plot_bgcolor="rgba(0,0,0,0)")
    st.plotly_chart(fig, key="trend_years")
    st.dataframe(analysis.yearly_table(s))

with tab3:
    st.write("Pick two months to see how much the price changed between them.")
    c1, c2 = st.columns(2)
    start = c1.selectbox("From", list(s.index), index=max(len(s) - 13, 0), format_func=lambda d: d.strftime("%B %Y"))
    end = c2.selectbox("To", list(s.index), index=len(s) - 1, format_func=lambda d: d.strftime("%B %Y"))
    if end <= start:
        st.warning("Choose an end month that is after the start month.")
    else:
        pct = analysis.pct_change_between(s, start, end)
        diff = float(s.loc[end] - s.loc[start])
        d1, d2, d3 = st.columns(3)
        d1.metric(start.strftime("%b %Y"), ui.money(float(s.loc[start])))
        d2.metric(end.strftime("%b %Y"), ui.money(float(s.loc[end])), f"{diff:+.2f} PHP")
        d3.metric("Percent change", f"{pct:+.1f}%")

with tab4:
    gap = analysis.gap_table(prices)
    corr = analysis.correlation_of_changes(prices)
    st.markdown(f"On average Cebu was **₱{gap['gap_php'].mean():+.2f}** per kg ({gap['gap_pct'].mean():+.1f}%) "
                f"compared with the national average. Month-to-month price changes in the two series have a "
                f"correlation of **{corr:.2f}** (1 means they move together).")
    fig = go.Figure(go.Bar(x=gap.index, y=gap["gap_php"], marker_color=ui.COLORS["Cebu"],
                           hovertemplate="₱%{y:+.2f}"))
    fig.update_layout(height=320, margin=dict(l=10, r=10, t=30, b=10), yaxis_title="Cebu minus Philippines (PHP per kg)",
                      plot_bgcolor="rgba(0,0,0,0)")
    st.plotly_chart(fig, key="trend_gap")
    st.caption("Cebu is a single province measured with fewer survey outlets than the national average, "
               "so its monthly values can move more.")
ui.source_note()
