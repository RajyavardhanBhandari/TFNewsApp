-- Every line raises an error if a reader could see or change something that is not theirs.
set role supabase_auth_admin;
insert into auth.users (id) select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 6) n;
reset role;
do $$ begin assert (select count(*) from public.profiles) = 6, 'Signing up creates a profile'; end $$;
insert into public.reading_events (user_id, content_id, event_type) select id, 7, 'open' from auth.users;
insert into public.reading_events (user_id, content_id, event_type) select id, 8, 'open' from auth.users limit 4;
insert into public.push_devices (user_id, expo_push_token, platform) select id, 'token-' || id || n, 'ios' from auth.users, generate_series(1, 2) n;

do $$ declare t text; begin
  select string_agg(tablename, ', ') into t from pg_tables where schemaname = 'public' and not rowsecurity;
  assert t is null, 'Row level security is off on: ' || t;
end $$;

set test.uid = '00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$ begin
  assert (select count(*) from public.reading_events) = 2, 'A reader sees only their own events';
  assert (select array_agg(content_id) from public.most_read(3, 10)) = array[7::bigint], 'Most read needs five different readers';
  insert into public.user_topic_affinity (user_id, topic_key, label, score) values ('00000000-0000-0000-0000-000000000001', 'ai', 'AI', 2);
  delete from public.reading_events where user_id <> '00000000-0000-0000-0000-000000000001';
  begin
    insert into public.reading_events (user_id, content_id, event_type) values ('00000000-0000-0000-0000-000000000002', 1, 'open');
    assert false, 'A reader wrote an event for someone else';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.news_alerts;
    assert false, 'A reader can see the alert list';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.push_readers('00000000-0000-0000-0000-000000000000', 10);
    assert false, 'A reader can list other readers';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role anon;
do $$ begin
  assert (select count(*) from public.most_read(3, 10)) = 1, 'Most read works before signing in';
  begin
    perform * from public.reading_events;
    assert false, 'Someone signed out can see events';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role service_role;
do $$ begin
  assert (select count(*) from public.push_readers('00000000-0000-0000-0000-000000000000', 10)) = 6, 'One row per reader, not per phone';
end $$;
reset role;

do $$ begin
  assert (select count(*) from public.reading_events) = 10, 'A reader deleted events of someone else';
end $$;
-- Key points: readers see approved text only, and only editors can approve.
insert into public.editors (user_id) values ('00000000-0000-0000-0000-000000000002');
insert into public.story_notes (content_id, title, url, points, summary) values (1, 't', 'u', '{a,b,c}', 's'), (2, 't', 'u', '{a,b,c}', 's');
set test.uid = '00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$ begin
  assert (select count(content_id) from public.story_notes) = 0, 'A reader sees a draft';
  assert not public.is_editor(), 'A reader counts as an editor';
  begin perform public.review_story_notes('{1}', 'approved'); assert false, 'A reader approved a draft'; exception when insufficient_privilege then null; end;
  begin perform public.story_note_drafts(); assert false, 'A reader listed drafts'; exception when insufficient_privilege then null; end;
  begin perform public.edit_story_note(1, '{x,y,z}', 'x'); assert false, 'A reader edited a draft'; exception when insufficient_privilege then null; end;
  begin insert into public.editors values ('00000000-0000-0000-0000-000000000001'); assert false, 'A reader became an editor'; exception when insufficient_privilege then null; end;
  begin update public.story_notes set status = 'approved'; assert false, 'A reader changed a note'; exception when insufficient_privilege then null; end;
end $$;
set test.uid = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.story_note_drafts()) = 2, 'An editor sees every draft';
  assert public.review_story_notes('{1}', 'approved') = 1;
  assert (select count(*) from public.story_note_drafts()) = 1;
end $$;
reset role;
set role anon;
do $$ begin
  assert (select array_agg(content_id) from public.story_notes) = array[1::bigint], 'Everyone sees approved notes only';
  begin perform reviewed_by from public.story_notes; assert false, 'Readers can see who approved'; exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from auth.users;
do $$ begin
  assert (select count(*) from public.reading_events) + (select count(*) from public.user_topic_affinity) = 0, 'Deleting an account leaves reading data behind';
end $$;
