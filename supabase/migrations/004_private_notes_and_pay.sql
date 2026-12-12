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
