-- RICECAST-PH: remove Bohol from the database (December 2026).
-- The system now covers the Philippines and Cebu only.
--
-- Run in the Supabase SQL Editor as the project owner.
-- Step 1 (optional): run only the two SELECT lines first to see how many rows will be removed.
--   select count(*) as bohol_prices    from public.rice_historical_prices where location = 'Bohol';
--   select count(*) as bohol_forecasts from public.rice_price_forecasts   where location = 'Bohol';
--   Expected: 321 price rows (107 months x 3 kinds of rice) and the Bohol forecast rows.
--
-- Step 2: run the block below. It deletes only rows where location = 'Bohol'.
-- Everything runs as one block: if any part fails, nothing is deleted.
-- It does not change Row Level Security: the public can still only read (SELECT).

do $$
declare removed_prices int; removed_forecasts int;
begin
  delete from public.rice_historical_prices where location = 'Bohol';
  get diagnostics removed_prices = row_count;

  delete from public.rice_price_forecasts where location = 'Bohol';
  get diagnostics removed_forecasts = row_count;

  raise notice 'Removed % Bohol price rows and % Bohol forecast rows.', removed_prices, removed_forecasts;
end $$;

-- Step 3: check. Both lines should return 0.
select count(*) as bohol_prices_left    from public.rice_historical_prices where location = 'Bohol';
select count(*) as bohol_forecasts_left from public.rice_price_forecasts   where location = 'Bohol';
