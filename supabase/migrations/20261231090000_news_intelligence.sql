-- TFN News Intelligence. Adds only; no existing table or row is changed.
-- Not applied to the live project yet. See docs/RUNBOOK.md.

-- 1. What a signed-in reader did with a story.
create table if not exists public.reading_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  content_id bigint not null check (content_id > 0),
  event_type text not null check (event_type in ('impression','open','read','save','unsave','share','more','less')),
  active_ms integer not null default 0 check (active_ms between 0 and 3600000),
  depth real not null default 0 check (depth between 0 and 1),
  topics text[] not null default '{}' check (cardinality(topics) <= 5),
  created_at timestamptz not null default now()
);
create index if not exists reading_events_user_idx on public.reading_events (user_id);
create index if not exists reading_events_recent_idx on public.reading_events (created_at desc, content_id);

-- 2. What the reader's phone has learned, so a new phone does not start from zero.
create table if not exists public.user_topic_affinity (
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_key text not null check (length(topic_key) between 1 and 100),
  label text not null check (length(label) between 1 and 100),
  score real not null,
  active_ms bigint not null default 0 check (active_ms >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_key)
);

alter table public.reading_events enable row level security;
alter table public.user_topic_affinity enable row level security;

create policy "Readers read own events" on public.reading_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "Readers add own events" on public.reading_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Readers erase own events" on public.reading_events for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Readers manage own affinity" on public.user_topic_affinity for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.reading_events, public.user_topic_affinity from anon, authenticated, public;
grant select, insert, delete on public.reading_events to authenticated;
grant select, insert, update, delete on public.user_topic_affinity to authenticated;
grant select, insert, update, delete on public.reading_events, public.user_topic_affinity to service_role;

-- 3. "Most read on TFN". Returns story numbers only, and only stories that at least
--    five different people opened, so nobody's reading can be worked out from it.
create or replace function public.most_read(p_days integer default 3, p_limit integer default 20)
returns table (content_id bigint)
language sql stable security definer set search_path = ''
as $$
  select e.content_id
  from public.reading_events e
  where e.event_type in ('open','read')
    and e.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 3), 1), 14))
    and e.created_at <= now()
  group by e.content_id
  having count(distinct e.user_id) >= 5
  order by count(distinct e.user_id) desc, e.content_id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.most_read(integer, integer) from public;
grant execute on function public.most_read(integer, integer) to anon, authenticated;

-- 4. For the notification service only: stories already handled, and readers with a phone to notify.
create table if not exists public.news_alerts (
  content_id bigint primary key,
  handled_at timestamptz not null default now()
);
alter table public.news_alerts enable row level security;
revoke all on public.news_alerts from anon, authenticated, public;
grant select, insert, delete on public.news_alerts to service_role;

create or replace function public.push_readers(p_after uuid, p_limit integer)
returns table (user_id uuid)
language sql stable security invoker set search_path = ''
as $$
  select distinct d.user_id from public.push_devices d
  where d.disabled_at is null and d.user_id > p_after
  order by d.user_id
  limit least(greatest(p_limit, 1), 1000);
$$;
revoke all on function public.push_readers(uuid, integer) from public, anon, authenticated;
grant execute on function public.push_readers(uuid, integer) to service_role;
