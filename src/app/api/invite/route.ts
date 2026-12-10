import { caller, json, roleIn, token, sendEmail, emailShell } from '@/lib/server';
export const dynamic = 'force-dynamic';

const ROLE_LABEL: Record<string, string> = { owner: 'Owner', admin: 'Admin', manager: 'Manager', editor: 'Editor', designer: 'Designer', writer: 'Writer / Social' };
const ROLES = Object.keys(ROLE_LABEL);

// invite someone to an agency (agency admins, or the super admin).
// If the email already has an Agency OS account, they are added straight away.
export async function POST(req: Request) {
  let step = 'start';
  try {
    step = 'auth';
    const me = await caller(req);
    if (!me) return json({ error: 'Your login expired. Log out and log in again.' }, 401);
    const body = await req.json();
    const agency_id = body.agency_id;
    const email = String(body.email || '').trim().toLowerCase();
    const role = String(body.role || '').toLowerCase();
    const { name, phone } = body;
    const client_ids = Array.isArray(body.client_ids) && body.client_ids.length ? body.client_ids : null;
    if (!agency_id) return json({ error: 'No workspace selected. Reload the page and try again.' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'That email address looks wrong.' }, 400);
    if (!ROLES.includes(role)) return json({ error: 'Choose a role.' }, 400);

    step = 'permission';
    const myRole = await roleIn(me.a, agency_id, me.user.id);
    const allowed = me.profile?.is_super_admin || ['owner', 'admin'].includes(myRole);
    if (!allowed) return json({ error: 'Only owners and admins can invite people.' }, 403);
    if (role === 'owner' && !(me.profile?.is_super_admin || myRole === 'owner')) return json({ error: 'Only an owner can make someone an owner.' }, 403);

    step = 'agency';
    const { data: ag, error: agErr } = await me.a.from('agencies').select('id,name').eq('id', agency_id).maybeSingle();
    if (agErr) throw agErr;
    if (!ag) return json({ error: 'Workspace not found.' }, 404);
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;

    // already has an account? add them directly
    step = 'existing';
    const { data: existing, error: exErr } = await me.a.from('profiles').select('id,full_name,phone').eq('email', email).limit(1);
    if (exErr) throw exErr;
    if (existing?.length) {
      const uid = existing[0].id;
      const { data: cur } = await me.a.from('memberships').select('id,role,status').eq('agency_id', agency_id).eq('user_id', uid).maybeSingle();
      if (cur && cur.status === 'active' && cur.role === role) return json({ error: `${existing[0].full_name || email} is already in ${ag.name} as ${ROLE_LABEL[role]}.` }, 400);
      step = 'add-member';
      const { error: mErr } = await me.a.from('memberships').upsert({ agency_id, user_id: uid, role, status: 'active', client_ids }, { onConflict: 'agency_id,user_id' });
      if (mErr) throw mErr;
      if (phone && !existing[0].phone) await me.a.from('profiles').update({ phone }).eq('id', uid);
      await me.a.from('notifications').insert({ agency_id, user_id: uid, type: 'team', title: `You were added to ${ag.name}`, body: `Role: ${ROLE_LABEL[role]}. Switch workspaces from the menu at the top left.`, link: '/' });
      await me.a.from('activity').insert({ agency_id, actor_id: me.user.id, actor_name: me.profile?.full_name, action: 'added', entity: 'member', entity_id: uid, summary: `${existing[0].full_name || email} as ${ROLE_LABEL[role]}` });
      await sendEmail(email, `You've been added to ${ag.name} on Agency OS`, emailShell(`You're in ${ag.name}`, `${me.profile?.full_name || 'Your team'} added you to <b>${ag.name}</b> as <b>${ROLE_LABEL[role]}</b>. Log in with your usual email and password, then pick ${ag.name} from the workspace menu.`, { label: 'Open Agency OS', url: base }));
      return json({ ok: true, added: true, name: existing[0].full_name || email, link: base + '/login' });
    }

    // new person: reuse a pending invite if there is one, else create
    step = 'invite';
    await me.a.from('invites').delete().eq('agency_id', agency_id).eq('email', email).is('accepted_at', null);
    const t = token();
    const { data: inv, error } = await me.a.from('invites').insert({ agency_id, email, name: name || null, phone: phone || null, role, client_ids, token: t, invited_by: me.user.id }).select().single();
    if (error) throw error;
    const link = `${base}/invite/${t}`;
    step = 'email';
    const mail = await sendEmail(email, `You're invited to ${ag.name} on Agency OS`,
      emailShell(`Join ${ag.name}`, `${me.profile?.full_name || 'Your team'} invited you to join <b>${ag.name}</b> as <b>${ROLE_LABEL[role]}</b>. The link works for 7 days.`, { label: 'Accept invite', url: link }));
    return json({ ok: true, link, emailed: !!(mail as any).ok, invite: inv });
  } catch (e: any) {
    console.error('[invite] failed at', step, e);
    return json({ error: `Invite failed (${step}): ${e?.message || e}` }, 500);
  }
}
