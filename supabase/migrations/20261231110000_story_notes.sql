-- Key points and a short summary for each story: drafted by AI, shown to readers only after an editor approves.
create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.editors enable row level security;
revoke all on public.editors from anon, authenticated, public;
grant select on public.editors to authenticated;
grant all on public.editors to service_role;
create policy "Editors see that they are editors" on public.editors for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.story_notes (
  content_id bigint primary key,
  title text not null,
  url text not null,
  points text[] not null check (cardinality(points) = 3),
  summary text not null check (char_length(summary) between 1 and 900),
  -- Amounts and names in the draft that are not in the story.
  flags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  drafted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create index if not exists story_notes_status_idx on public.story_notes (status, drafted_at desc);
alter table public.story_notes enable row level security;
revoke all on public.story_notes from anon, authenticated, public;
-- Readers get the text only, never who approved it or what was flagged.
grant select (content_id, points, summary, status) on public.story_notes to anon, authenticated;
grant all on public.story_notes to service_role;
create policy "Everyone reads approved notes" on public.story_notes for select to anon, authenticated using (status = 'approved');

create or replace function public.is_editor() returns boolean
language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.editors where user_id = (select auth.uid())) $$;

-- Runs with the owner's rights because readers cannot touch drafts. Each function checks for an editor first.
create or replace function public.story_note_drafts() returns setof public.story_notes
language plpgsql stable security definer set search_path = ''
as $$ begin
  if not exists (select 1 from public.editors e where e.user_id = auth.uid()) then
    raise exception 'Editors only' using errcode = 'insufficient_privilege';
  end if;
  return query select * from public.story_notes n where n.status = 'draft' order by n.drafted_at desc limit 100;
end $$;

-- Takes the drafts the editor has on screen, so "approve all" can never approve one that nobody has seen.
create or replace function public.review_story_notes(p_ids bigint[], p_status text) returns integer
language plpgsql security definer set search_path = ''
as $$ declare changed integer; begin
  if not exists (select 1 from public.editors e where e.user_id = auth.uid()) then
    raise exception 'Editors only' using errcode = 'insufficient_privilege';
  end if;
  if p_status not in ('draft', 'approved', 'rejected') then raise exception 'Unknown status'; end if;
  update public.story_notes set status = p_status, reviewed_at = now(), reviewed_by = auth.uid() where content_id = any (p_ids);
  get diagnostics changed = row_count;
  return changed;
end $$;

create or replace function public.edit_story_note(p_id bigint, p_points text[], p_summary text) returns void
language plpgsql security definer set search_path = ''
as $$ begin
  if not exists (select 1 from public.editors e where e.user_id = auth.uid()) then
    raise exception 'Editors only' using errcode = 'insufficient_privilege';
  end if;
  update public.story_notes set points = p_points, summary = p_summary, flags = '{}' where content_id = p_id;
end $$;

revoke all on function public.is_editor(), public.story_note_drafts(), public.review_story_notes(bigint[], text), public.edit_story_note(bigint, text[], text) from public, anon;
grant execute on function public.is_editor(), public.story_note_drafts(), public.review_story_notes(bigint[], text), public.edit_story_note(bigint, text[], text) to authenticated;
