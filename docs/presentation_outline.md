# Presentation Outline (10 to 15 minutes)

1. **Motivation (1 min):** rice is a staple food. PSA publishes monthly prices, but not in an easy-to-compare form for places, kinds of rice, and the months ahead.
2. **Data (2 min):** PSA OpenSTAT retail price table, Philippines, Bohol and Cebu (the two provinces of Central Visayas), three kinds of rice, January 2018 to November 2026 (107 months each, 963 records). Checks: missing months, duplicates, zero or negative prices, jumps above 15%.
3. **Architecture (1.5 min):** PSA CSV -> `prepare_data.py` (clean and check) -> `train.py` (test 6 methods, select, forecast) -> `export_web_data.py` (website files) -> `export_supabase_commodities.py` (database SQL) -> Supabase (price history, read-only) and `web/data` (forecasts, accuracy, backup) -> website on Netlify (HTML, CSS, JavaScript, Chart.js).
4. **Machine learning method (3 min):** first experiment in Google Colab (Linear Regression), then the final pipeline. Seven features, the change in price as the target, no data leakage, walk-forward testing (70 tests), six methods, MAE/RMSE/MAPE, last-price baseline, selection rule, 80% likely range.
5. **Live demo (4 min):** Home -> Dashboard -> Location (one place) -> Compare (add up to 2 places, remove with ×) -> Compare Kinds of Rice (3 places side by side) -> Next 3 Months -> Forecast Accuracy -> Filipino language -> Send Feedback.
6. **Challenges (1.5 min):** few data points (107 months), models rarely beat the baseline, provinces (Bohol, Cebu) are noisier, preventing data leakage, the 2023 price ceiling (EO 39).
7. **Limits and next steps (1 min):** monthly survey averages only, no weather or policy data, manual monthly update. Future work: automatic updates from PSA, more provinces, optional paid extras (alerts, reports) to keep the site running.

## Questions to Prepare For
- **Why not just use ChatGPT/Gemini?** They are not trained or tested on this dataset. Our model is reproducible and tested on months it never saw.
- **Where did you train the model?** The first experiment was Linear Regression in Google Colab. The final model is trained by the Python scripts in our project, and those scripts make every number on the website.
- **Why not Linear Regression?** It lost to the simple last-price guess in testing, in Colab and in our final tests.
- **Why predict the change instead of the price?** Random Forest cannot predict prices outside the range it has seen. Predicting changes avoids that.
- **Why walk-forward and not a random split?** Shuffling lets the model see the future. Walk-forward copies real use.
- **Why only 3 months ahead?** Errors grow every month. After 3 months the model no longer beats the last-price baseline, and the likely range becomes too wide to be useful.
- **Why do Bohol and Cebu use the last-price baseline?** No method beat it by the required margin, so we report that honestly.
- **Does Bohol + Cebu equal Region VII?** They are the two provinces of Central Visayas since June 2024 (RA 12000), but we show each province separately and do not compute a regional average. Before mid-2024 the region also included Negros Oriental and Siquijor.
- **Why at most 3 places on a chart?** More lines make the chart hard to read; 3 places keep each line and each small chart readable.
- **How do you know there is no data leakage?** Features use only earlier months. `tests/test_models.py` changes future values and checks that the training data does not change.
- **How is the likely range computed?** From the selected model's own test errors at that horizon (10th to 90th percentile).
- **Is the data live?** The database connection is live, but the prices are PSA monthly averages, not real-time store prices.
- **How do you update it?** Download the new PSA CSV, run the 4 scripts, run the generated SQL in Supabase, then push to GitHub.
- **What are the limits?** Survey averages, not every store. The model cannot see policy changes, typhoons or import decisions.
