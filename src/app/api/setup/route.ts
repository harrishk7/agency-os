import { admin, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

// first run: create the platform super admin (only works while none exists)
export async function GET() {
  try {
    const a = admin();
    const { count } = await a.from('profiles').select('id', { count: 'exact', head: true }).eq('is_super_admin', true);
    return json({ needed: !count });
  } catch (e: any) { return json({ needed: false, error: e.message }, 500); }
}

export async function POST(req: Request) {
  try {
    const a = admin();
    const { count } = await a.from('profiles').select('id', { count: 'exact', head: true }).eq('is_super_admin', true);
    if (count) return json({ error: 'Setup is already done. Log in instead.' }, 400);
    const { name, email, password } = await req.json();
    if (!email || !password || password.length < 8) return json({ error: 'Email and a password of at least 8 characters are needed.' }, 400);
    const { data, error } = await a.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
    if (error) return json({ error: error.message }, 400);
    await a.from('profiles').upsert({ id: data.user.id, email, full_name: name, is_super_admin: true, onboarded: true });
    return json({ ok: true });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
