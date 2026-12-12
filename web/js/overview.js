
/* RICECAST-PH public overview: historical PSA price preview. */

(() => {
    "use strict";

    const CONFIG = window.CONFIG;

    const chartCanvas = document.getElementById("priceChart");
    const loading = document.getElementById("chart-loading");

    const phPrice = document.getElementById("ph-price");
    const phDate = document.getElementById("ph-date");

    const cebuPrice = document.getElementById("cebu-price");
    const cebuDate = document.getElementById("cebu-date");

    const COLORS = {
        Philippines: "#1F7A4D",
        Cebu: "#D99A00"
    };

    const MONTHS = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    function peso(value) {
        return "₱" + Number(value).toFixed(2);
    }

    function monthLabel(date) {
        if (!date) return "—";

        const year = date.slice(0, 4);
        const month = Number(date.slice(5, 7)) - 1;

        return `${MONTHS[month]} ${year}`;
    }

    function showPrice(location, rows) {
        if (!rows.length) return;

        const latest = rows[rows.length - 1];

        if (location === "Philippines") {
            phPrice.textContent = peso(latest.price);
            phDate.textContent = monthLabel(latest.price_date);
        }

        if (location === "Cebu") {
            cebuPrice.textContent = peso(latest.price);
            cebuDate.textContent = monthLabel(latest.price_date);
        }
    }

    function buildChart(phRows, cebuRows) {
        if (typeof Chart === "undefined") {
            loading.textContent = "The chart library could not be loaded.";
            return;
        }

        const allMonths = [
            ...new Set([
                ...phRows.map(row => row.price_date.slice(0, 7)),
                ...cebuRows.map(row => row.price_date.slice(0, 7))
            ])
        ].sort();

        const phMap = new Map(
            phRows.map(row => [
                row.price_date.slice(0, 7),
                Number(row.price)
            ])
        );

        const cebuMap = new Map(
            cebuRows.map(row => [
                row.price_date.slice(0, 7),
                Number(row.price)
            ])
        );

        const labels = allMonths.map(key => {
            const year = key.slice(0, 4);
            const month = Number(key.slice(5, 7)) - 1;

            return `${MONTHS[month]} ${year}`;
        });

        const datasets = [];

        if (phRows.length) {
            datasets.push({
                label: "Philippines",
                data: allMonths.map(key =>
                    phMap.has(key) ? phMap.get(key) : null
                ),
                borderColor: COLORS.Philippines,
                backgroundColor: COLORS.Philippines,
                borderWidth: 2.5,
                pointRadius: 0,
                pointHoverRadius: 5,
                tension: 0.3,
                spanGaps: false
            });
        }

        if (cebuRows.length) {
            datasets.push({
                label: "Cebu",
                data: allMonths.map(key =>
                    cebuMap.has(key) ? cebuMap.get(key) : null
                ),
                borderColor: COLORS.Cebu,
                backgroundColor: COLORS.Cebu,
                borderWidth: 2.5,
                pointRadius: 0,
                pointHoverRadius: 5,
                tension: 0.3,
                spanGaps: false
            });
        }

        loading.classList.add("hidden");

        new Chart(chartCanvas, {
            type: "line",

            data: {
                labels,
                datasets
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                interaction: {
                    mode: "index",
                    intersect: false
                },

                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            usePointStyle: true,
                            boxWidth: 8,
                            padding: 18
                        }
                    },

                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.dataset.label}: ${peso(context.parsed.y)}`
                        }
                    }
                },

                scales: {
                    y: {
                        grid: {
                            color: "#EDF1EE"
                        },

                        ticks: {
                            callback: value => "₱" + value
                        }
                    },

                    x: {
                        grid: {
                            display: false
                        },

                        ticks: {
                            maxTicksLimit: 6,
                            maxRotation: 0
                        }
                    }
                }
            }
        });
    }

    async function loadOverview() {
        try {
            if (
                !CONFIG ||
                !CONFIG.SUPABASE_URL ||
                !CONFIG.SUPABASE_ANON_KEY
            ) {
                throw new Error("Database configuration is missing.");
            }

            const url =
                `${CONFIG.SUPABASE_URL}/rest/v1/rice_historical_prices` +
                "?select=location,price_date,price" +
                "&commodity=eq." + encodeURIComponent("Rice, Regular-Milled, 1 KG") +
                "&order=price_date.asc" +
                "&limit=1000";

            const response = await fetch(url, {
                headers: {
                    apikey: CONFIG.SUPABASE_ANON_KEY,
                    Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}`
                }
            });

            if (!response.ok) {
                throw new Error("Unable to retrieve historical prices.");
            }

            const records = await response.json();

            const phRows = records
                .filter(row =>
                    row.location === "Philippines" &&
                    Number.isFinite(Number(row.price))
                )
                .sort((a, b) =>
                    a.price_date.localeCompare(b.price_date)
                );

            const cebuRows = records
                .filter(row =>
                    row.location === "Cebu" &&
                    Number.isFinite(Number(row.price))
                )
                .sort((a, b) =>
                    a.price_date.localeCompare(b.price_date)
                );

            if (!phRows.length && !cebuRows.length) {
                throw new Error("No historical records were returned.");
            }

            showPrice("Philippines", phRows);
            showPrice("Cebu", cebuRows);

            buildChart(phRows, cebuRows);

        } catch (error) {
            console.error("RICECAST-PH overview:", error);

            loading.classList.remove("hidden");
            loading.textContent =
                "Historical prices are temporarily unavailable.";
        }
    }

    loadOverview();
})();
