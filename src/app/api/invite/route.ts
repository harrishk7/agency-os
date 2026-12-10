import { caller, json, roleIn, token, sendEmail, emailShell } from '@/lib/server';
export const dynamic = 'force-dynamic';

const ROLE_LABEL: Record<string, string> = { owner: 'Owner', admin: 'Admin', manager: 'Manager', editor: 'Editor', designer: 'Designer', writer: 'Writer / Social' };

// create an invite (agency admins, or the super admin)
export async function POST(req: Request) {
  try {
    const me = await caller(req);
    if (!me) return json({ error: 'Please log in again.' }, 401);
    const { agency_id, email, name, phone, role, client_ids } = await req.json();
    if (!agency_id || !email || !role) return json({ error: 'Email and role are needed.' }, 400);
    const myRole = await roleIn(me.a, agency_id, me.user.id);
    const allowed = me.profile?.is_super_admin || ['owner', 'admin'].includes(myRole);
    if (!allowed) return json({ error: 'Only owners and admins can invite people.' }, 403);
    if (role === 'owner' && !(me.profile?.is_super_admin || myRole === 'owner')) return json({ error: 'Only an owner can invite another owner.' }, 403);
    const { data: ag } = await me.a.from('agencies').select('name').eq('id', agency_id).single();
    const t = token();
    const { data: inv, error } = await me.a.from('invites').insert({
      agency_id, email: String(email).trim().toLowerCase(), name, phone, role, client_ids: client_ids?.length ? client_ids : null, token: t, invited_by: me.user.id,
    }).select().single();
    if (error) return json({ error: error.message }, 400);
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    const link = `${base}/invite/${t}`;
    const mail = await sendEmail(inv.email, `You're invited to ${ag?.name} on Agency OS`,
      emailShell(`Join ${ag?.name}`, `${me.profile?.full_name || 'Your team'} invited you to join <b>${ag?.name}</b> as <b>${ROLE_LABEL[role]}</b>. The link works for 7 days.`, { label: 'Accept invite', url: link }));
    return json({ ok: true, link, emailed: !!(mail as any).ok, invite: inv });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
