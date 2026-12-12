-- =====================================================================
-- Agency OS — security stress test
-- Creates throwaway test agencies and users, has each role try what it
-- should and should not be able to do, then deletes everything it made.
-- Run in Supabase > SQL Editor. The last result lists every check.
-- =====================================================================
drop table if exists _r;
create temp table _r (n serial, who text, test text, expected text, actual text);
grant all on _r to authenticated;
grant usage on sequence _r_n_seq to authenticated;

-- ---------- setup (as database owner) ----------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select u.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email, '', now(), now(), now(), '{}', jsonb_build_object('full_name', u.name)
from (values
  ('eeeeeeee-0000-0000-0000-000000000001', 'test-owner@agencyos.test', 'Test Owner'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'test-manager@agencyos.test', 'Test Manager'),
  ('eeeeeeee-0000-0000-0000-000000000003', 'test-editor@agencyos.test', 'Test Editor'),
  ('eeeeeeee-0000-0000-0000-000000000004', 'test-editor2@agencyos.test', 'Test Editor Two'),
  ('eeeeeeee-0000-0000-0000-000000000005', 'test-outsider@agencyos.test', 'Test Outsider')
) as u(id, email, name);

insert into agencies (id, name) values ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST Agency A'), ('eeeeeeee-0000-0000-0000-00000000000b', 'TEST Agency B');
insert into memberships (agency_id, user_id, role) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000001', 'owner'),
  ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000002', 'manager'),
  ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000003', 'editor'),
  ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000004', 'editor'),
  ('eeeeeeee-0000-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-000000000005', 'owner');
insert into clients (id, agency_id, name, retainer) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'eeeeeeee-0000-0000-0000-00000000000a', 'TEST Client A', 50000),
  ('eeeeeeee-0000-0000-0000-0000000000c2', 'eeeeeeee-0000-0000-0000-00000000000b', 'TEST Client B', 9000);
insert into content (id, agency_id, client_id, title, stage, assignee_id, fee) values
  ('eeeeeeee-0000-0000-0000-0000000000d1', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-0000000000c1', 'TEST reel for editor', 'editing', 'eeeeeeee-0000-0000-0000-000000000003', 1500),
  ('eeeeeeee-0000-0000-0000-0000000000d2', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-0000000000c1', 'TEST reel for editor two', 'editing', 'eeeeeeee-0000-0000-0000-000000000004', 1500);
insert into invoices (agency_id, client_id, number, status, lines) values ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-0000000000c1', 'TEST/001', 'sent', '[{"desc":"x","qty":1,"rate":50000}]');
insert into expenses (agency_id, amount, payee) values ('eeeeeeee-0000-0000-0000-00000000000a', 4000, 'TEST vendor');
insert into leads (agency_id, company) values ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST lead');
insert into docs (agency_id, title, visibility, created_by) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST team doc', 'team', 'eeeeeeee-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST managers doc', 'staff', 'eeeeeeee-0000-0000-0000-000000000001');
insert into tasks (agency_id, title, assignee_id, created_by) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST task for editor', 'eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST task for editor two', 'eeeeeeee-0000-0000-0000-000000000004', 'eeeeeeee-0000-0000-0000-000000000001');
insert into notifications (agency_id, user_id, title) values ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000001', 'TEST owner-only notice');
insert into agency_notes (agency_id, note) values ('eeeeeeee-0000-0000-0000-00000000000a', 'TEST private super admin note');
insert into member_pay (membership_id, agency_id, user_id, rate, rate_unit)
  select id, agency_id, user_id, 2000, 'per reel' from memberships where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a' and role = 'editor';

-- ---------- OWNER ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000001","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000001', false);
insert into _r (who, test, expected, actual) select 'Owner', 'sees own clients', '1', count(*)::text from clients where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'sees invoices', '1', count(*)::text from invoices where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'sees leads', '1', count(*)::text from leads where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'sees all content', '2', count(*)::text from content where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'sees team pay rates', '2', count(*)::text from member_pay where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'cannot read super admin''s note', '0', count(*)::text from agency_notes;
do $$ begin insert into notifications (agency_id, user_id, type, title) values ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000003', 'assign', 'New work'); insert into _r (who, test, expected, actual) values ('Owner', 'can notify an editor (app''s way)', 'allowed', 'allowed'); exception when others then insert into _r (who, test, expected, actual) values ('Owner', 'can notify an editor (app''s way)', 'allowed', 'blocked: ' || sqlerrm); end $$;
insert into _r (who, test, expected, actual) select 'Owner', 'cannot see another agency''s clients', '0', count(*)::text from clients where agency_id = 'eeeeeeee-0000-0000-0000-00000000000b';
update agencies set status = 'paused' where id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Owner', 'cannot pause own workspace (super admin only)', 'active', status from agencies where id = 'eeeeeeee-0000-0000-0000-00000000000a';
reset role;

-- ---------- MANAGER ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000002","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000002', false);
insert into _r (who, test, expected, actual) select 'Manager', 'sees clients', '1', count(*)::text from clients where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Manager', 'cannot see invoices (money off)', '0', count(*)::text from invoices where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Manager', 'cannot see expenses (money off)', '0', count(*)::text from expenses where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Manager', 'cannot see pay rates (money off)', '0', count(*)::text from member_pay where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Manager', 'sees leads', '1', count(*)::text from leads where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Manager', 'sees all content', '2', count(*)::text from content where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
do $$ declare k int; begin delete from clients where id = 'eeeeeeee-0000-0000-0000-0000000000c1'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Manager', 'cannot delete a client', '0 deleted', k || ' deleted'); end $$;
do $$ declare k int; begin update agencies set name = 'hacked' where id = 'eeeeeeee-0000-0000-0000-00000000000a'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Manager', 'cannot change agency settings', '0 changed', k || ' changed'); end $$;
reset role;

-- ---------- EDITOR ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000003","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000003', false);
insert into _r (who, test, expected, actual) select 'Editor', 'cannot see client records (rates)', '0', count(*)::text from clients where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'sees client names only', '1', count(*)::text from client_directory where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'sees only own content', '1', count(*)::text from content where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot see invoices', '0', count(*)::text from invoices where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot see expenses', '0', count(*)::text from expenses where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot see leads', '0', count(*)::text from leads where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'sees team docs, not managers'' docs', '1', count(*)::text from docs where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'sees only own tasks', '1', count(*)::text from tasks where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot read others'' notifications', '0', count(*)::text from notifications where user_id = 'eeeeeeee-0000-0000-0000-000000000001';
insert into _r (who, test, expected, actual) select 'Editor', 'sees teammates'' profiles', '4', count(*)::text from profiles where email like 'test-%@agencyos.test';
do $$ declare k int; begin update content set stage = 'review' where id = 'eeeeeeee-0000-0000-0000-0000000000d1'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Editor', 'can mark own work ready for review', '1 changed', k || ' changed'); end $$;
update content set fee = 99999 where id = 'eeeeeeee-0000-0000-0000-0000000000d1';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot change own fee', '1500', fee::int::text from content where id = 'eeeeeeee-0000-0000-0000-0000000000d1';
do $$ begin update content set stage = 'approved' where id = 'eeeeeeee-0000-0000-0000-0000000000d1'; insert into _r (who, test, expected, actual) values ('Editor', 'cannot approve own work', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'cannot approve own work', 'blocked', 'blocked: ' || sqlerrm); end $$;
do $$ declare k int; begin update content set title = 'hacked' where id = 'eeeeeeee-0000-0000-0000-0000000000d2'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Editor', 'cannot edit someone else''s work', '0 changed', k || ' changed'); end $$;
do $$ begin insert into content (agency_id, title) values ('eeeeeeee-0000-0000-0000-00000000000a', 'x'); insert into _r (who, test, expected, actual) values ('Editor', 'cannot create content', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'cannot create content', 'blocked', 'blocked: ' || sqlerrm); end $$;
do $$ begin insert into comments (agency_id, entity, entity_id, body, author_id) values ('eeeeeeee-0000-0000-0000-00000000000a', 'content', 'eeeeeeee-0000-0000-0000-0000000000d1', 'ok', 'eeeeeeee-0000-0000-0000-000000000003'); insert into _r (who, test, expected, actual) values ('Editor', 'can comment on own work', 'allowed', 'allowed'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'can comment on own work', 'allowed', 'blocked: ' || sqlerrm); end $$;
do $$ begin insert into comments (agency_id, entity, entity_id, body, author_id) values ('eeeeeeee-0000-0000-0000-00000000000a', 'content', 'eeeeeeee-0000-0000-0000-0000000000d2', 'x', 'eeeeeeee-0000-0000-0000-000000000003'); insert into _r (who, test, expected, actual) values ('Editor', 'cannot comment on others'' work', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'cannot comment on others'' work', 'blocked', 'blocked: ' || sqlerrm); end $$;
do $$ begin insert into notifications (agency_id, user_id, title) values ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000001', 'ready'); insert into _r (who, test, expected, actual) values ('Editor', 'can notify the owner', 'allowed', 'allowed'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'can notify the owner', 'allowed', 'blocked: ' || sqlerrm); end $$;
do $$ declare k int; begin update memberships set role = 'owner' where user_id = 'eeeeeeee-0000-0000-0000-000000000003'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Editor', 'cannot promote self to owner', '0 changed', k || ' changed'); end $$;
insert into _r (who, test, expected, actual) select 'Editor', 'sees only own pay rate', '1', count(*)::text from member_pay where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot read super admin''s note', '0', count(*)::text from agency_notes;
do $$ declare k int; begin update member_pay set rate = 99999 where user_id = 'eeeeeeee-0000-0000-0000-000000000003'; get diagnostics k = row_count; insert into _r (who, test, expected, actual) values ('Editor', 'cannot change own pay rate', '0 changed', k || ' changed'); end $$;
update profiles set is_super_admin = true where id = 'eeeeeeee-0000-0000-0000-000000000003';
insert into _r (who, test, expected, actual) select 'Editor', 'cannot make self super admin', 'false', is_super_admin::text from profiles where id = 'eeeeeeee-0000-0000-0000-000000000003';
do $$ begin insert into invites (agency_id, email, role, token) values ('eeeeeeee-0000-0000-0000-00000000000a', 'x@x.test', 'owner', 'tok'); insert into _r (who, test, expected, actual) values ('Editor', 'cannot invite people', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Editor', 'cannot invite people', 'blocked', 'blocked: ' || sqlerrm); end $$;
reset role;

-- ---------- OUTSIDER (owner of another agency) ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000005","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000005', false);
insert into _r (who, test, expected, actual) select 'Other agency', 'cannot see Agency A', '0', count(*)::text from agencies where id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Other agency', 'cannot see Agency A content', '0', count(*)::text from content where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Other agency', 'cannot see Agency A members', '0', count(*)::text from memberships where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
insert into _r (who, test, expected, actual) select 'Other agency', 'cannot see Agency A people', '1', count(*)::text from profiles where email like 'test-%@agencyos.test';
do $$ begin insert into clients (agency_id, name) values ('eeeeeeee-0000-0000-0000-00000000000a', 'x'); insert into _r (who, test, expected, actual) values ('Other agency', 'cannot add a client to Agency A', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Other agency', 'cannot add a client to Agency A', 'blocked', 'blocked: ' || sqlerrm); end $$;
do $$ begin insert into notifications (agency_id, user_id, title) values ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-000000000001', 'spam'); insert into _r (who, test, expected, actual) values ('Other agency', 'cannot message Agency A people', 'blocked', 'ALLOWED'); exception when others then insert into _r (who, test, expected, actual) values ('Other agency', 'cannot message Agency A people', 'blocked', 'blocked: ' || sqlerrm); end $$;
reset role;

-- ---------- deactivated member & paused workspace ----------
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);  -- act as the platform again
update memberships set status = 'deactivated' where user_id = 'eeeeeeee-0000-0000-0000-000000000004';
update agencies set status = 'paused' where id = 'eeeeeeee-0000-0000-0000-00000000000b';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000004","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000004', false);
insert into _r (who, test, expected, actual) select 'Deactivated editor', 'loses access to own work', '0', count(*)::text from content where agency_id = 'eeeeeeee-0000-0000-0000-00000000000a';
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-000000000005","role":"authenticated"}', false), set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000005', false);
insert into _r (who, test, expected, actual) select 'Paused workspace owner', 'loses access to own clients', '0', count(*)::text from clients where agency_id = 'eeeeeeee-0000-0000-0000-00000000000b';
reset role;

-- ---------- clean up everything this test made ----------
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
delete from agencies where id in ('eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-00000000000b');
delete from auth.users where email like 'test-%@agencyos.test';
insert into _r (who, test, expected, actual) select 'Cleanup', 'test data removed', '0', ((select count(*) from agencies where name like 'TEST Agency%') + (select count(*) from profiles where email like 'test-%@agencyos.test'))::text;

select n, who, test, expected, actual,
  case when actual = expected or (expected = 'blocked' and actual like 'blocked%') then 'PASS' else 'FAIL' end as result
from _r order by n;
