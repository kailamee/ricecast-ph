
import os
from dotenv import load_dotenv
from supabase import create_client

# Load private credentials
load_dotenv()

url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_KEY")

if not url or not key:
    raise ValueError("Missing SUPABASE_URL or SUPABASE_KEY in .env")

# Connect using the public key
supabase = create_client(url, key)

print("\n=== RICECAST-PH SUPABASE VERIFICATION ===")

# 1. Test historical records
historical = (
    supabase.table("rice_historical_prices")
    .select("id, location, commodity, price_date, price")
    .limit(5)
    .execute()
)

print("\nHistorical data: CONNECTION SUCCESSFUL")
print("Sample records retrieved:", len(historical.data))

# 2. Count historical records by location and kind of rice
total = 0
for location in ["Philippines", "Cebu"]:
    result = (
        supabase.table("rice_historical_prices")
        .select("id", count="exact")
        .eq("location", location)
        .execute()
    )
    total += result.count or 0
    print(f"{location}: {result.count} records")
    for commodity in ["Rice, Regular-Milled, 1 KG", "Rice, Well-Milled, 1 KG", "Rice, Special, 1 KG"]:
        part = (
            supabase.table("rice_historical_prices")
            .select("id", count="exact")
            .eq("location", location)
            .eq("commodity", commodity)
            .execute()
        )
        print(f"    {commodity}: {part.count}")
print(f"Total: {total} records (expected 642)")

# Bohol was removed in December 2026 (results/supabase_remove_bohol.sql). Both counts should be 0.
for table in ["rice_historical_prices", "rice_price_forecasts"]:
    left = supabase.table(table).select("location", count="exact").eq("location", "Bohol").execute().count or 0
    print(f"Bohol rows left in {table}: {left}" + ("" if left == 0 else "  <-- run results/supabase_remove_bohol.sql"))

# 3. Test forecast retrieval
forecasts = (
    supabase.table("rice_price_forecasts")
    .select("*")
    .execute()
)

print("\nForecast data: CONNECTION SUCCESSFUL")
print("Forecast records retrieved:", len(forecasts.data))

for forecast in forecasts.data:
    print(
        forecast["location"],
        "Previous:", forecast["previous_price"],
        "Predicted:", forecast["predicted_price"]
    )

# 4. Test that public users cannot update data.
# The ID -1 does not match a real record, so even if an
# update were unexpectedly permitted, no actual row is targeted.
try:
    supabase.table("rice_historical_prices").update(
        {"price": 0}
    ).eq("id", -1).execute()

    print("\nWARNING: Update request was not rejected.")
    print("Investigate the API permissions before deployment.")

except Exception as error:
    print("\nPUBLIC WRITE TEST: Request rejected.")
    print("This is expected for the public key.")
    print("Response:", str(error)[:300])

print("\n=== VERIFICATION FINISHED ===")
