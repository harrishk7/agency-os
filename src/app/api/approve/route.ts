import { admin, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

async function linkOf(a: any, token: string | null) {
  const { data: l } = await a.from('approval_links').select('*').eq('token', token).single();
  if (!l || new Date(l.expires_at) < new Date()) return null;
  return l;
}

export async function GET(req: Request) {
  try {
    const a = admin();
    const l = await linkOf(a, new URL(req.url).searchParams.get('token'));
    if (!l) return json({ error: 'This review link has expired. Ask your agency for a new one.' }, 404);
    const [{ data: ag }, { data: client }, { data: items }] = await Promise.all([
      a.from('agencies').select('name,settings,status').eq('id', l.agency_id).single(),
      a.from('clients').select('name,color').eq('id', l.client_id).single(),
      a.from('content').select('id,title,format,platform,stage,publish_at,caption,versions,links').in('id', l.content_ids.length ? l.content_ids : ['00000000-0000-0000-0000-000000000000']),
    ]);
    if (ag?.status !== 'active') return json({ error: 'This link is not available.' }, 404);
    const { data: cms } = await a.from('comments').select('entity_id,body,author_name,created_at,timecode').in('entity_id', l.content_ids.length ? l.content_ids : ['00000000-0000-0000-0000-000000000000']).order('created_at');
    return json({ agency: ag?.name, logo: ag?.settings?.logo || '', client, items: (items || []).sort((x: any, y: any) => (x.publish_at || '').localeCompare(y.publish_at || '')), comments: cms || [] });
  } catch (e: any) { return json({ error: e.message }, 500); }
}

export async function POST(req: Request) {
  try {
    const a = admin();
    const { token, content_id, action, name, comment } = await req.json();
    const l = await linkOf(a, token);
    if (!l || !l.content_ids.includes(content_id)) return json({ error: 'This review link has expired.' }, 404);
    const { data: c } = await a.from('content').select('*').eq('id', content_id).single();
    if (!c) return json({ error: 'Not found' }, 404);
    const who = (name || 'Client').slice(0, 60);
    if (action === 'approve') {
      await a.from('content').update({ stage: 'approved', locked: true, approved_at: new Date().toISOString(), done_at: c.done_at || new Date().toISOString() }).eq('id', c.id);
    } else if (action === 'changes') {
      if (!comment?.trim()) return json({ error: 'Tell us what to change.' }, 400);
      await a.from('content').update({ stage: 'revisions', revisions: (c.revisions || 0) + 1, locked: false }).eq('id', c.id);
    } else if (action !== 'comment') return json({ error: 'Unknown action' }, 400);
    if (comment?.trim()) await a.from('comments').insert({ agency_id: c.agency_id, entity: 'content', entity_id: c.id, body: comment.trim().slice(0, 2000), author_id: null, author_name: who + ' (client)', version: (c.versions || []).length || null });
    await a.from('activity').insert({ agency_id: c.agency_id, actor_id: null, actor_name: who + ' (client)', action: action === 'approve' ? 'approved' : action === 'changes' ? 'asked for changes on' : 'commented on', entity: 'content', entity_id: c.id, summary: c.title });
    const { data: staff } = await a.from('memberships').select('user_id').eq('agency_id', c.agency_id).in('role', ['owner', 'admin', 'manager']).eq('status', 'active');
    const ids = Array.from(new Set([...(staff || []).map((s: any) => s.user_id), c.assignee_id].filter(Boolean)));
    const title = action === 'approve' ? `Client approved: ${c.title} ✅` : action === 'changes' ? `Client wants changes: ${c.title}` : `Client comment: ${c.title}`;
    if (ids.length) await a.from('notifications').insert(ids.map((user_id) => ({ agency_id: c.agency_id, user_id, type: action === 'approve' ? 'approved' : 'changes', title, body: comment || `${who} via review link`, link: '/work/' + c.id })));
    return json({ ok: true });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
