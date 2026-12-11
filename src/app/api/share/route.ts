import { admin, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

// public, read-only mood board for a share link
export async function GET(req: Request) {
  try {
    const a = admin();
    const token = new URL(req.url).searchParams.get('token') || '';
    const { data: l } = await a.from('share_links').select('*').eq('token', token).maybeSingle();
    if (!l || new Date(l.expires_at) < new Date()) return json({ error: 'This link has expired. Ask your agency for a new one.' }, 404);
    const [{ data: ag }, { data: client }] = await Promise.all([
      a.from('agencies').select('name,settings,status').eq('id', l.agency_id).single(),
      a.from('clients').select('name,color').eq('id', l.client_id).single(),
    ]);
    if (ag?.status !== 'active') return json({ error: 'This link is not available.' }, 404);
    let q = a.from('mood_items').select('id,kind,url,title,note,color,tags,position').eq('agency_id', l.agency_id).eq('client_id', l.client_id).order('position');
    q = l.content_id ? q.eq('content_id', l.content_id) : q.is('content_id', null);
    const { data: items } = await q;
    return json({ agency: ag?.name, logo: ag?.settings?.logo || '', client, items: items || [] });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
