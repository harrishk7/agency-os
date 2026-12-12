import { caller, json, token, sendEmail, emailShell } from '@/lib/server';
export const dynamic = 'force-dynamic';

async function guard(req: Request) {
  const me = await caller(req);
  if (!me) return { err: json({ error: 'Please log in again.' }, 401) };
  if (!me.profile?.is_super_admin) return { err: json({ error: 'Super admin only.' }, 403) };
  return { me };
}

// list agencies with pilot stats
export async function GET(req: Request) {
  const { me, err } = await guard(req); if (err) return err;
  const a = me!.a;
  const { data: ags } = await a.from('agencies').select('*').order('created_at', { ascending: false });
  const { data: notes } = await a.from('agency_notes').select('agency_id,note');
  const noteOf: Record<string, string> = {}; (notes || []).forEach((n: any) => (noteOf[n.agency_id] = n.note));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const out = await Promise.all((ags || []).map(async (g: any) => {
    const cnt = async (t: string, f?: (q: any) => any) => { let q = a.from(t).select('id', { count: 'exact', head: true }).eq('agency_id', g.id); if (f) q = f(q); const { count } = await q; return count || 0; };
    const [members, clients, leads, content, contentMonth, tasks, invoices, docs, logins7] = await Promise.all([
      cnt('memberships', (q) => q.eq('status', 'active')), cnt('clients'), cnt('leads'), cnt('content'),
      cnt('content', (q) => q.gte('created_at', monthStart.toISOString())), cnt('tasks'), cnt('invoices'), cnt('docs'),
      cnt('login_events', (q) => q.gte('created_at', weekAgo)),
    ]);
    const { data: last } = await a.from('login_events').select('created_at').eq('agency_id', g.id).order('created_at', { ascending: false }).limit(1);
    const { data: lastAct } = await a.from('activity').select('created_at').eq('agency_id', g.id).order('created_at', { ascending: false }).limit(1);
    const { data: owners } = await a.from('memberships').select('role, profile:profiles(full_name,email)').eq('agency_id', g.id).eq('role', 'owner');
    const { data: pending } = await a.from('invites').select('email,role,token,expires_at').eq('agency_id', g.id).is('accepted_at', null);
    return { ...g, note: noteOf[g.id] || '', stats: { members, clients, leads, content, contentMonth, tasks, invoices, docs, logins7 }, last_login: last?.[0]?.created_at, last_activity: lastAct?.[0]?.created_at, owners: owners || [], pending: pending || [] };
  }));
  return json({ agencies: out });
}

// create an agency and invite its owner
export async function POST(req: Request) {
  const { me, err } = await guard(req); if (err) return err;
  const a = me!.a;
  const { name, owner_email, owner_name, note } = await req.json();
  if (!name || !owner_email) return json({ error: 'Agency name and owner email are needed.' }, 400);
  const { data: ag, error } = await a.from('agencies').insert({ name, created_by: me!.user.id, settings: { inv_prefix: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'INV' } }).select().single();
  if (error) return json({ error: error.message }, 400);
  if (note) await a.from('agency_notes').upsert({ agency_id: ag.id, note });
  const email = String(owner_email).trim().toLowerCase();
  const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  const { data: existing } = await a.from('profiles').select('id,full_name').eq('email', email).limit(1);
  if (existing?.length) {
    const { error: mErr } = await a.from('memberships').upsert({ agency_id: ag.id, user_id: existing[0].id, role: 'owner', status: 'active' }, { onConflict: 'agency_id,user_id' });
    if (mErr) return json({ error: mErr.message }, 400);
    await a.from('notifications').insert({ agency_id: ag.id, user_id: existing[0].id, type: 'team', title: `You're the owner of ${name}`, body: 'Switch workspaces from the menu at the top left.', link: '/' });
    await sendEmail(email, `Your Agency OS workspace for ${name} is ready`, emailShell('Welcome to Agency OS', `A workspace for <b>${name}</b> has been added to your account and you are its <b>Owner</b>. Log in as usual and pick it from the workspace menu.`, { label: 'Open Agency OS', url: base }));
    return json({ ok: true, agency: ag, added: true, link: base + '/login' });
  }
  const t = token();
  const { error: iErr } = await a.from('invites').insert({ agency_id: ag.id, email, name: owner_name, role: 'owner', token: t, invited_by: me!.user.id });
  if (iErr) return json({ error: iErr.message }, 400);
  const link = `${base}/invite/${t}`;
  const mail = await sendEmail(owner_email, `Your Agency OS workspace for ${name} is ready`,
    emailShell(`Welcome to Agency OS`, `A workspace for <b>${name}</b> has been created and you are its <b>Owner</b>. Set your password to get started; the link works for 7 days.`, { label: 'Set up my workspace', url: link }));
  return json({ ok: true, agency: ag, link, emailed: !!(mail as any).ok });
}

// pause / activate / rename / join as support / delete
export async function PATCH(req: Request) {
  const { me, err } = await guard(req); if (err) return err;
  const a = me!.a;
  const { id, action, name, note } = await req.json();
  if (action === 'pause' || action === 'activate') await a.from('agencies').update({ status: action === 'pause' ? 'paused' : 'active' }).eq('id', id);
  else if (action === 'edit') {
    if (name) await a.from('agencies').update({ name }).eq('id', id);
    if (note !== undefined) await a.from('agency_notes').upsert({ agency_id: id, note, updated_at: new Date().toISOString() });
  }
  else if (action === 'join') await a.from('memberships').upsert({ agency_id: id, user_id: me!.user.id, role: 'admin', status: 'active', title: 'Platform support' }, { onConflict: 'agency_id,user_id' });
  else if (action === 'leave') await a.from('memberships').delete().eq('agency_id', id).eq('user_id', me!.user.id);
  else if (action === 'delete') await a.from('agencies').delete().eq('id', id);
  else return json({ error: 'Unknown action' }, 400);
  return json({ ok: true });
}
