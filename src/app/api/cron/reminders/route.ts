import { admin, caller, json, sendEmail, emailShell } from '@/lib/server';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const IST = 5.5 * 3600e3;
const istNow = () => new Date(Date.now() + IST);
const istDate = (d = istNow()) => d.toISOString().slice(0, 10);
const plus = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

function inQuiet(notify: any) {
  const from = notify?.quiet_from || '21:00', to = notify?.quiet_to || '08:00';
  const hm = istNow().toISOString().slice(11, 16);
  return from > to ? hm >= from || hm < to : hm >= from && hm < to;
}

async function run(onlyAgency?: string) {
  const a = admin();
  const base = process.env.NEXT_PUBLIC_APP_URL || '';
  const t = istDate(), tomorrow = plus(t, 1), in3 = plus(t, 3), in30 = plus(t, 30);
  const isMonday = istNow().getUTCDay() === 1, isFirst = t.endsWith('-01');
  let q = a.from('agencies').select('*').eq('status', 'active');
  if (onlyAgency) q = q.eq('id', onlyAgency);
  const { data: agencies } = await q;
  let created = 0, emailed = 0;

  for (const ag of agencies || []) {
    const auto = { assign_notify: true, deadline_24h: true, deadline_missed: true, invoice_due: true, renewal_30: true, monthly_retainers: true, weekly_report: true, ...(ag.settings?.automations || {}) };
    const out: any[] = [];
    const push = (user_id: string | null, type: string, title: string, body: string, link: string, dedupe: string) => { if (user_id) out.push({ agency_id: ag.id, user_id, type, title, body, link, dedupe }); };
    const { data: mems } = await a.from('memberships').select('user_id,role').eq('agency_id', ag.id).eq('status', 'active');
    const owners = (mems || []).filter((m: any) => ['owner', 'admin'].includes(m.role)).map((m: any) => m.user_id);
    const staff = (mems || []).filter((m: any) => ['owner', 'admin', 'manager'].includes(m.role)).map((m: any) => m.user_id);

    // 1. reminders that are due
    const { data: rems } = await a.from('reminders').select('*').eq('agency_id', ag.id).eq('done', false).is('sent_at', null).lte('remind_at', new Date().toISOString());
    for (const r of rems || []) push(r.target_id, 'reminder', '⏰ ' + r.text, 'Reminder', r.link || '/inbox', 'rem:' + r.id);
    if (rems?.length) await a.from('reminders').update({ sent_at: new Date().toISOString() }).in('id', rems.map((r: any) => r.id));

    // 2-3. deadlines
    const { data: content } = await a.from('content').select('id,title,assignee_id,soft_date,hard_date,stage').eq('agency_id', ag.id).not('stage', 'in', '(approved,published)');
    for (const c of content || []) {
      if (auto.deadline_24h) {
        if (c.soft_date === tomorrow) push(c.assignee_id, 'deadline', `Soft deadline tomorrow: ${c.title}`, 'Share a first version tomorrow.', '/work/' + c.id, `soft:${c.id}:${c.soft_date}`);
        if (c.hard_date === tomorrow) push(c.assignee_id, 'deadline', `Hard deadline tomorrow: ${c.title}`, 'The final version is due tomorrow.', '/work/' + c.id, `hard:${c.id}:${c.hard_date}`);
      }
      if (auto.deadline_missed && c.hard_date && c.hard_date < t) {
        push(c.assignee_id, 'deadline', `Overdue: ${c.title}`, `Hard deadline was ${c.hard_date}.`, '/work/' + c.id, `miss:${c.id}:${c.hard_date}`);
        staff.forEach((s: string) => push(s, 'deadline', `Missed deadline: ${c.title}`, `Was due ${c.hard_date}.`, '/work/' + c.id, `miss:${c.id}:${c.hard_date}`));
      }
    }

    // 4. invoices due / overdue
    if (auto.invoice_due) {
      const { data: invs } = await a.from('invoices').select('id,number,due_date,lines,discount,payments,client_id').eq('agency_id', ag.id).eq('status', 'sent');
      const { data: cls } = await a.from('clients').select('id,name').eq('agency_id', ag.id);
      const cname = (id: string) => cls?.find((c: any) => c.id === id)?.name || 'Client';
      for (const i of invs || []) {
        const sub = (i.lines || []).reduce((s: number, l: any) => s + (+l.qty || 0) * (+l.rate || 0), 0) * (1 - (+i.discount || 0) / 100);
        const paid = (i.payments || []).reduce((s: number, p: any) => s + (+p.amount || 0) + (+p.tds || 0), 0);
        if (paid >= sub - 0.5) continue; // roughly settled (tax excluded on purpose: reminders only)
        if (i.due_date === in3) owners.forEach((o: string) => push(o, 'invoice', `Invoice due in 3 days: ${cname(i.client_id)}`, `${i.number}`, '/money/invoice/' + i.id, `inv3:${i.id}`));
        if (i.due_date && i.due_date < t) { const wk = Math.floor(Date.parse(t) / (7 * 864e5)); owners.forEach((o: string) => push(o, 'invoice', `Overdue: ${cname(i.client_id)} · ${i.number}`, 'Send a WhatsApp reminder from the invoice.', '/money/invoice/' + i.id, `invod:${i.id}:${wk}`)); }
      }
    }
    // 5. renewals
    if (auto.renewal_30) {
      const { data: ren } = await a.from('clients').select('id,name,owner_id').eq('agency_id', ag.id).eq('renewal_date', in30);
      for (const c of ren || []) push(c.owner_id || owners[0], 'renewal', `Renewal in 30 days: ${c.name}`, 'Plan the renewal conversation.', '/clients/' + c.id, `ren:${c.id}:${in30}`);
    }
    // 6. retainer invoices on the 1st
    if (auto.monthly_retainers && isFirst) owners.forEach((o: string) => push(o, 'invoice', 'Create this month\'s retainer invoices', 'Money → Invoices → Create drafts', '/money', `ret:${t.slice(0, 7)}`));

    if (out.length) {
      const { data: ins } = await a.from('notifications').upsert(out, { onConflict: 'user_id,dedupe', ignoreDuplicates: true }).select('id');
      created += ins?.length || 0;
    }

    // 7. weekly founder summary (email only)
    if (auto.weekly_report && isMonday && process.env.RESEND_API_KEY) {
      const since = plus(t, -7);
      const [{ count: pub }, { count: newLeads }, { data: pays }] = await Promise.all([
        a.from('content').select('id', { count: 'exact', head: true }).eq('agency_id', ag.id).eq('stage', 'published').gte('updated_at', since),
        a.from('leads').select('id', { count: 'exact', head: true }).eq('agency_id', ag.id).gte('created_at', since),
        a.from('invoices').select('payments').eq('agency_id', ag.id),
      ]);
      const collected = (pays || []).flatMap((i: any) => i.payments || []).filter((p: any) => (p.date || '') >= since).reduce((s: number, p: any) => s + (+p.amount || 0), 0);
      const late = (content || []).filter((c: any) => c.hard_date && c.hard_date < t).length;
      const { data: ownerProfiles } = await a.from('profiles').select('id,email,full_name,notify').in('id', owners);
      for (const p of ownerProfiles || []) {
        const { data: done } = await a.from('notifications').select('id').eq('user_id', p.id).eq('dedupe', `wk:${t}`);
        if (done?.length || p.notify?.email === false) continue;
        await sendEmail(p.email, `${ag.name}: your week in numbers`, emailShell(`Last week at ${ag.name}`, `<p>Collected <b>${inr(collected)}</b> · Published <b>${pub || 0}</b> pieces · <b>${newLeads || 0}</b> new leads · <b>${late}</b> items past their hard deadline.</p>`, base ? { label: 'Open Agency OS', url: base + '/home' } : undefined));
        await a.from('notifications').insert({ agency_id: ag.id, user_id: p.id, type: 'report', title: 'Weekly summary emailed', dedupe: `wk:${t}`, done: true, read_at: new Date().toISOString(), emailed_at: new Date().toISOString() });
        emailed++;
      }
    }
  }

  // 8. email digest of unread, un-emailed notifications from the last day
  if (process.env.RESEND_API_KEY) {
    const since = new Date(Date.now() - 864e5).toISOString();
    let nq = a.from('notifications').select('id,user_id,agency_id,title,body,link').is('emailed_at', null).is('read_at', null).eq('done', false).gte('created_at', since).limit(1000);
    if (onlyAgency) nq = nq.eq('agency_id', onlyAgency);
    const { data: pend } = await nq;
    const byUser: Record<string, any[]> = {};
    (pend || []).forEach((n: any) => (byUser[n.user_id] = byUser[n.user_id] || []).push(n));
    const ids = Object.keys(byUser);
    if (ids.length) {
      const { data: profs } = await a.from('profiles').select('id,email,full_name,notify').in('id', ids);
      for (const p of profs || []) {
        if (!p.email || p.notify?.email === false || inQuiet(p.notify)) continue;
        const ns = byUser[p.id];
        const list = ns.slice(0, 12).map((n: any) => `<li style="margin:6px 0"><a href="${base}${n.link || '/inbox'}" style="color:#2A2826;font-weight:600">${n.title}</a>${n.body ? `<br><span style="color:#7A746B">${n.body}</span>` : ''}</li>`).join('');
        const r = await sendEmail(p.email, ns.length === 1 ? ns[0].title : `${ns.length} updates in Agency OS`, emailShell(`Hi ${(p.full_name || '').split(' ')[0] || 'there'}`, `<ul style="padding-left:18px">${list}</ul>`, base ? { label: 'Open inbox', url: base + '/inbox' } : undefined));
        if ((r as any).ok) { await a.from('notifications').update({ emailed_at: new Date().toISOString() }).in('id', ns.map((n: any) => n.id)); emailed++; }
      }
    }
  }
  return { created, emailed };
}

async function handle(req: Request) {
  const auth = req.headers.get('authorization') || '';
  const secret = process.env.CRON_SECRET;
  if (secret && auth === `Bearer ${secret}`) return json(await run());
  // a logged-in owner/admin can run it for their own agency from the Automations page
  const me = await caller(req);
  if (!me) return json({ error: 'Not allowed' }, 401);
  const { data: m } = await me.a.from('memberships').select('agency_id,role').eq('user_id', me.user.id).eq('status', 'active').in('role', ['owner', 'admin']);
  if (!m?.length && !me.profile?.is_super_admin) return json({ error: 'Owners and admins only' }, 403);
  if (me.profile?.is_super_admin && !m?.length) return json(await run());
  let total = { created: 0, emailed: 0 };
  for (const x of m || []) { const r = await run(x.agency_id); total = { created: total.created + r.created, emailed: total.emailed + r.emailed }; }
  return json(total);
}
export const GET = handle;
export const POST = handle;
