'use client';
import Link from 'next/link';
import { FileText, LayoutTemplate, Plus } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty } from '@/components/ui';
import { DocsTree } from '@/components/docs';
import { useDb, useRows } from '@/lib/store';
import { ago } from '@/lib/utils';

export default function Docs() { return <Shell title="Docs"><D /></Shell>; }

function D() {
  const db = useDb();
  const { rows } = useRows('docs', { order: 'updated_at', select: 'id,title,client_id,is_template,content,updated_at,visibility' });
  const recent = rows.filter((d: any) => !d.is_template).slice(0, 12);
  const templates = rows.filter((d: any) => d.is_template);
  const fromTemplate = async (t: any) => { const d = await db.insert('docs', { title: t.title, content: t.content, visibility: 'team' }, true); if (d) location.href = '/docs/' + d.id; };
  return (
    <div className="docs">
      <DocsTree />
      <div className="col">
        <div className="card"><div className="hd"><h2>Recently edited</h2></div><div className="bd"><div className="list">
          {recent.map((d: any) => <Link key={d.id} href={'/docs/' + d.id} className="li" style={{ textDecoration: 'none' }}><span className="ib"><FileText /></span><span style={{ flex: 1 }}><div className="t">{d.title}</div><div className="m">Edited {ago(d.updated_at)}</div></span></Link>)}
          {!recent.length && <Empty title="No docs yet" text="Write SOPs, brand guides, briefs and meeting notes. Type / in a doc for headings, checklists and more." />}
        </div></div></div>
        {templates.length > 0 && <div className="card"><div className="hd"><h2>Start from a template</h2></div><div className="bd" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 10 }}>
          {templates.map((t: any) => <button key={t.id} className="btn" style={{ justifyContent: 'flex-start', minHeight: 52 }} onClick={() => fromTemplate(t)}><LayoutTemplate />{t.title}</button>)}
        </div></div>}
      </div>
    </div>
  );
}
