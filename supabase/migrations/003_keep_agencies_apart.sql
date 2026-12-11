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
