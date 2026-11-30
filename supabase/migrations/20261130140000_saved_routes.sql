-- Saved routes owned by one rider.
-- Select and insert are limited to the owning authenticated rider.
-- Update and delete policies arrive with S-05. anon has no policies on this table.
--
-- Name must already be trimmed (length 1-60) so the unique index on lower(name)
-- matches nameKey. Wind and temperature lists match WIND_LIMIT_OPTIONS_KMH and
-- MIN_TEMP_OPTIONS_C in src/lib/ride-criteria.ts. Hour and weekday bounds match
-- RideCriteria and the search schema, including end_hour > start_hour.

create table public.saved_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  start_latitude double precision not null,
  start_longitude double precision not null,
  turnaround_latitude double precision not null,
  turnaround_longitude double precision not null,
  notes text,
  iso_weekday integer,
  start_hour integer,
  end_hour integer,
  max_wind_kmh integer,
  min_temp_c integer,
  created_at timestamptz not null default now(),
  constraint saved_routes_name_trimmed_length check (
    char_length(name) between 1 and 60
    and name = btrim(name)
  ),
  constraint saved_routes_coordinates_range check (
    start_latitude between -90 and 90
    and start_longitude between -180 and 180
    and turnaround_latitude between -90 and 90
    and turnaround_longitude between -180 and 180
  ),
  constraint saved_routes_notes_length check (notes is null or char_length(notes) <= 500),
  constraint saved_routes_criteria_complete check (
    (
      iso_weekday is null
      and start_hour is null
      and end_hour is null
      and max_wind_kmh is null
      and min_temp_c is null
    )
    or (
      iso_weekday is not null
      and start_hour is not null
      and end_hour is not null
      and max_wind_kmh is not null
      and min_temp_c is not null
      and iso_weekday between 1 and 7
      and start_hour between 0 and 23
      and end_hour between 1 and 24
      and end_hour > start_hour
      and max_wind_kmh in (10, 15, 20, 25, 30, 35)
      and min_temp_c in (0, 5, 10, 15, 20)
    )
  )
);

create unique index saved_routes_user_id_lower_name_idx
  on public.saved_routes (user_id, lower(name));

create index saved_routes_user_id_created_at_idx
  on public.saved_routes (user_id, created_at desc);

alter table public.saved_routes enable row level security;

create policy saved_routes_select_own
  on public.saved_routes
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy saved_routes_insert_own
  on public.saved_routes
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));
