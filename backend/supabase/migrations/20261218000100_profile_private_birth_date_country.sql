-- Profile form v2 (Y4, 2026-12-18): the owner-only profile_private row gets a full birth date (for the date picker) and a country.
--   * `birth_date`: the picker value. `birth_year` stays (older clients and the age code read it) and the browser keeps both in step.
--   * `country`: ISO 3166-1 alpha-2 code ("IL"); the browser shows the Hebrew name from the code, so no list lives in the database.
-- Both are nullable and owner-only like the rest of the table (no policy lets a friend read them). Additive: nothing is dropped.
alter table public.profile_private
  add column birth_date date check (birth_date is null or (birth_date >= date '1920-01-01' and birth_date <= date '2030-12-31')),
  add column country text check (country is null or country ~ '^[A-Z]{2}$');

grant insert (birth_date, country) on public.profile_private to authenticated;
grant update (birth_date, country) on public.profile_private to authenticated;
