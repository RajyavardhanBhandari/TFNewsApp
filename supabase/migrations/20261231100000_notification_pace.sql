-- How much a reader wants to hear. The app works out the limit after taking off its own daily briefs.
alter table public.profiles
  add column if not exists push_daily_limit smallint not null default 1 check (push_daily_limit between 0 and 3),
  add column if not exists push_big_news_only boolean not null default false;
