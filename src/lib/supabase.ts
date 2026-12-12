'use client';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

// ---------- change signal ----------
// Every successful write anywhere in the app announces which table changed,
// so lists and detail pages refresh right away, whether or not the
// database's live-update signal arrives.
const bus = typeof window !== 'undefined' ? new EventTarget() : null;
const ALIASES: Record<string, string[]> = {
  clients: ['client_directory'],
  // private money tables refresh the records they belong to
  client_money: ['clients', 'client_directory'], lead_money: ['leads'], project_money: ['projects'], content_pay: ['content'],
};
export function announce(table: string) {
  if (!bus) return;
  [table, ...(ALIASES[table] || [])].forEach((t) => bus.dispatchEvent(new CustomEvent('changed', { detail: t })));
}
export function onChanged(cb: (table: string) => void) {
  if (!bus) return () => {};
  const h = (e: Event) => cb((e as CustomEvent).detail);
  bus.addEventListener('changed', h);
  return () => bus.removeEventListener('changed', h);
}

// ---------- pending writes (for the "Saving…" indicator) ----------
let pending = 0;
const pendingSubs = new Set<(n: number) => void>();
const setPending = (d: number) => { pending = Math.max(0, pending + d); pendingSubs.forEach((f) => f(pending)); };
export function onPending(cb: (n: number) => void) { pendingSubs.add(cb); cb(pending); return () => { pendingSubs.delete(cb); }; }

const watchedFetch: typeof fetch = async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : input?.url || '';
  const method = String(init?.method || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase();
  const isWrite = url.includes('/rest/v1/') && method !== 'GET' && method !== 'HEAD';
  if (!isWrite) return fetch(input, init);
  setPending(1);
  try {
    const res = await fetch(input, init);
    if (res.ok) {
      const table = url.split('/rest/v1/')[1]?.split(/[?/]/)[0];
      if (table && !table.startsWith('rpc')) setTimeout(() => announce(table), 0);
    }
    return res;
  } finally { setPending(-1); }
};

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      global: { fetch: watchedFetch },
    });
  }
  return client;
}

/** fetch an API route with the current user's token */
export async function api(path: string, body?: any, method = 'POST') {
  const { data } = await sb().auth.getSession();
  if (method !== 'GET') setPending(1);
  try {
    const res = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token || ''}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Something went wrong (${res.status}). Try again.`);
    // server routes can change several tables: refresh everything on screen
    if (method !== 'GET') announce('*');
    return json;
  } finally { if (method !== 'GET') setPending(-1); }
}
