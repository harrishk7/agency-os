import { admin, json } from '@/lib/server';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('agency');
  try { const { data } = await admin().from('agencies').select('name,status,settings').eq('id', id).single();
    if (!data || data.status !== 'active') return json({ error: 'This form is not available.' }, 404);
    return json({ name: data.name, logo: data.settings?.logo || '' }); } catch (e: any) { return json({ error: e.message }, 500); }
}

export async function POST(req: Request) {
  try {
    const a = admin();
    const b = await req.json();
    if (!b.agency || !b.company || !(b.phone || b.email)) return json({ error: 'Add your business name and a phone or email.' }, 400);
    if (b.website) return json({ ok: true }); // honeypot
    const { data: ag } = await a.from('agencies').select('id,status').eq('id', b.agency).single();
    if (!ag || ag.status !== 'active') return json({ error: 'This form is not available.' }, 404);
    const { data: lead, error } = await a.from('leads').insert({ agency_id: ag.id, company: String(b.company).slice(0, 120), contact: b.contact, phone: b.phone, email: b.email, need: String(b.need || '').slice(0, 500), source: 'Website', stage: 'new', temp: 'warm', next_date: new Date().toISOString().slice(0, 10), log: [{ id: 'f', date: new Date().toISOString().slice(0, 10), type: 'Note', text: 'Came in through the lead form', by: 'Lead form' }] }).select().single();
    if (error) return json({ error: error.message }, 400);
    const { data: staff } = await a.from('memberships').select('user_id').eq('agency_id', ag.id).in('role', ['owner', 'admin', 'manager']).eq('status', 'active');
    if (staff?.length) await a.from('notifications').insert(staff.map((s: any) => ({ agency_id: ag.id, user_id: s.user_id, type: 'lead', title: `New lead: ${b.company}`, body: b.need || '', link: '/leads?open=' + lead.id })));
    return json({ ok: true });
  } catch (e: any) { return json({ error: e.message }, 500); }
}
