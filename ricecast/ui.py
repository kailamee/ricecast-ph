"""Shared look, cached loaders and chart helpers for the Streamlit pages."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from . import config, data
from .forecast import load_backtest, load_results

COLORS = {"Philippines": "#1F5F7A", "Cebu": "#C98A12"}
INK, GRID = "#1D2A22", "#DDE3DA"

CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
html, body, [class*="css"], .stMarkdown, .stDataFrame { font-family: 'IBM Plex Sans', sans-serif; }
h1, h2, h3 { font-family: 'Fraunces', Georgia, serif !important; font-weight: 600 !important; letter-spacing: -0.01em; }
h1 { font-size: 2.3rem !important; }
.block-container { padding-top: 2.2rem; max-width: 1150px; }
.price-card { border-left: 6px solid var(--c); padding: 6px 0 6px 16px; margin-bottom: 8px; }
.price-card .label { font-size: .95rem; color: #55645a; }
.price-card .value { font-family: 'Fraunces', Georgia, serif; font-size: 2.6rem; line-height: 1.1; }
.price-card .delta { font-size: .95rem; color: #3b4a40; }
.estimate-note { background: #F3EFE0; border-left: 5px solid #C98A12; padding: 10px 14px; border-radius: 3px; font-size: .93rem; }
.source-note { color: #55645a; font-size: .85rem; }
</style>
"""



def setup(title: str, icon: str = "🌾") -> None:
    """Configure a RICECAST-PH application page."""

    st.set_page_config(
        page_title=f"{title} | RICECAST-PH",
        page_icon=icon,
        layout="wide",
        initial_sidebar_state="expanded",
    )

    st.markdown(CSS, unsafe_allow_html=True)


@st.cache_data(show_spinner=False)
def get_prices() -> pd.DataFrame:
    return data.load_prices()


@st.cache_data(show_spinner=False)
def get_quality() -> dict:
    return data.load_quality()


@st.cache_data(show_spinner=False)
def get_results():
    return load_results()


@st.cache_data(show_spinner=False)
def get_backtest(series: str) -> pd.DataFrame:
    return load_backtest(series)


def require_data() -> pd.DataFrame:
    try:
        return get_prices()
    except data.DataError as e:
        st.error(f"{e}")
        st.info("Run `python scripts/prepare_data.py data/raw/<your PSA file>.csv`, then `python scripts/train.py`.")
        st.stop()


def require_results():
    summary, fc = get_results()
    if not summary:
        st.warning("No forecast results yet. Run `python scripts/train.py` first.")
        st.stop()
    return summary, fc


def source_note() -> None:
    st.markdown(
        f"<div class='source-note'>Source: {config.SOURCE_NAME}, \"{config.SOURCE_TABLE}\". "
        f"{config.COMMODITY}, {config.UNIT}. "
        f"<a href='{config.SOURCE_URL}' target='_blank'>Open PSA OpenSTAT</a></div>",
        unsafe_allow_html=True)


def estimate_note() -> None:
    st.markdown(
        "<div class='estimate-note'><b>Forecasts are estimates.</b> They come from patterns in past PSA prices. "
        "They are not guaranteed market prices and do not replace official price announcements.</div>",
        unsafe_allow_html=True)


def price_card(label: str, value: float, delta_text: str, color: str) -> None:
    st.markdown(
        f"<div class='price-card' style='--c:{color}'><div class='label'>{label}</div>"
        f"<div class='value'>₱{value:,.2f}</div><div class='delta'>{delta_text}</div></div>",
        unsafe_allow_html=True)


def _style(fig: go.Figure, height: int) -> go.Figure:
    fig.update_layout(height=height, margin=dict(l=10, r=10, t=30, b=10), hovermode="x unified",
                      legend=dict(orientation="h", y=1.12, x=0), yaxis_title="PHP per kg",
                      plot_bgcolor="rgba(0,0,0,0)", paper_bgcolor="rgba(0,0,0,0)",
                      font=dict(color=INK))
    fig.update_xaxes(showgrid=False)
    fig.update_yaxes(gridcolor=GRID)
    return fig


def line_chart(df: pd.DataFrame, cols: list[str], height: int = 380) -> go.Figure:
    fig = go.Figure()
    for c in cols:
        fig.add_trace(go.Scatter(x=df.index, y=df[c], mode="lines", name=c,
                                 line=dict(color=COLORS.get(c, INK), width=2.5),
                                 hovertemplate="₱%{y:.2f}"))
    return _style(fig, height)


def forecast_chart(series: pd.Series, fc: pd.DataFrame, name: str, months_back: int = 30) -> go.Figure:
    recent = series.iloc[-months_back:]
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=recent.index, y=recent.values, mode="lines", name="Actual",
                             line=dict(color=COLORS[name], width=2.5), hovertemplate="₱%{y:.2f}"))
    f = fc.sort_values("horizon")
    xs = [recent.index[-1]] + list(f["date"])
    fig.add_trace(go.Scatter(x=list(f["date"]) + list(f["date"])[::-1],
                             y=list(f["upper"]) + list(f["lower"])[::-1],
                             fill="toself", fillcolor="rgba(60,60,60,0.15)", line=dict(width=0),
                             hoverinfo="skip", name=f"{int(config.INTERVAL_LEVEL*100)}% interval"))
    fig.add_trace(go.Scatter(x=xs, y=[recent.iloc[-1]] + list(f["forecast"]), mode="lines+markers",
                             name="Forecast", line=dict(color="#333333", dash="dash", width=2),
                             hovertemplate="₱%{y:.2f}"))
    return _style(fig, 400)


def backtest_chart(bt: pd.DataFrame, model: str, actual_color: str) -> go.Figure:
    d = bt[(bt["model"] == model) & (bt["horizon"] == 1)].sort_values("date")
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=d["date"], y=d["actual"], mode="lines", name="Actual",
                             line=dict(color=actual_color, width=2.5), hovertemplate="₱%{y:.2f}"))
    fig.add_trace(go.Scatter(x=d["date"], y=d["predicted"], mode="lines", name="Predicted (1 month ahead)",
                             line=dict(color="#333333", dash="dot", width=2), hovertemplate="₱%{y:.2f}"))
    return _style(fig, 360)


def money(v: float) -> str:
    return f"₱{v:,.2f}"


def signed(v: float) -> str:
    return "n/a" if pd.isna(v) else f"{v:+.1f}%"
