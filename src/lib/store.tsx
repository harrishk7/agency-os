'use client';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sb, onChanged } from './supabase';
import { DEFAULT_SETTINGS, STAFF } from './utils';
import { MONEY, attachMoney, moneyForAgency, mergeMoney, splitMoney, saveMoney } from './moneyfields';

type Ctx = {
  ready: boolean;
  session: any;
  profile: any;
  memberships: any[];
  agency: any;
  role: string | null;
  settings: typeof DEFAULT_SETTINGS & Record<string, any>;
  members: any[];          // active members of current agency with profile
  caps: Record<string, boolean>;
  setAgency: (id: string) => void;
  reloadMe: () => Promise<void>;
  reloadMembers: () => Promise<void>;
  toast: (m: string, bad?: boolean) => void;
  signOut: () => Promise<void>;
};
const AppCtx = createContext<Ctx>(null as any);
let globalToast: ((m: string, bad?: boolean) => void) | null = null;
/** show a toast from anywhere (errors by default) */
export const toastNow = (m: string, bad = true) => globalToast?.(m, bad);
export const useApp = () => useContext(AppCtx);

function capsFor(role: string | null, settings: any, superAdmin: boolean) {
  const staff = !!role && STAFF.includes(role);
  const admin = role === 'owner' || role === 'admin';
  return {
    staff, admin, superAdmin,
    money: admin || (role === 'manager' && !!settings?.manager_money),
    leads: staff, clients: staff, team: staff, reports: staff, settings: admin, users: admin, automations: admin,
    assign: staff, approve: staff, freelancer: !!role && !staff,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [toastMsg, setToastMsg] = useState<{ m: string; bad?: boolean } | null>(null);
  const tRef = useRef<any>(null);

  const toast = useCallback((m: string, bad?: boolean) => {
    setToastMsg({ m, bad }); clearTimeout(tRef.current); tRef.current = setTimeout(() => setToastMsg(null), bad ? 9000 : 2800);
  }, []);
  globalToast = toast;

  const loadMe = useCallback(async (s: any) => {
    if (!s) { setProfile(null); setMemberships([]); return; }
    const c = sb();
    const [{ data: p }, { data: ms }] = await Promise.all([
      c.from('profiles').select('*').eq('id', s.user.id).single(),
      c.from('memberships').select('*, agency:agencies(*)').eq('user_id', s.user.id).eq('status', 'active'),
    ]);
    setProfile(p);
    const list = (ms || []).filter((m: any) => m.agency);
    setMemberships(list);
    let saved: string | null = null;
    try { saved = localStorage.getItem('aos-agency'); } catch {}
    const pick = list.find((m: any) => m.agency_id === saved) || list[0];
    setAgencyId(pick ? pick.agency_id : null);
  }, []);

  useEffect(() => {
    const c = sb();
    c.auth.getSession().then(async ({ data }) => { setSession(data.session); await loadMe(data.session); setReady(true); });
    const { data: sub } = c.auth.onAuthStateChange((ev, s) => {
      setSession(s);
      if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') loadMe(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadMe]);

  const membership = memberships.find((m) => m.agency_id === agencyId) || null;
  const agency = membership?.agency || null;
  const role = membership?.role || null;
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(agency?.settings || {}), automations: { ...DEFAULT_SETTINGS.automations, ...(agency?.settings?.automations || {}) } }), [agency]);

  const reloadMembers = useCallback(async () => {
    if (!agencyId) { setMembers([]); return; }
    const { data } = await sb().from('memberships').select('*, profile:profiles(*)').eq('agency_id', agencyId);
    setMembers((data || []).map((m: any) => ({ ...m, name: m.profile?.full_name || m.profile?.email || 'Member' })));
  }, [agencyId]);
  useEffect(() => { reloadMembers(); }, [reloadMembers]);
  useEffect(() => onChanged((t) => {
    if (t === 'memberships' || t === 'profiles' || t === '*') reloadMembers();
    if (t === 'agencies' || t === 'profiles' || t === '*') loadMe(session);
  }), [reloadMembers, loadMe, session]);

  const value: Ctx = {
    ready, session, profile, memberships, agency, role, settings, members,
    caps: capsFor(role, settings, !!profile?.is_super_admin),
    setAgency: (id) => { try { localStorage.setItem('aos-agency', id); } catch {} setAgencyId(id); },
    reloadMe: () => loadMe(session),
    reloadMembers, toast,
    signOut: async () => { await sb().auth.signOut(); window.location.href = '/login'; },
  };
  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className={'toast' + (toastMsg ? ' on' : '') + (toastMsg?.bad ? ' bad' : '')} role={toastMsg?.bad ? 'alert' : 'status'} aria-live="polite" onClick={() => setToastMsg(null)} style={toastMsg ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}>{toastMsg?.m}{toastMsg?.bad ? <span style={{ marginLeft: 12, opacity: .8, fontSize: 12 }}>✕</span> : null}</div>
    </AppCtx.Provider>
  );
}

/** live rows of one table for the current agency */
export function useRows<T = any>(table: string, opts: { order?: string; asc?: boolean; filter?: (q: any) => any; deps?: any[]; enabled?: boolean; select?: string; max?: number } = {}) {
  const { agency } = useApp();
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const enabled = opts.enabled !== false;
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!agency || !enabled) { setRows([]); setLoading(false); return; }
    const my = ++seq.current;
    // load in pages of 1000 (Supabase's per-request cap) so big agencies see everything
    const PAGE = 1000, MAX = opts.max || 20000;
    let all: any[] = [];
    // whole-agency lists: fetch the private money rows at the same time as the list itself
    const moneyP = MONEY[table] && !opts.filter ? moneyForAgency(table, agency.id) : null;
    for (let from = 0; from < MAX; from += PAGE) {
      let q = sb().from(table).select(opts.select || '*').eq('agency_id', agency.id);
      if (opts.filter) q = opts.filter(q);
      q = q.order(opts.order || 'created_at', { ascending: !!opts.asc });
      if ((opts.order || 'created_at') !== 'id') q = q.order('id', { ascending: true });
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (my !== seq.current) return; // a newer load started
      if (error) { console.error(table, error.message); break; }
      all = all.concat(data || []);
      if (!data || data.length < PAGE) break;
      if (from === 0 && !MONEY[table]) setRows(all); // show the first page right away
    }
    if (MONEY[table]) {
      const found = moneyP ? await moneyP : null;
      all = found ? mergeMoney(table, all, found) : await attachMoney(table, all);
      if (my !== seq.current) return;
    }
    setRows(all); setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agency?.id, table, enabled, ...(opts.deps || [])]);
  useEffect(() => onChanged((t) => { if (t === table || t === '*') load(); }), [load, table]);
  useEffect(() => {
    load();
    if (!agency || !enabled) return;
    let t: any;
    const ch = sb().channel(`${table}-${agency.id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `agency_id=eq.${agency.id}` }, () => { clearTimeout(t); t = setTimeout(load, 250); });
    // money fields live in a private table: refresh when those change too
    if (MONEY[table]) ch.on('postgres_changes', { event: '*', schema: 'public', table: MONEY[table].table, filter: `agency_id=eq.${agency.id}` }, () => { clearTimeout(t); t = setTimeout(load, 250); });
    ch.subscribe();
    return () => { clearTimeout(t); sb().removeChannel(ch); };
  }, [load, agency?.id, table, enabled]);
  return { rows, loading, reload: load, setRows };
}

/** small write helpers that show errors and keep an audit trail */
export function useDb() {
  const { agency, toast, profile } = useApp();
  const log = useCallback(async (action: string, entity: string, id: string, summary: string) => {
    if (!agency) return;
    await sb().from('activity').insert({ agency_id: agency.id, action, entity, entity_id: id, summary, actor_name: profile?.full_name });
  }, [agency, profile]);
  // money fields (retainer, lead/project value, fees) go to their private table
  const insert = useCallback(async (table: string, row: any, quiet = false) => {
    const [base, money] = splitMoney(table, row);
    const { data, error } = await sb().from(table).insert({ agency_id: agency.id, ...base }).select().single();
    if (error) { toast(error.message, true); return null; }
    if (money) {
      const mErr = await saveMoney(table, data.id, agency.id, money);
      if (mErr) { toast('Saved, but the amount was not: ' + mErr, true); return data; }
    }
    if (!quiet) toast('Saved');
    return money ? { ...data, ...money } : data;
  }, [agency, toast]);
  const update = useCallback(async (table: string, id: string, patch: any, quiet = false) => {
    const [base, money] = splitMoney(table, patch);
    const q = Object.keys(base).length ? sb().from(table).update(base).eq('id', id).select().single() : sb().from(table).select('*').eq('id', id).single();
    const { data, error } = await q;
    if (error) { toast(error.message, true); return null; }
    if (money) {
      const mErr = await saveMoney(table, id, data.agency_id, money);
      if (mErr) { toast('The amount was not saved: ' + mErr, true); return null; }
    }
    if (!quiet) toast('Saved');
    return MONEY[table] ? (await attachMoney(table, [data]))[0] : data;
  }, [toast]);
  const remove = useCallback(async (table: string, id: string) => {
    const { error } = await sb().from(table).delete().eq('id', id);
    if (error) { toast(error.message, true); return false; }
    toast('Deleted'); return true;
  }, [toast]);
  /** notify other people (never yourself) */
  const notify = useCallback(async (userIds: (string | null | undefined)[], n: { type?: string; title: string; body?: string; link?: string; dedupe?: string }) => {
    if (!agency) return;
    const ids = Array.from(new Set(userIds.filter(Boolean))).filter((u) => u !== profile?.id) as string[];
    if (!ids.length) return;
    // One plain insert per person. An upsert with a conflict target needs read access to the
    // other person's notifications, which the database rightly refuses, so every notice failed.
    // A repeat of the same dedupe key is caught by the unique (user_id, dedupe) rule and skipped.
    await Promise.all(ids.map(async (user_id) => {
      const { error } = await sb().from('notifications').insert({ agency_id: agency.id, user_id, type: n.type || 'info', title: n.title, body: n.body, link: n.link, dedupe: n.dedupe || null });
      if (error && error.code !== '23505') console.error('notify', error.message);
    }));
  }, [agency, profile]);
  return { insert, update, remove, notify, log };
}
