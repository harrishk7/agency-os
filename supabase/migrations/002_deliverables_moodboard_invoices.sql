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
