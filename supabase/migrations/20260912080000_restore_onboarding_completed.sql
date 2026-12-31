-- Repairs the history. The app and the next migration use this column, but no migration in the
-- repository created it, so a new database could not be built. Changes nothing where it exists.
alter table public.profiles add column if not exists onboarding_completed boolean not null default false;
