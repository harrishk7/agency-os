import { admin, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const t = new URL(req.url).searchParams.get('token');
    const a = admin();
    const { data: inv } = await a.from('invites').select('*, agency:agencies(name,status)').eq('token', t).single();
    if (!inv) return json({ error: 'This invite link is not valid.' }, 404);
    if (inv.accepted_at) return json({ error: 'This invite was already used. Log in instead.' }, 410);
    if (new Date(inv.expires_at) < new Date()) return json({ error: 'This invite has expired. Ask for a new one.' }, 410);
    const { data: users } = await a.from('profiles').select('id').eq('email', inv.email).limit(1);
    return json({ email: inv.email, name: inv.name, role: inv.role, agency: inv.agency?.name, exists: !!users?.length });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
