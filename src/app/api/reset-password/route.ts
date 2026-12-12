import { admin, json } from '@/lib/server';
import { codeOk, same } from '@/lib/resetcode';
export const dynamic = 'force-dynamic';
const FAIL = 'reset-failed';
// reset a password with a code from the super admin (or the super admin's own passkey)
export async function POST(req: Request) {
  try {
    const { email, code, password } = await req.json();
    const e = String(email || '').trim().toLowerCase(); const c = String(code || '').trim();
    if (!e || !c) return json({ error: 'Enter your email and the reset code.' }, 400);
    if (String(password || '').length < 8) return json({ error: 'The new password needs at least 8 characters.' }, 400);
    const a = admin();
    const wrong = json({ error: 'That email and code do not match.' }, 400);
    const { data: p } = await a.from('profiles').select('id,is_super_admin').eq('email', e).maybeSingle();
    if (!p) return wrong;
    // 5 wrong tries in 15 minutes locks this account's reset for a while
    const since = new Date(Date.now() - 15 * 60e3).toISOString();
    const { count } = await a.from('login_events').select('id', { count: 'exact', head: true }).eq('user_id', p.id).eq('user_agent', FAIL).gte('created_at', since);
    if ((count || 0) >= 5) return json({ error: 'Too many wrong codes. Wait 15 minutes and try again.' }, 429);
    const { data: u } = await a.auth.admin.getUserById(p.id);
    if (!u?.user) return wrong;
    const pass = process.env.SUPER_ADMIN_PASSKEY || '';
    const ok = (p.is_super_admin && pass && same(c, pass)) || codeOk(c, p.id, u.user.updated_at || '');
    if (!ok) { await a.from('login_events').insert({ user_id: p.id, agency_id: null, user_agent: FAIL }); return wrong; }
    const { error } = await a.auth.admin.updateUserById(p.id, { password: String(password) });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  } catch (err: any) { return json({ error: err.message }, 500); }
}
