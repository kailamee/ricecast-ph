
"""RICECAST-PH: Welcome page and application navigation."""

import base64
from pathlib import Path

import streamlit as st

from ricecast import config

# ==================================================
# PROJECT PATHS
# ==================================================

BASE_DIR = Path(__file__).resolve().parent
LOGO_PATH = BASE_DIR / "assets" / "RICECAST-PH_logo.png"

# ==================================================
# PAGE CONFIGURATION
# ==================================================

st.set_page_config(
    page_title="RICECAST-PH | Rice Price Analysis",
    page_icon="🌾",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ==================================================
# OVERVIEW PAGE CONTENT
# This remains inside streamlit_app.py.
# ==================================================

def render_overview():

    # Hide the sidebar on the landing page.
    st.markdown(
        """
        <style>
        [data-testid="stSidebar"] {
            display: none;
        }

        .block-container {
            max-width: 1200px;
            padding-top: 2rem;
        }

        .landing-brand {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 12px;
            margin-bottom: 35px;
        }

        .landing-brand img {
            width: 65px;
            height: 65px;
            object-fit: contain;
        }

        .landing-name {
            font-size: 23px;
            font-weight: 800;
            color: #205C38;
        }

        .landing-tagline {
            font-size: 9px;
            letter-spacing: 1.5px;
            color: #788A72;
        }

        .hero-title {
            color: #205C38;
            font-size: 43px;
            font-weight: 800;
            line-height: 1.2;
        }

        .hero-description {
            color: #59675B;
            font-size: 17px;
            line-height: 1.7;
        }

        .section-heading {
            color: #205C38;
            font-size: 27px;
            font-weight: 700;
        }

        .feature-card {
            background: #F2F6EF;
            border: 1px solid #E0E9DC;
            border-radius: 12px;
            padding: 20px;
            min-height: 145px;
            margin-bottom: 12px;
        }

        .feature-card h4 {
            color: #205C38;
            margin-top: 0;
        }

        .feature-card p {
            color: #59675B;
            font-size: 14px;
        }
        </style>
        """,
        unsafe_allow_html=True,
    )

    # --------------------------------------------------
    # BRAND HEADER
    # --------------------------------------------------

    if LOGO_PATH.exists():

        logo_base64 = base64.b64encode(
            LOGO_PATH.read_bytes()
        ).decode("utf-8")

        st.markdown(
            f"""
            <div class="landing-brand">
                <div>
                    <div class="landing-name">RICECAST-PH</div>
                    <div class="landing-tagline">
                        RICE PRICE ANALYSIS & FORECASTING
                    </div>
                </div>
                <img src="data:image/png;base64,{logo_base64}">
            </div>
            """,
            unsafe_allow_html=True,
        )

    else:
        st.markdown("## 🌾 RICECAST-PH")

    # --------------------------------------------------
    # HERO SECTION
    # --------------------------------------------------

    st.markdown(
        """
        <div class="hero-title">
            Understanding Rice Prices.<br>
            Predicting What's Next.
        </div>

        <p class="hero-description">
            Explore historical regular-milled rice retail prices,
            understand market trends, compare Cebu with the
            Philippine national average, and discover
            machine-learning-based price forecasts.
        </p>
        """,
        unsafe_allow_html=True,
    )

    st.write("")

    st.page_link(
        dashboard_page,
        label="Explore the Dashboard",
        icon=":material/analytics:",
        use_container_width=True,
    )

    st.write("")
    st.divider()

    # --------------------------------------------------
    # ABOUT THE SYSTEM
    # --------------------------------------------------

    st.markdown(
        '<div class="section-heading">About RICECAST-PH</div>',
        unsafe_allow_html=True,
    )

    st.write(
        """
        RICECAST-PH is a web-based rice price monitoring and
        forecasting platform developed to make historical
        rice price information easier to explore and understand.

        The system uses monthly retail price data published by
        the Philippine Statistics Authority (PSA). It analyzes
        historical price patterns and applies forecasting
        methods to estimate possible future prices.
        """
    )

    st.divider()

    # --------------------------------------------------
    # PLATFORM FEATURES
    # --------------------------------------------------

    st.markdown(
        '<div class="section-heading">Explore the Platform</div>',
        unsafe_allow_html=True,
    )

    c1, c2 = st.columns(2)

    with c1:
        st.markdown(
            """
            <div class="feature-card">
                <h4>📊 Historical Rice Prices</h4>
                <p>
                    Explore monthly regular-milled rice prices
                    for Cebu and the Philippines.
                </p>
            </div>

            <div class="feature-card">
                <h4>📈 Trend Analysis</h4>
                <p>
                    Examine price movements, yearly patterns,
                    and differences between locations.
                </p>
            </div>

            <div class="feature-card">
                <h4>🔮 Price Forecast</h4>
                <p>
                    View estimated future rice prices generated
                    using forecasting models.
                </p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    with c2:
        st.markdown(
            """
            <div class="feature-card">
                <h4>📑 Reports</h4>
                <p>
                    Explore and download available analysis
                    results and historical price information.
                </p>
            </div>

            <div class="feature-card">
                <h4>🧪 Data and Method</h4>
                <p>
                    Understand the dataset, preprocessing,
                    forecasting methods, and model evaluation.
                </p>
            </div>

            <div class="feature-card">
                <h4>🌏 Geographic Coverage</h4>
                <p>
                    Explore two data series: Cebu and the
                    Philippines national average.
                </p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.divider()

    # --------------------------------------------------
    # DATA SOURCE
    # --------------------------------------------------

    st.markdown(
        '<div class="section-heading">Data Source</div>',
        unsafe_allow_html=True,
    )

    st.write(
        """
        The historical rice price information used by
        RICECAST-PH comes from the Philippine Statistics
        Authority (PSA) OpenSTAT database.
        """
    )

    st.markdown(f"**Publisher:** {config.SOURCE_NAME}")
    st.markdown(f"**Commodity:** {config.COMMODITY}")
    st.markdown(f"**Unit:** {config.UNIT}")

    st.markdown(
        f"[Visit PSA OpenSTAT]({config.SOURCE_URL})"
    )

    st.divider()

    # --------------------------------------------------
    # HOW THE SYSTEM WORKS
    # --------------------------------------------------

    st.markdown(
        '<div class="section-heading">How RICECAST-PH Works</div>',
        unsafe_allow_html=True,
    )

    a, b, c = st.columns(3)

    with a:
        st.markdown("### 1. Data Collection")
        st.write(
            "Historical rice price data is obtained from "
            "the PSA OpenSTAT database."
        )

    with b:
        st.markdown("### 2. Data Analysis")
        st.write(
            "The data is prepared, analyzed, and evaluated "
            "using statistical and machine-learning methods."
        )

    with c:
        st.markdown("### 3. Price Forecasting")
        st.write(
            "Forecasting models generate estimates of "
            "possible future rice prices."
        )

    st.divider()

    # --------------------------------------------------
    # IMPORTANT NOTICE
    # --------------------------------------------------

    st.markdown(
        '<div class="section-heading">Important Notice</div>',
        unsafe_allow_html=True,
    )

    st.info(
        """
        Forecasts presented by RICECAST-PH are estimates
        based on historical data and model evaluation.

        They are not guaranteed actual market prices and
        should not replace official PSA releases.
        """
    )

    # --------------------------------------------------
    # FOOTER
    # --------------------------------------------------

    st.divider()

    st.caption(
        "RICECAST-PH | Rice Price Analysis and Forecasting "
        "in the Philippines"
    )

    st.caption(
        "Data source: Philippine Statistics Authority (PSA) OpenSTAT."
    )


# ==================================================
# REGISTER ALL APPLICATION PAGES
# ==================================================

overview_page = st.Page(
    render_overview,
    title="Main Overview",
    icon=":material/home:",
    default=True,
    visibility="hidden",
)

dashboard_page = st.Page(
    "pages/0_Dashboard.py",
    title="Dashboard",
    icon=":material/dashboard:",
)

historical_page = st.Page(
    "pages/1_Historical_Data.py",
    title="Historical Data",
    icon=":material/database:",
)

trend_page = st.Page(
    "pages/2_Trend_Analysis.py",
    title="Trend Analysis",
    icon=":material/monitoring:",
)

forecast_page = st.Page(
    "pages/3_Price_Forecast.py",
    title="Price Forecast",
    icon=":material/query_stats:",
)

reports_page = st.Page(
    "pages/4_Reports.py",
    title="Reports",
    icon=":material/description:",
)

method_page = st.Page(
    "pages/5_Data_and_Method.py",
    title="Data and Method",
    icon=":material/menu_book:",
)

# ==================================================
# CUSTOM NAVIGATION
# ==================================================

current_page = st.navigation(
    [
        overview_page,
        dashboard_page,
        historical_page,
        trend_page,
        forecast_page,
        reports_page,
        method_page,
    ],
    position="hidden",
)

# ==================================================
# CUSTOM SIDEBAR
# ==================================================

if current_page != overview_page:

    with st.sidebar:

        # Logo and brand name.
        if LOGO_PATH.exists():

            logo_base64 = base64.b64encode(
                LOGO_PATH.read_bytes()
            ).decode("utf-8")

            st.markdown(
                f"""
                <style>
                [data-testid="stSidebar"] {{
                    background: #F2F6EF;
                    border-right: 1px solid #DCE6D8;
                }}

                .ricecast-brand {{
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 10px 2px 20px 2px;
                }}

                .ricecast-brand img {{
                    width: 48px;
                    height: 48px;
                    object-fit: contain;
                }}

                .ricecast-name {{
                    color: #205C38;
                    font-size: 18px;
                    font-weight: 800;
                    line-height: 1.2;
                }}

                .ricecast-subtitle {{
                    color: #788A72;
                    font-size: 8px;
                    letter-spacing: 1px;
                    margin-top: 4px;
                }}

                .menu-heading {{
                    color: #82917E;
                    font-size: 10px;
                    font-weight: 700;
                    letter-spacing: 1.5px;
                    padding: 10px 0 8px 4px;
                }}
                </style>

                <div class="ricecast-brand">
                    <img src="data:image/png;base64,{logo_base64}">
                    <div>
                        <div class="ricecast-name">RICECAST-PH</div>
                        <div class="ricecast-subtitle">
                            RICE PRICE ANALYSIS<br>
                            & FORECASTING
                        </div>
                    </div>
                </div>
                """,
                unsafe_allow_html=True,
            )

        else:
            st.markdown("## 🌾 RICECAST-PH")

        # Separate Overview link.
        st.page_link(
            overview_page,
            label="Main Overview",
            icon=":material/home:",
            use_container_width=True,
        )

        st.divider()

        st.markdown(
            '<div class="menu-heading">MAIN MENU</div>',
            unsafe_allow_html=True,
        )

        st.page_link(
            dashboard_page,
            label="Dashboard",
            icon=":material/dashboard:",
            use_container_width=True,
        )

        st.page_link(
            historical_page,
            label="Historical Data",
            icon=":material/database:",
            use_container_width=True,
        )

        st.page_link(
            trend_page,
            label="Trend Analysis",
            icon=":material/monitoring:",
            use_container_width=True,
        )

        st.page_link(
            forecast_page,
            label="Price Forecast",
            icon=":material/query_stats:",
            use_container_width=True,
        )

        st.page_link(
            reports_page,
            label="Reports",
            icon=":material/description:",
            use_container_width=True,
        )

        st.page_link(
            method_page,
            label="Data and Method",
            icon=":material/menu_book:",
            use_container_width=True,
        )

        st.divider()

        st.caption("RICECAST-PH · Public Rice Price Insights")


# ==================================================
# RUN THE SELECTED PAGE
# ==================================================

current_page.run()
