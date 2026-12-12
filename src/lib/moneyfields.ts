'use client';
// Money fields live in private tables that only money roles can read
// (plus, for content_pay, the person the work is assigned to). The rest of
// the app keeps using c.retainer / l.value / p.value / c.fee / c.fee_paid:
// these helpers join the private rows onto records after loading, and split
// the money fields out into the private table when saving.
import { sb } from './supabase';

type Spec = { table: string; key: string; fields: string[] };
export const MONEY: Record<string, Spec> = {
  clients: { table: 'client_money', key: 'client_id', fields: ['retainer'] },
  leads: { table: 'lead_money', key: 'lead_id', fields: ['value'] },
  projects: { table: 'project_money', key: 'project_id', fields: ['value'] },
  content: { table: 'content_pay', key: 'content_id', fields: ['fee', 'fee_paid'] },
};
/** private table -> base table, so a change to either refreshes lists */
export const MONEY_BASE: Record<string, string> = Object.fromEntries(Object.entries(MONEY).map(([base, s]) => [s.table, base]));

function merge(spec: Spec, rows: any[], found: Record<string, any>) {
  return rows.map((r) => {
    const m = found[r?.id];
    if (!m) return r;
    const add: any = {};
    for (const f of spec.fields) add[f] = m[f];
    return { ...r, ...add };
  });
}

/** join money fields onto rows; rows the database won't show money for are left without them */
export async function attachMoney<T = any>(table: string, rows: T[]): Promise<T[]> {
  const s = MONEY[table];
  if (!s || !rows?.length) return rows;
  const ids = (rows as any[]).map((r) => r?.id).filter(Boolean);
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 150) chunks.push(ids.slice(i, i + 150));
  // all batches at once, not one after another
  const res = await Promise.all(chunks.map((c) => sb().from(s.table).select([s.key, ...s.fields].join(',')).in(s.key, c)));
  if (res.some((r) => r.error)) return rows; // no access, or table not there yet: show the rest
  const found: Record<string, any> = {};
  for (const r of res) for (const m of (r.data || []) as any[]) found[m[s.key]] = m;
  return merge(s, rows as any[], found) as T[];
}

/** every money row of an agency (for whole-agency lists): one or two requests, started alongside the list */
export async function moneyForAgency(table: string, agencyId: string): Promise<Record<string, any> | null> {
  const s = MONEY[table];
  if (!s) return null;
  const found: Record<string, any> = {};
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await sb().from(s.table).select([s.key, ...s.fields].join(',')).eq('agency_id', agencyId).order(s.key).range(from, from + 999);
    if (error) return null;
    for (const m of (data || []) as any[]) found[m[s.key]] = m;
    if (!data || data.length < 1000) break;
  }
  return found;
}
export function mergeMoney<T = any>(table: string, rows: T[], found: Record<string, any>): T[] {
  const s = MONEY[table];
  return s ? (merge(s, rows as any[], found) as T[]) : rows;
}

export async function attachMoneyOne<T = any>(table: string, row: T | null): Promise<T | null> {
  if (!row) return row;
  return (await attachMoney(table, [row]))[0];
}

/** split a patch into base-table fields and private money fields */
export function splitMoney(table: string, patch: any): [any, any | null] {
  const s = MONEY[table];
  if (!s || !patch) return [patch, null];
  const base: any = {}; const money: any = {}; let has = false;
  for (const [k, v] of Object.entries(patch)) {
    if (s.fields.includes(k)) { if (v !== undefined) { money[k] = v === '' ? null : v; has = true; } } else base[k] = v;
  }
  return [base, has ? money : null];
}

/** write money fields for one record; returns an error message or null */
export async function saveMoney(table: string, id: string, agencyId: string, money: any): Promise<string | null> {
  const s = MONEY[table];
  if (!s || !money) return null;
  const { error } = await sb().from(s.table).upsert({ [s.key]: id, agency_id: agencyId, ...money, updated_at: new Date().toISOString() }, { onConflict: s.key });
  return error ? error.message : null;
}
