# STEP-BY-STEP GUIDE (60 hours, two people)

Roles: **A = data and models** (steps 3 to 6), **B = app, docs, deployment** (steps 7 to 11).
Both of you do steps 1, 2, 12, 13 together, and review each other's work. Equal contribution matters for grading.

---
## Step 1. Claim the idea (15 minutes, today)
Post this in the class GC (first come, first served):
> **RICECAST-PH: ML analysis and forecasting of regular-milled rice retail prices in the Philippines and Cebu (PSA OpenSTAT data)**

## Step 2. Set up your computer (1 to 2 hours)
1. Install Python 3.11 or 3.12 (tick "Add to PATH"), Git, and VS Code.
2. Unzip this project. Open the folder in VS Code, then open a terminal and run (PowerShell):
```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m pytest -q
```
All tests should pass (they use invented test numbers only).

## Step 3. Download the real data (1 hour) [A]
1. Open the PSA OpenSTAT table "Cereals: Retail Prices of Agricultural Commodities by Geolocation, Commodity, Year and Period" (link in README).
2. Select Geolocation: **Philippines** and **Cebu**. Commodity: **Rice, Regular-Milled, 1 KG**. Years: all from **2018** to the latest. Period: **January to December** (not Annual).
3. Show the table, download as **CSV**, save it in `data/raw/` (keep the original file name; do not edit it).
4. Take a screenshot of your selections on the PSA page. Use it in the documentation and the presentation as proof of the source.

## Step 4. Prepare and validate (1 to 3 hours) [A]
```
python scripts/prepare_data.py data/raw/<your_file>.csv
```
- Success: it prints a quality report and the last 6 months, and creates `data/processed/prices.csv` and `data_quality.json`.
- Compare the last rows with the PSA website. If a number differs, stop and fix the cause.
- **If it says "DATA PROBLEM":** read the message; it names the problem.
  - Labels not found: open `ricecast/config.py` and edit `GEO_ALIASES` to match the exact labels in your file.
  - "Could not recognise the CSV layout": open the CSV in Notepad, copy the first 5 lines, and send them to me (or ask the next Claude chat) so the loader can be adjusted.
  - Missing months: you said there are none, so re-check the download.

## Step 5. Train and evaluate (3 to 6 hours) [A]
```
python scripts/train.py
```
It takes about 30 to 60 seconds and prints a model table for each series.
Read it carefully, because this is what you will defend:
- `RMSE_vs_naive` below 1.00 means a model beat "repeat last month's price".
- **It is normal if the naive model wins or ties.** Rice prices move slowly and you only have about 100 months. Do not tune models until they "win". The app reports the truth, and a strict professor respects that.
- Save the printed table (screenshot) for the documentation.

Optional improvements if you have time (only after everything else works):
- Try other lag features in `ricecast/models.py` (`make_features`) and check the effect on RMSE.
- Add a second horizon analysis to the presentation (error grows with horizon).

## Step 6. Understand your own code (4 hours, both) [A + B]
You must be able to explain it. Read in this order: `config.py`, `data.py`, `models.py`, `evaluate.py`, `forecast.py`.
Use `docs/presentation_outline.md` (Q&A section) to practice answers. Each of you should explain one half to the other.

## Step 7. Run the app locally (2 to 4 hours) [B]
```
streamlit run streamlit_app.py
```
Click through all 6 pages. Write down anything that looks wrong or confusing and fix it (text, labels, layout).
If you see a red error box, copy the full message and ask for help with that exact text.
I could not run the real Streamlit library where I built this (no internet there). I tested all logic and pages with stand-ins, so expect to fix small display issues.

## Step 8. Put it on GitHub (1 hour) [B]
```
git init
git add .
git commit -m "RICECAST-PH first version"
```
Create an empty repository on GitHub (public), then:
```
git remote add origin https://github.com/<your-username>/ricecast-ph.git
git branch -M main
git push -u origin main
```
Check that `data/raw`, `data/processed` and `results` files are on GitHub. The app needs them.
There are no API keys in this project, so nothing secret is uploaded.

## Step 9. Deploy online (1 to 2 hours) [B]
1. Go to share.streamlit.io and sign in with GitHub.
2. New app, pick your repository, branch `main`, main file `streamlit_app.py`, then Deploy.
3. Wait a few minutes. Open the link in a private window and on your phone (the rubric requires desktop and mobile).
4. Paste the link into `README.md`.

## Step 10. Test on the real site (2 hours) [B + A]
Use the checklist at the bottom of this file.

## Step 11. Documentation (4 to 6 hours) [B writes, A reviews]
Required by the instructions: user guide, setup requirements, libraries and AI models, screenshots or a short demo video, and no keys.
- README already holds setup, libraries, and the AI description. Add the live link, your names, and the PSA screenshot.
- Take screenshots of all six pages. Put them in a `screenshots/` folder and list them in the README.
- Optional: 2 to 3 minute screen recording of the demo.
- Fill any "limitations" with what you actually saw in the results.

## Step 12. Prepare the presentation (6 to 8 hours, both)
Follow `docs/presentation_outline.md` (10 to 15 minutes). Practice the demo twice with a timer. Prepare for the Q&A list in that file. Have the app open before you start, and keep a backup copy running locally in case the internet fails.

## Step 13. Final week
- Freeze the code two days before the presentation.
- Rerun tests, check the live link, and make sure the GitHub repository is public.
- Do not change data or models at the last minute.

---
## Suggested hour budget
| Task | Hours |
|---|---|
| Setup, GC post, understand code | 8 |
| Data download, preparation, validation | 4 |
| Training, evaluation, reading results | 6 |
| App polishing and bug fixing | 10 |
| GitHub and deployment | 3 |
| Testing | 4 |
| Documentation and screenshots | 8 |
| Presentation preparation and rehearsal | 8 |
| Buffer for problems | 9 |
| **Total** | **60** |

## Live-site checklist
- [ ] Link opens without login, on desktop and phone
- [ ] Dashboard shows the latest PSA month and matches the PSA website
- [ ] Historical Data: filters, search, CSV download work
- [ ] Trend Analysis: all four tabs work, percent change matches a hand calculation
- [ ] Price Forecast: both series, backtest chart, model table, estimate warning visible
- [ ] Reports: download opens in a browser; Print to PDF looks fine
- [ ] Data and Method page shows 0 missing months and the correct date range
- [ ] README has the live link, names, screenshots
- [ ] `python -m pytest -q` passes
- [ ] No secrets in the repository (there should be none)

## Monthly update (to say in the presentation)
New PSA CSV -> `data/raw/` -> `prepare_data.py` -> `train.py` -> `git push` -> site redeploys.
