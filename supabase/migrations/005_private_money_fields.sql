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
