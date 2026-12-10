'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { FileText, Plus, LayoutTemplate, Lock, Users } from 'lucide-react';
import { useApp, useDb, useRows } from '@/lib/store';
import { useClientList } from './editors';
import { cx } from '@/lib/utils';

const P = (t: string) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : undefined });
const H = (t: string, level = 2) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text: t }] });
const TL = (...items: string[]) => ({ type: 'taskList', content: items.map((t) => ({ type: 'taskItem', attrs: { checked: false }, content: [P(t)] })) });
export const STARTER_TEMPLATES = [
  { title: 'Content brief', content: { type: 'doc', content: [H('Goal'), P(''), H('Audience'), P(''), H('Hook (first 3 seconds)'), P(''), H('Script / shot list'), P(''), H('References'), P(''), H('Deliverables'), TL('Reel 9:16, under 30s', 'Cover image', 'Caption + hashtags')] } },
  { title: 'Meeting notes', content: { type: 'doc', content: [H('Attendees'), P(''), H('Discussed'), P(''), H('Decisions'), P(''), H('Action items'), TL('')] } },
  { title: 'Client onboarding checklist', content: { type: 'doc', content: [H('Before kickoff'), TL('Signed agreement', 'Advance invoice paid', 'Brand assets received (logo, fonts, colours)', 'Instagram / Meta access shared', 'Drive folder created'), H('Kickoff call'), TL('Goals and KPIs agreed', 'Approval contact confirmed', 'Posting days agreed'), H('First month'), TL('Content calendar shared', 'First batch approved')] } },
  { title: 'Monthly content plan', content: { type: 'doc', content: [H('Theme of the month'), P(''), H('Content pillars'), P(''), H('Key dates'), P(''), H('Planned posts'), P('')] } },
  { title: 'SOP', content: { type: 'doc', content: [H('Purpose'), P(''), H('Who does it'), P(''), H('Steps'), { type: 'orderedList', content: [{ type: 'listItem', content: [P('')] }] }, H('Checks before done'), TL('')] } },
];

export function DocsTree({ current }: { current?: string }) {
  const { caps } = useApp();
  const db = useDb();
  const clients = useClientList();
  const { rows: docs } = useRows('docs', { order: 'position', asc: true, select: 'id,title,parent_id,client_id,is_template,visibility,icon,updated_at' });
  const cmap = useMemo(() => Object.fromEntries(clients.map((c: any) => [c.id, c])), [clients]);
  const kids = (pid: string | null) => docs.filter((d: any) => (d.parent_id || null) === pid && !d.is_template);
  const Node = ({ d, depth }: { d: any; depth: number }) => (
    <>
      <Link href={'/docs/' + d.id} className={cx(current === d.id && 'on')} style={{ paddingLeft: 8 + depth * 14 }}>
        {d.visibility === 'private' ? <Lock style={{ width: 14, height: 14 }} /> : d.visibility === 'staff' ? <Users style={{ width: 14, height: 14 }} /> : <FileText style={{ width: 14, height: 14 }} />}<span className="ell">{d.title || 'Untitled'}</span></Link>
      {kids(d.id).map((k: any) => <Node key={k.id} d={k} depth={depth + 1} />)}
    </>
  );
  const roots = kids(null);
  const agencyDocs = roots.filter((d: any) => !d.client_id);
  const byClient: Record<string, any[]> = {}; roots.filter((d: any) => d.client_id).forEach((d: any) => (byClient[d.client_id] = byClient[d.client_id] || []).push(d));
  const templates = docs.filter((d: any) => d.is_template);
  const newDoc = async () => { const d = await db.insert('docs', { title: 'Untitled', visibility: 'team' }, true); if (d) location.href = '/docs/' + d.id; };
  return (
    <nav className="tree" aria-label="Docs">
      <button className="btn sm pri" onClick={newDoc} style={{ marginBottom: 6 }}><Plus />New doc</button>
      <div className="grp">Agency</div>
      {agencyDocs.map((d: any) => <Node key={d.id} d={d} depth={0} />)}
      {!agencyDocs.length && <span className="tiny muted" style={{ padding: '0 8px' }}>SOPs, processes, notes</span>}
      {Object.entries(byClient).map(([cid, ds]) => <div key={cid} style={{ display: 'grid', gap: 1 }}><div className="grp"><span className="dot" style={{ background: cmap[cid]?.color, marginRight: 6 }} />{cmap[cid]?.name || 'Client'}</div>{ds.map((d: any) => <Node key={d.id} d={d} depth={0} />)}</div>)}
      <div className="grp"><LayoutTemplate style={{ width: 13, height: 13, marginRight: 6 }} />Templates</div>
      {templates.map((d: any) => <Link key={d.id} href={'/docs/' + d.id} className={cx(current === d.id && 'on')}><LayoutTemplate style={{ width: 14, height: 14 }} /><span className="ell">{d.title}</span></Link>)}
      {!templates.length && caps.staff && <button className="btn sm ghost" onClick={async () => { for (const t of STARTER_TEMPLATES) await db.insert('docs', { ...t, is_template: true, visibility: 'team' }, true); }}>Add starter templates</button>}
    </nav>
  );
}
