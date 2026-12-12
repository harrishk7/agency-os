import { caller, json } from '@/lib/server';
import { makeCode } from '@/lib/resetcode';
export const dynamic = 'force-dynamic';
// super admin makes a one-time password reset code for someone
export async function POST(req: Request) {
  const me = await caller(req);
  if (!me) return json({ error: 'Please log in again.' }, 401);
  if (!me.profile?.is_super_admin) return json({ error: 'Super admin only.' }, 403);
  const { email } = await req.json();
  const e = String(email || '').trim().toLowerCase();
  const { data: p } = await me.a.from('profiles').select('id,full_name,email').eq('email', e).maybeSingle();
  if (!p) return json({ error: 'No account uses that email.' }, 404);
  const { data: u, error } = await me.a.auth.admin.getUserById(p.id);
  if (error || !u?.user) return json({ error: 'Could not find that account.' }, 404);
  return json({ code: makeCode(p.id, u.user.updated_at || ''), name: p.full_name || p.email, email: p.email });
}
