# Presentation outline (10 to 15 minutes)

1. **Motivation (1 min):** rice is a staple; PSA publishes prices but not in an easy-to-compare form for Cebu vs the nation.
2. **Why we changed from our first project (30 sec):** now one local problem, one official source, our own trained models, no AI API.
3. **Data (2 min):** PSA OpenSTAT table, Philippines and Cebu, Jan 2018 to latest, checks done (months, gaps, duplicates, Annual rows removed). Show Data and Method page.
4. **Architecture (1.5 min):** PSA CSV -> prepare_data.py (validate) -> train.py (backtest, select, forecast) -> results files -> Streamlit app on GitHub + Streamlit Cloud.
5. **ML method (3 min):** features, change-as-target, no leakage, walk-forward backtest, six models, MAE/RMSE, naive baseline, selection rule, interval.
6. **Live demo (4 min):** Dashboard -> Trend Analysis (year by year, % change) -> Price Forecast (actual vs predicted, model table) -> Reports download.
7. **Challenges (1.5 min):** very few data points; models rarely beat naive; Cebu noisier; preventing leakage; CSV layout differences.
8. **Limits and next steps (1 min).**

## Questions to prepare for
- **Why not just use ChatGPT/Gemini?** They are not trained or evaluated on this dataset; ours is reproducible and tested on held-out months.
- **Why predict the change instead of the price?** Random Forest cannot predict outside prices it has seen; predicting changes avoids that.
- **Why walk-forward and not a random split?** Shuffling lets the model see the future. Walk-forward mimics real use.
- **Why did the naive baseline win (if it did)?** Monthly prices are very persistent; with ~100 points, complex models add little. We report it honestly.
- **How do you know there is no data leakage?** Features use only earlier months; `tests/test_models.py` changes future values and checks the training data does not change.
- **How is the interval computed?** From the selected model's own backtest errors at that horizon (10th to 90th percentile).
- **Why Cebu is harder to forecast?** One province, fewer survey outlets, so more month-to-month noise.
- **How would you update it?** Download the new month's CSV, rerun two scripts, push to GitHub.
- **What are the limits?** Survey averages, not every store; cannot see policy or weather shocks.
