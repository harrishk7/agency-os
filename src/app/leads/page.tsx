'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Kanban, List, Link2, Copy } from 'lucide-react';
import { Shell, RoleGate } from '@/components/shell';
import { Seg, Empty, Chip, Modal } from '@/components/ui';
import { useEditors, leadWon } from '@/components/editors';
import { useMemberMap, Person } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { L_STAGES, SOURCES, inr, sum, today, fdate, cx } from '@/lib/utils';

export default function Leads() { return <Shell title="Leads"><Suspense><RoleGate cap="leads"><L /></RoleGate></Suspense></Shell>; }

function L() {
  const { members, settings, agency, toast, profile, caps } = useApp();
  const ed = useEditors();
  const db = useDb();
  const mm = useMemberMap();
  const sp = useSearchParams();
  const { rows } = useRows('leads');
  const [view, setView] = useState('board');
  const [f, setF] = useState({ owner: '', source: '', temp: '' });
  const [over, setOver] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  useEffect(() => { const o = sp.get('open'); if (o) ed.open('lead', { id: o }); /* eslint-disable-next-line */ }, [sp]);
  const t = today();
  const list = rows.filter((l: any) => (!f.owner || l.owner_id === f.owner) && (!f.source || l.source === f.source) && (!f.temp || l.temp === f.temp));
  const drop = async (id: string, st: string) => {
    setOver(null);
    const l = rows.find((x: any) => x.id === id); if (!l || l.stage === st) return;
    if (st === 'won') { await leadWon(l, db, members, settings); return; }
    const log = [{ id: Math.random().toString(36).slice(2), date: t, type: 'Stage', text: 'Moved to ' + L_STAGES.find((s) => s.k === st)?.l, by: profile?.full_name }, ...(l.log || [])];
    await db.update('leads', id, { stage: st, log }, true);
    if (st === 'lost') { toast('Add why it was lost', false); ed.open('lead', { id }); }
  };
  const Card = ({ l }: { l: any }) => {
    const late = l.next_date && l.next_date < t;
    return (
      <button className="kc" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)} onClick={() => ed.open('lead', { id: l.id })}>
        <span className="t">{l.company}</span><span className="m">{l.need || l.contact || l.source}</span>
        <span className="f"><span className="dot" style={{ background: l.temp === 'hot' ? 'var(--accent)' : l.temp === 'warm' ? '#C99A3A' : '#8E98A8' }} title={l.temp} />
          {caps.money && l.value ? <span className="small num">{inr(l.value)}/mo</span> : null}
          {!['won', 'lost'].includes(l.stage) && (l.next_date ? <Chip tone={late ? 'bad' : l.next_date === t ? 'acc' : 'mute'}>{late ? 'Missed ' : ''}{fdate(l.next_date)}</Chip> : <Chip tone="warn">No follow-up</Chip>)}
          <Person id={l.owner_id} map={mm} /></span>
      </button>
    );
  };
  const formUrl = typeof window !== 'undefined' ? `${location.origin}/f/${agency?.id}` : '';
  return (
    <>
      <div className="bar">
        <Seg value={view} onChange={setView} options={[['board', <><Kanban />Board</>], ['list', <><List />List</>]]} />
        <select aria-label="Owner" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="">Everyone's leads</option>{members.filter((m) => ['owner', 'admin', 'manager'].includes(m.role)).map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>
        <select aria-label="Source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="">All sources</option>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Temperature" value={f.temp} onChange={(e) => setF({ ...f, temp: e.target.value })}><option value="">Any temperature</option><option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option></select>
        <div className="row grow"><button className="btn" onClick={() => setForm(true)}><Link2 />Lead form</button><button className="btn pri" onClick={() => ed.open('lead')}><Plus />Add lead</button></div>
      </div>
      {!rows.length ? <div className="card"><Empty title="No leads yet" text="Add the brands you're talking to, or share your lead form on Instagram and your website."><button className="btn pri" onClick={() => ed.open('lead')}><Plus />Add your first lead</button></Empty></div>
        : view === 'board' ? (
          <div className="board">{L_STAGES.map((s) => { const ls = list.filter((l: any) => l.stage === s.k).sort((a: any, b: any) => (a.next_date || '9').localeCompare(b.next_date || '9'));
            return <section key={s.k} className={cx('colm', over === s.k && 'over')} onDragOver={(e) => { e.preventDefault(); setOver(s.k); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); drop(e.dataTransfer.getData('text/plain'), s.k); }}>
              <h3>{s.l}<span className="n">{ls.length}</span><span className="v">{caps.money && ls.length ? inr(sum(ls, (l: any) => l.value)) : ''}</span></h3>
              {ls.map((l: any) => <Card key={l.id} l={l} />)}</section>; })}</div>
        ) : (
          <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Company</th><th>Stage</th><th>Source</th>{caps.money && <th className="r">Value / mo</th>}<th>Follow-up</th><th>Owner</th></tr></thead><tbody>
            {list.slice().sort((a: any, b: any) => (a.next_date || '9').localeCompare(b.next_date || '9')).map((l: any) => (
              <tr key={l.id} className="link" onClick={() => ed.open('lead', { id: l.id })}><td data-l="Company"><b>{l.company}</b><div className="small muted">{l.need}</div></td>
                <td data-l="Stage"><Chip tone={l.stage === 'won' ? 'good' : l.stage === 'lost' ? 'mute' : ''}>{L_STAGES.find((s) => s.k === l.stage)?.l}</Chip></td><td data-l="Source">{l.source}</td>
                {caps.money && <td className="r" data-l="Value">{l.value ? inr(l.value) : ''}</td>}<td data-l="Follow-up">{l.next_date ? <Chip tone={l.next_date < t && !['won', 'lost'].includes(l.stage) ? 'bad' : 'mute'}>{fdate(l.next_date)}</Chip> : ''}</td><td data-l="Owner">{mm[l.owner_id]?.name}</td></tr>))}
          </tbody></table></div></div>
        )}
      <Modal open={form} onClose={() => setForm(false)}>
        <h2>Your lead form</h2>
        <p className="muted">Put this link in your Instagram bio, website or WhatsApp status. Every enquiry lands here as a new lead and notifies the owners.</p>
        <input readOnly value={formUrl} onFocus={(e) => e.target.select()} />
        <div className="acts"><a className="btn" href={formUrl} target="_blank" rel="noopener">Preview</a><button className="btn pri" onClick={async () => { try { await navigator.clipboard.writeText(formUrl); toast('Copied', false); } catch {} }}><Copy />Copy link</button></div>
      </Modal>
    </>
  );
}
