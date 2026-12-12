-- =====================================================================
-- Agency OS — full database schema
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Safe to run again: it creates what is missing and refreshes policies.
-- =====================================================================

-- ---------- core: people, agencies, roles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  phone text,
  avatar_url text,
  is_super_admin boolean not null default false,
  upi text,
  skills text,
  notify jsonb not null default '{"inapp":true,"email":true,"quiet_from":"21:00","quiet_to":"08:00"}',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active','paused')),
  settings jsonb not null default '{}',
  note text,
  created_at timestamptz not null default now(),
  created_by uuid
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null check (role in ('owner','admin','manager','editor','designer','writer')),
  status text not null default 'active' check (status in ('active','deactivated')),
  client_ids uuid[],               -- null = all clients
  title text,
  rate numeric,
  rate_unit text,
  availability text not null default 'available',
  created_at timestamptz not null default now(),
  unique (agency_id, user_id)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  email text not null,
  name text,
  phone text,
  role text not null,
  client_ids uuid[],
  token text not null unique,
  invited_by uuid,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- helper functions (run as owner, bypass RLS safely) ----------
create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from profiles where id = auth.uid()), false)
$$;

create or replace function public.member_role(a uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from memberships m join agencies g on g.id = m.agency_id
  where m.agency_id = a and m.user_id = auth.uid() and m.status = 'active' and g.status = 'active'
$$;

create or replace function public.is_member(a uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.member_role(a) is not null $$;

create or replace function public.is_staff(a uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.member_role(a) in ('owner','admin','manager') $$;

create or replace function public.is_admin(a uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.member_role(a) in ('owner','admin') $$;

create or replace function public.can_money(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin(a) or (public.member_role(a) = 'manager'
    and coalesce((select (settings->>'manager_money')::boolean from agencies where id = a), false))
$$;

create or replace function public.can_client(a uuid, cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.agency_id = a and m.user_id = auth.uid()
    and m.status = 'active' and (m.client_ids is null or cid is null or cid = any(m.client_ids)))
$$;

-- new auth user -> profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, phone)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email,''), '@', 1)), new.phone)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- nobody can make themselves super admin from the app
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    new.is_super_admin := old.is_super_admin;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

-- only the super admin can pause/activate an agency
create or replace function public.guard_agency() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    new.status := old.status;
  end if;
  return new;
end $$;
drop trigger if exists guard_agency on public.agencies;
create trigger guard_agency before update on public.agencies for each row execute function public.guard_agency();

-- ---------- business tables ----------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  name text not null,
  legal_name text,
  status text not null default 'active',
  contract text default 'retainer',
  retainer numeric,
  owner_id uuid,
  start_date date,
  renewal_date date,
  gstin text,
  state text,
  industry text,
  color text default '#C8561F',
  ig_handle text,
  drive_url text,
  address text,
  contacts jsonb not null default '[]',
  notes text,
  approval_mode text not null default 'single',
  monthly_target jsonb not null default '{}',
  report_notes jsonb not null default '{}',
  files jsonb not null default '[]',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.clients add column if not exists files jsonb not null default '[]';

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  company text not null,
  contact text, phone text, email text,
  source text, stage text not null default 'new', temp text default 'warm',
  owner_id uuid, need text, value numeric, next_date date,
  city text, state text, link text, notes text, lost_reason text,
  client_id uuid,
  log jsonb not null default '[]',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  client_id uuid references public.clients on delete cascade,
  name text not null, type text, status text default 'active',
  value numeric, start_date date, end_date date, deliverables text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.content (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  client_id uuid references public.clients on delete cascade,
  project_id uuid,
  campaign_id uuid,
  title text not null,
  format text default 'reel',
  platform text default 'instagram',
  stage text not null default 'idea',
  assignee_id uuid,
  reviewer_id uuid,
  fee numeric,
  fee_paid boolean not null default false,
  soft_date date,
  hard_date date,
  publish_at timestamptz,
  brief text,
  caption text,
  links jsonb not null default '{}',
  versions jsonb not null default '[]',
  revisions int not null default 0,
  approved_at timestamptz,
  done_at timestamptz,
  locked boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  kind text not null default 'meeting',      -- shoot, meeting, event, campaign, festival, other
  title text not null,
  client_id uuid,
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  location text,
  notes text,
  attendees uuid[] not null default '{}',
  color text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  title text not null,
  description text,
  assignee_id uuid,
  due_date date,
  priority text not null default 'normal',
  status text not null default 'todo',
  client_id uuid,
  lead_id uuid,
  checklist jsonb not null default '[]',
  repeat text,
  done_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  entity text not null,
  entity_id uuid not null,
  body text not null,
  timecode numeric,
  version int,
  resolved boolean not null default false,
  mentions uuid[] not null default '{}',
  author_id uuid default auth.uid(),
  author_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists comments_entity on public.comments (entity, entity_id);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  client_id uuid,
  number text not null,
  type text default 'retainer',
  issue_date date not null default current_date,
  due_date date,
  period text,
  project_id uuid,
  status text not null default 'draft',   -- draft, sent, cancelled
  lines jsonb not null default '[]',
  discount numeric not null default 0,
  notes text,
  payments jsonb not null default '[]',
  sent_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  date date not null default current_date,
  amount numeric not null,
  category text not null default 'Other',
  payee text,
  member_id uuid,
  client_id uuid,
  mode text default 'UPI',
  note text,
  gst_amount numeric,
  recurring boolean not null default false,
  paid boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  name text not null, description text, unit text, rate numeric not null default 0,
  sac text default '998361', gst numeric not null default 18,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.docs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  parent_id uuid references public.docs on delete cascade,
  title text not null default 'Untitled',
  icon text,
  content jsonb,
  client_id uuid,
  visibility text not null default 'team',   -- team, staff, private
  is_template boolean not null default false,
  position int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  type text not null default 'info',
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  snooze_until timestamptz,
  done boolean not null default false,
  dedupe text,
  emailed_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (user_id, dedupe)
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  target_id uuid not null,
  text text not null,
  link text,
  remind_at timestamptz not null,
  done boolean not null default false,
  sent_at timestamptz,
  entity text, entity_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  actor_id uuid default auth.uid(),
  actor_name text,
  action text not null,
  entity text, entity_id uuid,
  summary text,
  created_at timestamptz not null default now()
);

create table if not exists public.login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  agency_id uuid,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.approval_links (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  token text not null unique,
  client_id uuid,
  content_ids uuid[] not null default '{}',
  expires_at timestamptz not null default now() + interval '30 days',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- updated_at
create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['clients','leads','projects','content','events','tasks','comments','invoices','expenses','services','docs'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch()', t);
  end loop;
end $$;

-- editors/designers/writers may only change their own work fields on content
create or replace function public.guard_content() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_staff(old.agency_id) then return new; end if;
  if old.locked then raise exception 'This item is approved and locked'; end if;
  new.agency_id := old.agency_id; new.client_id := old.client_id; new.project_id := old.project_id;
  new.title := old.title; new.fee := old.fee; new.fee_paid := old.fee_paid;
  new.assignee_id := old.assignee_id; new.reviewer_id := old.reviewer_id;
  new.soft_date := old.soft_date; new.hard_date := old.hard_date; new.publish_at := old.publish_at;
  new.approved_at := old.approved_at; new.locked := old.locked; new.brief := old.brief;
  if new.stage <> old.stage and new.stage in ('approved','published') then
    raise exception 'Only a manager can approve or publish';
  end if;
  return new;
end $$;
drop trigger if exists guard_content on public.content;
create trigger guard_content before update on public.content for each row execute function public.guard_content();

-- names of clients for everyone in the agency (no money columns)
-- (dropped first: update 2 below adds a column, and re-running this file must not try to take it away again)
drop view if exists public.client_directory;
create view public.client_directory as
  select id, agency_id, name, color, industry, ig_handle, status from public.clients
  where public.is_member(agency_id);
grant select on public.client_directory to authenticated;

-- can the current user see this content/task (for comments)
create or replace function public.can_see_entity(a uuid, ent text, eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff(a)
    or (ent = 'content' and exists (select 1 from content c where c.id = eid and (c.assignee_id = auth.uid() or c.reviewer_id = auth.uid())))
    or (ent = 'task' and exists (select 1 from tasks t where t.id = eid and (t.assignee_id = auth.uid() or t.created_by = auth.uid())))
    or (ent = 'doc' and public.is_member(a))
$$;

-- ---------- row level security ----------
do $$ declare t text; begin
  foreach t in array array['profiles','agencies','memberships','invites','clients','leads','projects','content','events','tasks','comments','invoices','expenses','services','docs','notifications','reminders','activity','login_events','approval_links'] loop
    execute format('alter table public.%I enable row level security', t);
    -- drop old policies so this file can be re-run
    execute (select coalesce(string_agg(format('drop policy if exists %I on public.%I;', policyname, t), ' '), 'select 1')
             from pg_policies where schemaname = 'public' and tablename = t);
  end loop;
end $$;

-- profiles
create policy p_sel on public.profiles for select using (
  id = auth.uid() or public.is_super_admin() or exists (
    select 1 from memberships a join memberships b on a.agency_id = b.agency_id
    where a.user_id = auth.uid() and a.status = 'active' and b.user_id = profiles.id));
create policy p_upd on public.profiles for update using (id = auth.uid() or public.is_super_admin());

-- agencies
create policy a_sel on public.agencies for select using (public.is_member(id) or public.is_super_admin());
create policy a_upd on public.agencies for update using (public.is_admin(id) or public.is_super_admin());
create policy a_ins on public.agencies for insert with check (public.is_super_admin());
create policy a_del on public.agencies for delete using (public.is_super_admin());

-- memberships
create policy m_sel on public.memberships for select using (user_id = auth.uid() or public.is_member(agency_id) or public.is_super_admin());
create policy m_all on public.memberships for all using (public.is_admin(agency_id) or public.is_super_admin()) with check (public.is_admin(agency_id) or public.is_super_admin());

-- invites
create policy i_all on public.invites for all using (public.is_admin(agency_id) or public.is_super_admin()) with check (public.is_admin(agency_id) or public.is_super_admin());

-- clients (staff, limited to assigned clients when set)
create policy c_sel on public.clients for select using (public.is_staff(agency_id) and public.can_client(agency_id, id));
create policy c_ins on public.clients for insert with check (public.is_staff(agency_id));
create policy c_upd on public.clients for update using (public.is_staff(agency_id));
create policy c_del on public.clients for delete using (public.is_admin(agency_id));

-- leads, projects, approval links: staff
create policy l_all on public.leads for all using (public.is_staff(agency_id)) with check (public.is_staff(agency_id));
create policy pr_all on public.projects for all using (public.is_staff(agency_id)) with check (public.is_staff(agency_id));
create policy al_all on public.approval_links for all using (public.is_staff(agency_id)) with check (public.is_staff(agency_id));

-- content
create policy ct_sel on public.content for select using (
  (public.is_staff(agency_id) and public.can_client(agency_id, client_id))
  or (public.is_member(agency_id) and (assignee_id = auth.uid() or reviewer_id = auth.uid())));
create policy ct_ins on public.content for insert with check (public.is_staff(agency_id));
create policy ct_upd on public.content for update using (public.is_staff(agency_id) or (public.is_member(agency_id) and assignee_id = auth.uid()));
create policy ct_del on public.content for delete using (public.is_staff(agency_id));

-- events (calendar)
create policy e_sel on public.events for select using (public.is_staff(agency_id)
  or (public.is_member(agency_id) and (auth.uid() = any(attendees) or kind = 'festival')));
create policy e_mod on public.events for all using (public.is_staff(agency_id)) with check (public.is_staff(agency_id));

-- tasks
create policy t_sel on public.tasks for select using (public.is_staff(agency_id)
  or (public.is_member(agency_id) and (assignee_id = auth.uid() or created_by = auth.uid())));
create policy t_ins on public.tasks for insert with check (public.is_member(agency_id));
create policy t_upd on public.tasks for update using (public.is_staff(agency_id)
  or (public.is_member(agency_id) and (assignee_id = auth.uid() or created_by = auth.uid())));
create policy t_del on public.tasks for delete using (public.is_staff(agency_id) or created_by = auth.uid());

-- comments
create policy cm_sel on public.comments for select using (public.can_see_entity(agency_id, entity, entity_id));
create policy cm_ins on public.comments for insert with check (public.can_see_entity(agency_id, entity, entity_id) and author_id = auth.uid());
create policy cm_upd on public.comments for update using (author_id = auth.uid() or public.is_staff(agency_id));
create policy cm_del on public.comments for delete using (author_id = auth.uid() or public.is_admin(agency_id));

-- money
create policy inv_all on public.invoices for all using (public.can_money(agency_id)) with check (public.can_money(agency_id));
create policy ex_sel on public.expenses for select using (public.can_money(agency_id) or (public.is_member(agency_id) and member_id = auth.uid()));
create policy ex_mod on public.expenses for all using (public.can_money(agency_id)) with check (public.can_money(agency_id));
create policy sv_sel on public.services for select using (public.is_staff(agency_id));
create policy sv_mod on public.services for all using (public.can_money(agency_id)) with check (public.can_money(agency_id));

-- docs
create policy d_sel on public.docs for select using (public.is_member(agency_id) and (
  visibility = 'team' or (visibility = 'staff' and public.is_staff(agency_id)) or created_by = auth.uid()));
create policy d_ins on public.docs for insert with check (public.is_member(agency_id));
create policy d_upd on public.docs for update using (public.is_staff(agency_id) or created_by = auth.uid());
create policy d_del on public.docs for delete using (public.is_admin(agency_id) or created_by = auth.uid());

-- notifications & reminders
create policy n_sel on public.notifications for select using (user_id = auth.uid());
create policy n_upd on public.notifications for update using (user_id = auth.uid());
create policy n_del on public.notifications for delete using (user_id = auth.uid());
create policy n_ins on public.notifications for insert with check (agency_id is not null and public.is_member(agency_id));
create policy r_sel on public.reminders for select using (target_id = auth.uid() or created_by = auth.uid() or public.is_staff(agency_id));
create policy r_ins on public.reminders for insert with check (public.is_member(agency_id));
create policy r_upd on public.reminders for update using (target_id = auth.uid() or created_by = auth.uid());
create policy r_del on public.reminders for delete using (created_by = auth.uid() or public.is_staff(agency_id));

-- audit log & logins
create policy ac_sel on public.activity for select using (public.is_admin(agency_id) or public.is_super_admin());
create policy ac_ins on public.activity for insert with check (public.is_member(agency_id));
create policy le_ins on public.login_events for insert with check (user_id = auth.uid());
create policy le_sel on public.login_events for select using (user_id = auth.uid() or public.is_super_admin()
  or (agency_id is not null and public.is_admin(agency_id)));

-- ---------- live updates ----------
do $$ declare t text; begin
  foreach t in array array['content','tasks','comments','notifications','events','leads','clients','invoices','expenses','docs','memberships','projects','services','reminders','invites','activity','approval_links'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;


-- =====================================================================
-- Agency OS — update 2: deliverables, mood board, invoice design, uploads
-- Safe to run more than once.
-- =====================================================================

-- ---------- deliverables per client ----------
alter table public.clients add column if not exists deliverables jsonb not null default '[]';
alter table public.clients add column if not exists delivered jsonb not null default '{}';   -- manual ticks: { "2026-12": { "<deliverable id>": 2 } }
alter table public.clients add column if not exists invoice_template text;
alter table public.content add column if not exists deliverable_id text;

-- move the old fixed Reels/Posts/... numbers into the new list (only where the list is still empty)
update public.clients c set deliverables = sub.list
from (
  select id, jsonb_agg(jsonb_build_object(
    'id', 'd_' || key, 'name', initcap(key) || 's', 'qty', (value)::text::numeric, 'freq', 'month',
    'platform', 'instagram', 'format', key) order by key) as list
  from public.clients, jsonb_each(monthly_target)
  where jsonb_typeof(value) = 'number' and (value)::text::numeric > 0
  group by id
) sub
where c.id = sub.id and c.deliverables = '[]'::jsonb;

-- ---------- invoice design ----------
alter table public.invoices add column if not exists design jsonb;    -- per-invoice override of the agency template
alter table public.invoices add column if not exists custom jsonb not null default '{}';  -- values for custom fields (PO number…)

-- ---------- mood board ----------
create table if not exists public.mood_items (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  client_id uuid references public.clients on delete cascade,
  content_id uuid references public.content on delete cascade,
  kind text not null default 'image',          -- image, link, video, color, font, note
  url text,
  storage_path text,
  title text,
  note text,
  color text,
  tags text[] not null default '{}',
  position double precision not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mood_items_client on public.mood_items (client_id, position);
drop trigger if exists touch_mood_items on public.mood_items;
create trigger touch_mood_items before update on public.mood_items for each row execute function public.touch();
alter table public.mood_items enable row level security;
drop policy if exists mi_sel on public.mood_items;
drop policy if exists mi_ins on public.mood_items;
drop policy if exists mi_upd on public.mood_items;
drop policy if exists mi_del on public.mood_items;
create policy mi_sel on public.mood_items for select using (public.is_member(agency_id));
create policy mi_ins on public.mood_items for insert with check (public.is_member(agency_id));
create policy mi_upd on public.mood_items for update using (public.is_staff(agency_id) or created_by = auth.uid());
create policy mi_del on public.mood_items for delete using (public.is_staff(agency_id) or created_by = auth.uid());

-- ---------- share links (mood boards for clients; no login) ----------
create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  kind text not null default 'mood',
  client_id uuid references public.clients on delete cascade,
  content_id uuid,
  token text not null unique,
  expires_at timestamptz not null default now() + interval '60 days',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.share_links enable row level security;
drop policy if exists sl_all on public.share_links;
create policy sl_all on public.share_links for all using (public.is_staff(agency_id)) with check (public.is_staff(agency_id));

-- ---------- live updates ----------
do $$ declare t text; begin
  foreach t in array array['mood_items','share_links'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- ---------- file uploads (mood board images, logo, signature) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', true, 8388608, array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'])
on conflict (id) do update set public = true, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;

-- files live under <agency id>/...; members of that agency may add files, staff or the uploader may delete
drop policy if exists "aos uploads read" on storage.objects;
drop policy if exists "aos uploads insert" on storage.objects;
drop policy if exists "aos uploads delete" on storage.objects;
create policy "aos uploads read" on storage.objects for select using (bucket_id = 'uploads');
create policy "aos uploads insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "aos uploads delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (owner = auth.uid() or public.is_staff(((storage.foldername(name))[1])::uuid)));

-- editors see which deliverables a piece counts towards (no money fields)
create or replace view public.client_directory as
  select id, agency_id, name, color, industry, ig_handle, status, deliverables from public.clients
  where public.is_member(agency_id);
grant select on public.client_directory to authenticated;

select 'update 2 applied' as status,
  (select count(*) from public.clients where deliverables <> '[]'::jsonb) as clients_with_deliverables;


-- =====================================================================
-- Agency OS — update 3: keep agencies apart, unique invoice numbers
-- Safe to run more than once.
-- =====================================================================

-- ---------- every link and every person on a row must belong to the row's own agency ----------
create or replace function public.guard_links() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n jsonb := to_jsonb(new);
  j jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  a uuid := (to_jsonb(new)->>'agency_id')::uuid;
  k text;
  u uuid;
begin
  if a is null then return new; end if;
  -- on edits, only look at fields that changed (old rows may name someone who has since left)
  if tg_op = 'UPDATE' and n->>'agency_id' = o->>'agency_id' then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into j from jsonb_each(j) where o->key is distinct from value;
  end if;
  -- records this row points at
  if j ? 'client_id' and j->>'client_id' is not null and not exists (select 1 from clients where id = (j->>'client_id')::uuid and agency_id = a) then
    raise exception 'That client belongs to another workspace' using errcode = '42501';
  end if;
  if j ? 'content_id' and j->>'content_id' is not null and not exists (select 1 from content where id = (j->>'content_id')::uuid and agency_id = a) then
    raise exception 'That content belongs to another workspace' using errcode = '42501';
  end if;
  if j ? 'project_id' and j->>'project_id' is not null and not exists (select 1 from projects where id = (j->>'project_id')::uuid and agency_id = a) then
    raise exception 'That project belongs to another workspace' using errcode = '42501';
  end if;
  if tg_table_name = 'docs' and j ? 'parent_id' and n->>'parent_id' is not null and not exists (select 1 from docs where id = (n->>'parent_id')::uuid and agency_id = a) then
    raise exception 'That folder belongs to another workspace' using errcode = '42501';
  end if;
  if tg_table_name = 'approval_links' and j ? 'content_ids' and exists (select 1 from jsonb_array_elements_text(coalesce(n->'content_ids', '[]'::jsonb)) x where not exists (select 1 from content where id = x::uuid and agency_id = a)) then
    raise exception 'That content belongs to another workspace' using errcode = '42501';
  end if;
  if tg_table_name = 'comments' and (j ? 'entity_id' or j ? 'entity') and (
       (n->>'entity' = 'content' and not exists (select 1 from content where id = (n->>'entity_id')::uuid and agency_id = a))
    or (n->>'entity' = 'task' and not exists (select 1 from tasks where id = (n->>'entity_id')::uuid and agency_id = a))
    or (n->>'entity' = 'doc' and not exists (select 1 from docs where id = (n->>'entity_id')::uuid and agency_id = a))) then
    raise exception 'That item belongs to another workspace' using errcode = '42501';
  end if;
  -- people this row is aimed at
  foreach k in array array['assignee_id', 'reviewer_id', 'target_id', 'member_id', 'owner_id'] loop
    if j ? k and j->>k is not null and not exists (select 1 from memberships where agency_id = a and user_id = (j->>k)::uuid) then
      raise exception 'That person is not part of this workspace' using errcode = '42501';
    end if;
  end loop;
  if tg_table_name = 'notifications' and j ? 'user_id' and not exists (select 1 from memberships where agency_id = a and user_id = (n->>'user_id')::uuid) then
    raise exception 'That person is not part of this workspace' using errcode = '42501';
  end if;
  if j ? 'attendees' then
    for u in select (jsonb_array_elements_text(j->'attendees'))::uuid loop
      if not exists (select 1 from memberships where agency_id = a and user_id = u) then
        raise exception 'That person is not part of this workspace' using errcode = '42501';
      end if;
    end loop;
  end if;
  if j ? 'mentions' then
    for u in select (jsonb_array_elements_text(j->'mentions'))::uuid loop
      if not exists (select 1 from memberships where agency_id = a and user_id = u) then
        raise exception 'That person is not part of this workspace' using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['content','projects','events','tasks','invoices','expenses','docs','leads','mood_items','share_links','approval_links','comments','notifications','reminders'] loop
    execute format('drop trigger if exists guard_links on public.%I', t);
    execute format('create trigger guard_links before insert or update on public.%I for each row execute function public.guard_links()', t);
  end loop;
end $$;

-- comments: only on items of the same agency
create or replace function public.can_see_entity(a uuid, ent text, eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select
    (ent = 'content' and exists (select 1 from content c where c.id = eid and c.agency_id = a and (public.is_staff(a) or c.assignee_id = auth.uid() or c.reviewer_id = auth.uid())))
    or (ent = 'task' and exists (select 1 from tasks t where t.id = eid and t.agency_id = a and (public.is_staff(a) or t.assignee_id = auth.uid() or t.created_by = auth.uid())))
    or (ent = 'doc' and public.is_member(a) and exists (select 1 from docs d where d.id = eid and d.agency_id = a))
    or (ent not in ('content', 'task', 'doc') and public.is_staff(a))
$$;

-- ---------- one invoice number per agency ----------
-- rename any duplicates that already exist (keeps the oldest, adds -2, -3… to the rest)
with d as (
  select id, number, row_number() over (partition by agency_id, number order by created_at, id) as rn
  from public.invoices where number is not null
)
update public.invoices i set number = d.number || '-' || d.rn from d where i.id = d.id and d.rn > 1;
create unique index if not exists invoices_agency_number on public.invoices (agency_id, number);

-- ---------- check ----------
select 'update 3 applied' as status,
  (select count(*) from pg_trigger where tgname = 'guard_links') as tables_guarded,
  (select count(*) from pg_indexes where indexname = 'invoices_agency_number') as invoice_number_rule;


-- =====================================================================
-- Agency OS — update 4: private agency notes, private pay rates
-- Safe to run more than once.
-- =====================================================================

-- ---------- super admin's note about an agency: only the super admin can read it ----------
-- (it used to sit on agencies.note, which every member of that agency could read)
create table if not exists public.agency_notes (
  agency_id uuid primary key references public.agencies on delete cascade,
  note text,
  updated_at timestamptz not null default now()
);
alter table public.agency_notes enable row level security;
drop policy if exists an_all on public.agency_notes;
create policy an_all on public.agency_notes for all using (public.is_super_admin()) with check (public.is_super_admin());

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agencies' and column_name = 'note') then
    insert into public.agency_notes (agency_id, note)
      select id, note from public.agencies where coalesce(note, '') <> ''
      on conflict (agency_id) do update set note = excluded.note, updated_at = now();
    alter table public.agencies drop column note;
  end if;
end $$;

-- ---------- pay rates: only people who can see money, and the person themself ----------
-- (they used to sit on memberships, which every member of the agency could read)
create table if not exists public.member_pay (
  membership_id uuid primary key references public.memberships on delete cascade,
  id uuid not null default gen_random_uuid() unique,
  agency_id uuid not null references public.agencies on delete cascade,
  user_id uuid not null,
  rate numeric,
  rate_unit text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.member_pay enable row level security;
drop policy if exists mp_sel on public.member_pay;
drop policy if exists mp_all on public.member_pay;
create policy mp_sel on public.member_pay for select using (public.can_money(agency_id) or user_id = auth.uid() or public.is_super_admin());
create policy mp_all on public.member_pay for all using (public.is_admin(agency_id) or public.is_super_admin())
  with check ((public.is_admin(agency_id) or public.is_super_admin())
    and exists (select 1 from public.memberships m where m.id = membership_id and m.agency_id = member_pay.agency_id and m.user_id = member_pay.user_id));

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'memberships' and column_name = 'rate') then
    insert into public.member_pay (membership_id, agency_id, user_id, rate, rate_unit)
      select id, agency_id, user_id, rate, rate_unit from public.memberships where rate is not null
      on conflict (membership_id) do update set rate = excluded.rate, rate_unit = excluded.rate_unit, updated_at = now();
    alter table public.memberships drop column rate;
    alter table public.memberships drop column rate_unit;
  end if;
end $$;

grant select, insert, update, delete on public.agency_notes, public.member_pay to authenticated, service_role;

-- ---------- check ----------
select 'update 4 applied' as status,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'agencies' and column_name = 'note') as agency_note_column_left,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'memberships' and column_name = 'rate') as member_rate_column_left;


-- =====================================================================
-- Agency OS — update 5: money fields only for people who can see money
-- Retainers, lead values, project values and freelancer fees used to sit on
-- clients / leads / projects / content, which managers (and, for content,
-- anyone assigned) could read. They now live in private tables:
--   client_money, lead_money, project_money  -> money roles only
--   content_pay                              -> money roles, and the person the work is assigned to
-- Service rates become money-roles-only too.
-- Safe to run more than once.
-- =====================================================================

-- ---------- tables ----------
create table if not exists public.client_money (
  client_id uuid primary key references public.clients on delete cascade,
  agency_id uuid not null references public.agencies on delete cascade,
  retainer numeric,
  updated_at timestamptz not null default now()
);
create table if not exists public.lead_money (
  lead_id uuid primary key references public.leads on delete cascade,
  agency_id uuid not null references public.agencies on delete cascade,
  value numeric,
  updated_at timestamptz not null default now()
);
create table if not exists public.project_money (
  project_id uuid primary key references public.projects on delete cascade,
  agency_id uuid not null references public.agencies on delete cascade,
  value numeric,
  updated_at timestamptz not null default now()
);
create table if not exists public.content_pay (
  content_id uuid primary key references public.content on delete cascade,
  agency_id uuid not null references public.agencies on delete cascade,
  fee numeric,
  fee_paid boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------- who can see and change them ----------
alter table public.client_money enable row level security;
alter table public.lead_money enable row level security;
alter table public.project_money enable row level security;
alter table public.content_pay enable row level security;

drop policy if exists cmo_all on public.client_money;
create policy cmo_all on public.client_money for all
  using (public.can_money(agency_id))
  with check (public.can_money(agency_id) and exists (select 1 from public.clients x where x.id = client_id and x.agency_id = client_money.agency_id));

drop policy if exists lmo_all on public.lead_money;
create policy lmo_all on public.lead_money for all
  using (public.can_money(agency_id))
  with check (public.can_money(agency_id) and exists (select 1 from public.leads x where x.id = lead_id and x.agency_id = lead_money.agency_id));

drop policy if exists pmo_all on public.project_money;
create policy pmo_all on public.project_money for all
  using (public.can_money(agency_id))
  with check (public.can_money(agency_id) and exists (select 1 from public.projects x where x.id = project_id and x.agency_id = project_money.agency_id));

drop policy if exists cp_sel on public.content_pay;
drop policy if exists cp_all on public.content_pay;
create policy cp_sel on public.content_pay for select using (
  public.can_money(agency_id)
  or (public.is_member(agency_id) and exists (select 1 from public.content c where c.id = content_id and c.assignee_id = auth.uid())));
create policy cp_all on public.content_pay for all
  using (public.can_money(agency_id))
  with check (public.can_money(agency_id) and exists (select 1 from public.content x where x.id = content_id and x.agency_id = content_pay.agency_id));

grant select, insert, update, delete on public.client_money, public.lead_money, public.project_money, public.content_pay to authenticated, service_role;

-- service rates: only people who make invoices
drop policy if exists sv_sel on public.services;
create policy sv_sel on public.services for select using (public.can_money(agency_id));

-- ---------- move existing values across, then remove the old columns ----------
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clients' and column_name = 'retainer') then
    insert into public.client_money (client_id, agency_id, retainer)
      select id, agency_id, retainer from public.clients where retainer is not null
      on conflict (client_id) do update set retainer = excluded.retainer, updated_at = now();
    alter table public.clients drop column retainer;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leads' and column_name = 'value') then
    insert into public.lead_money (lead_id, agency_id, value)
      select id, agency_id, value from public.leads where value is not null
      on conflict (lead_id) do update set value = excluded.value, updated_at = now();
    alter table public.leads drop column value;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'value') then
    insert into public.project_money (project_id, agency_id, value)
      select id, agency_id, value from public.projects where value is not null
      on conflict (project_id) do update set value = excluded.value, updated_at = now();
    alter table public.projects drop column value;
  end if;
end $$;

-- guard_content copied fee / fee_paid; those columns are about to go, so redefine it first
create or replace function public.guard_content() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_staff(old.agency_id) then return new; end if;
  if old.locked then raise exception 'This item is approved and locked'; end if;
  new.agency_id := old.agency_id; new.client_id := old.client_id; new.project_id := old.project_id;
  new.title := old.title;
  new.assignee_id := old.assignee_id; new.reviewer_id := old.reviewer_id;
  new.soft_date := old.soft_date; new.hard_date := old.hard_date; new.publish_at := old.publish_at;
  new.approved_at := old.approved_at; new.locked := old.locked; new.brief := old.brief;
  if new.stage <> old.stage and new.stage in ('approved','published') then
    raise exception 'Only a manager can approve or publish';
  end if;
  return new;
end $$;

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'content' and column_name = 'fee') then
    insert into public.content_pay (content_id, agency_id, fee, fee_paid)
      select id, agency_id, fee, coalesce(fee_paid, false) from public.content where fee is not null or fee_paid
      on conflict (content_id) do update set fee = excluded.fee, fee_paid = excluded.fee_paid, updated_at = now();
    alter table public.content drop column fee;
    alter table public.content drop column fee_paid;
  end if;
end $$;

-- ---------- live updates ----------
do $$ declare t text; begin
  foreach t in array array['client_money','lead_money','project_money','content_pay','agency_notes','member_pay'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- check ----------
select 'update 5 applied' as status,
  (select count(*) from information_schema.columns where table_schema = 'public'
     and ((table_name = 'clients' and column_name = 'retainer') or (table_name = 'leads' and column_name = 'value')
       or (table_name = 'projects' and column_name = 'value') or (table_name = 'content' and column_name in ('fee', 'fee_paid')))) as money_columns_left;
