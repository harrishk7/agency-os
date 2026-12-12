-- =====================================================================
-- Agency OS — two agencies working at the same time
-- Agency A and Agency B each have an owner and an editor. They create the
-- same kinds of data side by side (same client names, same invoice numbers),
-- then each tries to read, change, delete, link to or message the other.
-- Creates its own TEST data and deletes it at the end. Run in SQL Editor.
-- =====================================================================
drop table if exists _r;
create temp table _r (n serial, area text, test text, expected text, actual text);
grant all on _r to authenticated;
grant usage on sequence _r_n_seq to authenticated;

-- ids: agency A = ...a, B = ...b; owners 1/3, editors 2/4
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select u.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email, '', now(), now(), now(), '{}', jsonb_build_object('full_name', u.name)
from (values
  ('ffffffff-0000-0000-0000-000000000001', 'twoag-owner-a@agencyos.test', 'Owner A'),
  ('ffffffff-0000-0000-0000-000000000002', 'twoag-editor-a@agencyos.test', 'Editor A'),
  ('ffffffff-0000-0000-0000-000000000003', 'twoag-owner-b@agencyos.test', 'Owner B'),
  ('ffffffff-0000-0000-0000-000000000004', 'twoag-editor-b@agencyos.test', 'Editor B')
) as u(id, email, name);
insert into agencies (id, name) values ('ffffffff-0000-0000-0000-00000000000a', 'TWOAG Agency A'), ('ffffffff-0000-0000-0000-00000000000b', 'TWOAG Agency B');
insert into memberships (agency_id, user_id, role) values
  ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-000000000001', 'owner'),
  ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-000000000002', 'editor'),
  ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-000000000003', 'owner'),
  ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-000000000004', 'editor');

-- helper to act as a user
create or replace function pg_temp.act(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false), set_config('request.jwt.claim.sub', uid, false);
$$;

-- ============ both agencies build their workspace (interleaved) ============
set role authenticated;
select pg_temp.act('ffffffff-0000-0000-0000-000000000001');
insert into clients (id, agency_id, name, deliverables) values ('ffffffff-0000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-00000000000a', 'Same Name Cafe', '[{"id":"d_reel","name":"Reels","qty":8,"freq":"month"}]');
insert into client_money (client_id, agency_id, retainer) values ('ffffffff-0000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-00000000000a', 40000);
select pg_temp.act('ffffffff-0000-0000-0000-000000000003');
insert into clients (id, agency_id, name) values ('ffffffff-0000-0000-0000-0000000000c2', 'ffffffff-0000-0000-0000-00000000000b', 'Same Name Cafe');
insert into client_money (client_id, agency_id, retainer) values ('ffffffff-0000-0000-0000-0000000000c2', 'ffffffff-0000-0000-0000-00000000000b', 15000);
select pg_temp.act('ffffffff-0000-0000-0000-000000000001');
insert into content (id, agency_id, client_id, title, stage, assignee_id) values ('ffffffff-0000-0000-0000-0000000000d1', 'ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'A reel', 'editing', 'ffffffff-0000-0000-0000-000000000002');
insert into invoices (id, agency_id, client_id, number, status, lines) values ('ffffffff-0000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'INV/26-27/001', 'sent', '[{"desc":"A","qty":1,"rate":40000}]');
insert into mood_items (agency_id, client_id, kind, title) values ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'note', 'A secret moodboard note');
insert into leads (id, agency_id, company) values ('ffffffff-0000-0000-0000-0000000000f1', 'ffffffff-0000-0000-0000-00000000000a', 'A lead');
insert into lead_money (lead_id, agency_id, value) values ('ffffffff-0000-0000-0000-0000000000f1', 'ffffffff-0000-0000-0000-00000000000a', 90000);
insert into projects (agency_id, client_id, name) values ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'A project');
insert into services (agency_id, name, rate) values ('ffffffff-0000-0000-0000-00000000000a', 'A service', 25000);
insert into docs (agency_id, title, visibility, created_by) values ('ffffffff-0000-0000-0000-00000000000a', 'A team doc', 'team', 'ffffffff-0000-0000-0000-000000000001');
insert into tasks (agency_id, title, assignee_id, created_by) values ('ffffffff-0000-0000-0000-00000000000a', 'A task', 'ffffffff-0000-0000-0000-000000000002', 'ffffffff-0000-0000-0000-000000000001');
insert into events (agency_id, title, start_at) values ('ffffffff-0000-0000-0000-00000000000a', 'A shoot', now());
insert into expenses (agency_id, amount, payee) values ('ffffffff-0000-0000-0000-00000000000a', 5000, 'A vendor');
insert into share_links (agency_id, client_id, token) values ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'twoag-token-a');
select pg_temp.act('ffffffff-0000-0000-0000-000000000003');
insert into content (id, agency_id, client_id, title, stage, assignee_id) values ('ffffffff-0000-0000-0000-0000000000d2', 'ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c2', 'B reel', 'editing', 'ffffffff-0000-0000-0000-000000000004');
insert into invoices (agency_id, client_id, number, status, lines) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c2', 'INV/26-27/001', 'sent', '[{"desc":"B","qty":1,"rate":15000}]');
insert into mood_items (agency_id, client_id, kind, title) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c2', 'note', 'B secret moodboard note');
insert into leads (agency_id, company) values ('ffffffff-0000-0000-0000-00000000000b', 'B lead');
insert into _r (area, test, expected, actual) values ('Same names', 'Both agencies can have a client called "Same Name Cafe"', 'yes', 'yes');
insert into _r (area, test, expected, actual) values ('Same names', 'Both agencies can use invoice number INV/26-27/001', 'yes', 'yes');

-- ============ what each owner sees ============
select pg_temp.act('ffffffff-0000-0000-0000-000000000001');
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own clients', '1', count(*)::text from clients where name = 'Same Name Cafe';
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own invoices', '1', count(*)::text from invoices where number = 'INV/26-27/001';
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own content', '1', count(*)::text from content where title in ('A reel', 'B reel');
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own mood board', '1', count(*)::text from mood_items where title like '% secret moodboard note';
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own leads', '1', count(*)::text from leads where company in ('A lead', 'B lead');
insert into _r (area, test, expected, actual) select 'Owner A sees', 'only own team list', '2', count(*)::text from memberships where agency_id in ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-00000000000b');
insert into _r (area, test, expected, actual) select 'Owner A sees', 'not Agency B itself', '0', count(*)::text from agencies where id = 'ffffffff-0000-0000-0000-00000000000b';
insert into _r (area, test, expected, actual) select 'Owner A sees', 'not B''s client in the name directory', '0', count(*)::text from client_directory where agency_id = 'ffffffff-0000-0000-0000-00000000000b';

select pg_temp.act('ffffffff-0000-0000-0000-000000000003');
insert into _r (area, test, expected, actual) select 'Owner B sees', 'only own clients', '1', count(*)::text from clients where name = 'Same Name Cafe';
insert into _r (area, test, expected, actual) select 'Owner B sees', 'only own invoices', '1', count(*)::text from invoices where number = 'INV/26-27/001';
insert into _r (area, test, expected, actual) select 'Owner B sees', 'none of A''s projects, services, docs, tasks, events, expenses, share links', '0',
  ((select count(*) from projects where name = 'A project') + (select count(*) from services where name = 'A service') + (select count(*) from docs where title = 'A team doc')
   + (select count(*) from tasks where title = 'A task') + (select count(*) from events where title = 'A shoot') + (select count(*) from expenses where payee = 'A vendor')
   + (select count(*) from share_links where token = 'twoag-token-a'))::text;

-- ============ Owner B attacks Agency A ============
do $$ declare k int; tot int := 0; begin
  update client_money set retainer = 1 where client_id = 'ffffffff-0000-0000-0000-0000000000c1'; get diagnostics k = row_count; tot := tot + k;
  update content set title = 'hacked' where id = 'ffffffff-0000-0000-0000-0000000000d1'; get diagnostics k = row_count; tot := tot + k;
  update invoices set status = 'cancelled' where id = 'ffffffff-0000-0000-0000-0000000000e1'; get diagnostics k = row_count; tot := tot + k;
  update mood_items set title = 'hacked' where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  update agencies set name = 'hacked' where id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  insert into _r (area, test, expected, actual) values ('B attacks A', 'change A''s client, content, invoice, mood board, agency name', '0 changed', tot || ' changed');
end $$;
do $$ declare k int; tot int := 0; begin
  delete from clients where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  delete from content where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  delete from invoices where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  delete from mood_items where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  delete from memberships where agency_id = 'ffffffff-0000-0000-0000-00000000000a'; get diagnostics k = row_count; tot := tot + k;
  insert into _r (area, test, expected, actual) values ('B attacks A', 'delete A''s clients, content, invoices, mood board, team', '0 deleted', tot || ' deleted');
end $$;
do $$ declare ok int := 0; begin
  begin insert into clients (agency_id, name) values ('ffffffff-0000-0000-0000-00000000000a', 'planted'); ok := ok + 1; exception when others then null; end;
  begin insert into content (agency_id, title) values ('ffffffff-0000-0000-0000-00000000000a', 'planted'); ok := ok + 1; exception when others then null; end;
  begin insert into invoices (agency_id, number) values ('ffffffff-0000-0000-0000-00000000000a', 'planted'); ok := ok + 1; exception when others then null; end;
  begin insert into mood_items (agency_id, kind, title) values ('ffffffff-0000-0000-0000-00000000000a', 'note', 'planted'); ok := ok + 1; exception when others then null; end;
  begin insert into memberships (agency_id, user_id, role) values ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-000000000003', 'owner'); ok := ok + 1; exception when others then null; end;
  begin insert into tasks (agency_id, title) values ('ffffffff-0000-0000-0000-00000000000a', 'planted'); ok := ok + 1; exception when others then null; end;
  insert into _r (area, test, expected, actual) values ('B attacks A', 'add rows inside Agency A (client, content, invoice, mood item, make self owner, task)', '0 added', ok || ' added');
end $$;
do $$ declare k int; begin
  update clients set agency_id = 'ffffffff-0000-0000-0000-00000000000a' where id = 'ffffffff-0000-0000-0000-0000000000c2'; get diagnostics k = row_count;
  insert into _r (area, test, expected, actual) values ('B attacks A', 'push own client into Agency A', '0 moved', k || ' moved');
exception when others then insert into _r (area, test, expected, actual) values ('B attacks A', 'push own client into Agency A', '0 moved', '0 moved');
end $$;
-- cross links: B's rows pointing at A's records
do $$ declare ok int := 0; begin
  begin insert into content (agency_id, client_id, title) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c1', 'link to A client'); ok := ok + 1; exception when others then null; end;
  begin insert into projects (agency_id, client_id, name) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c1', 'link to A client'); ok := ok + 1; exception when others then null; end;
  begin insert into mood_items (agency_id, client_id, content_id, kind, title) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-0000000000d1', 'note', 'link to A'); ok := ok + 1; exception when others then null; end;
  begin insert into share_links (agency_id, client_id, token) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c1', 'twoag-token-b-to-a'); ok := ok + 1; exception when others then null; end;
  begin insert into invoices (agency_id, client_id, number) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-0000000000c1', 'B/X'); ok := ok + 1; exception when others then null; end;
  insert into _r (area, test, expected, actual) values ('B links to A', 'own rows that point at A''s client or content (content, project, mood item, share link, invoice)', '0 linked', ok || ' linked');
end $$;
-- messages into the other agency
do $$ declare ok int := 0; begin
  begin insert into notifications (agency_id, user_id, title) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-000000000001', 'spam to A owner'); ok := ok + 1; exception when others then null; end;
  begin insert into reminders (agency_id, target_id, text, remind_at) values ('ffffffff-0000-0000-0000-00000000000b', 'ffffffff-0000-0000-0000-000000000002', 'spam to A editor', now()); ok := ok + 1; exception when others then null; end;
  begin insert into comments (agency_id, entity, entity_id, body, author_id) values ('ffffffff-0000-0000-0000-00000000000b', 'content', 'ffffffff-0000-0000-0000-0000000000d1', 'comment on A reel', 'ffffffff-0000-0000-0000-000000000003'); ok := ok + 1; exception when others then null; end;
  begin insert into tasks (agency_id, title, assignee_id, created_by) values ('ffffffff-0000-0000-0000-00000000000b', 'task for A editor', 'ffffffff-0000-0000-0000-000000000002', 'ffffffff-0000-0000-0000-000000000003'); ok := ok + 1; exception when others then null; end;
  insert into _r (area, test, expected, actual) values ('B messages A', 'notification / reminder / comment / task aimed at A''s people', '0 sent', ok || ' sent');
end $$;
-- storage: upload into A's folder
do $$ declare ok int := 0; begin
  -- if the upload is allowed we note it, then undo it straight away (variables survive the undo)
  begin insert into storage.objects (bucket_id, name, owner) values ('uploads', 'ffffffff-0000-0000-0000-00000000000a/mood/planted.png', 'ffffffff-0000-0000-0000-000000000003'); ok := 1; raise exception 'undo'; exception when others then null; end;
  insert into _r (area, test, expected, actual) values ('B attacks A', 'upload a file into A''s folder', '0 uploaded', ok || ' uploaded');
end $$;

-- ============ editors ============
select pg_temp.act('ffffffff-0000-0000-0000-000000000004');
insert into _r (area, test, expected, actual) select 'Editor B sees', 'only own assigned content', '1', count(*)::text from content where title in ('A reel', 'B reel');
insert into _r (area, test, expected, actual) select 'Editor B sees', 'nothing from A''s mood board', '0', count(*)::text from mood_items where agency_id = 'ffffffff-0000-0000-0000-00000000000a';
do $$ declare k int; begin update content set stage = 'approved' where id = 'ffffffff-0000-0000-0000-0000000000d1'; get diagnostics k = row_count;
  insert into _r (area, test, expected, actual) values ('Editor B attacks A', 'move A''s reel to approved', '0 changed', k || ' changed'); end $$;

-- ============ same agency, at the same time ============
select pg_temp.act('ffffffff-0000-0000-0000-000000000001');
do $$ declare ok int := 0; begin
  begin insert into invoices (agency_id, client_id, number) values ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-0000000000c1', 'INV/26-27/001'); ok := 1; exception when others then null; end;
  insert into _r (area, test, expected, actual) values ('Same agency clash', 'two invoices with the same number inside Agency A', 'blocked', case when ok = 1 then 'allowed' else 'blocked' end);
end $$;
reset role;

-- ============ what Agency A looks like after all of that ============
insert into _r (area, test, expected, actual) select 'A afterwards', 'A''s client untouched (retainer 40000)', '40000', retainer::text from client_money where client_id = 'ffffffff-0000-0000-0000-0000000000c1';
insert into _r (area, test, expected, actual) select 'A afterwards', 'A''s reel untouched', 'A reel / editing', title || ' / ' || stage from content where id = 'ffffffff-0000-0000-0000-0000000000d1';
insert into _r (area, test, expected, actual) select 'A afterwards', 'A''s team still 2 people', '2', count(*)::text from memberships where agency_id = 'ffffffff-0000-0000-0000-00000000000a';

-- ============ clean up ============
delete from agencies where id in ('ffffffff-0000-0000-0000-00000000000a', 'ffffffff-0000-0000-0000-00000000000b');
delete from auth.users where id::text like 'ffffffff-0000-0000-0000-00000000000%';
insert into _r (area, test, expected, actual) select 'Cleanup', 'test data removed', '0',
  ((select count(*) from agencies where name like 'TWOAG %') + (select count(*) from auth.users where email like 'twoag-%') + (select count(*) from clients where name = 'Same Name Cafe')
   + (select count(*) from content where title in ('link to A client','planted')) + (select count(*) from notifications where title = 'spam to A owner'))::text;

select n, area, test, expected, actual, case when expected = actual then 'PASS' else 'FAIL' end as result from _r order by n;
