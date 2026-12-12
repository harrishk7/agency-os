import { admin, caller, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const a = admin();
    const { token, name, password, phone } = await req.json();
    const { data: inv } = await a.from('invites').select('*').eq('token', token).single();
    if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) return json({ error: 'This invite is no longer valid.' }, 410);
    let userId: string | null = null;
    const { data: existing } = await a.from('profiles').select('id').eq('email', inv.email).limit(1);
    if (existing?.length) {
      // existing account: must be logged in as that person
      const me = await caller(req);
      if (!me || me.user.id !== existing[0].id) return json({ error: 'You already have an account. Log in with ' + inv.email + ' first, then open this link again.', needLogin: true }, 401);
      userId = me.user.id;
    } else {
      if (!password || password.length < 8) return json({ error: 'Choose a password of at least 8 characters.' }, 400);
      const { data, error } = await a.auth.admin.createUser({ email: inv.email, password, email_confirm: true, user_metadata: { full_name: name || inv.name } });
      if (error) return json({ error: error.message }, 400);
      userId = data.user.id;
      await a.from('profiles').upsert({ id: userId, email: inv.email, full_name: name || inv.name, phone: phone || inv.phone });
    }
    const { error: mErr } = await a.from('memberships').upsert({ agency_id: inv.agency_id, user_id: userId, role: inv.role, status: 'active', client_ids: inv.client_ids }, { onConflict: 'agency_id,user_id' });
    if (mErr) return json({ error: mErr.message }, 400);
    await a.from('invites').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id);
    // tell the person who invited
    // (only if they're in this workspace: the super admin who created it usually isn't, and sees the new owner in the console instead)
    if (inv.invited_by) {
      const { data: inviter } = await a.from('memberships').select('id').eq('agency_id', inv.agency_id).eq('user_id', inv.invited_by).eq('status', 'active').maybeSingle();
      if (inviter) {
        const { error: nErr } = await a.from('notifications').insert({ agency_id: inv.agency_id, user_id: inv.invited_by, type: 'team', title: `${name || inv.name || inv.email} joined the team`, link: '/team' });
        if (nErr) console.error('invite notice', nErr.message);
      }
    }
    return json({ ok: true, email: inv.email, agency_id: inv.agency_id });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
