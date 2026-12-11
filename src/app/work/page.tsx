'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Kanban, List, Plus, PackagePlus } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Seg, Modal, Empty, Chip } from '@/components/ui';
import { useEditors, useClientList, useMemberOpts } from '@/components/editors';
import { useMemberMap, Person, StageChip, DueChip, FormatIcon } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { deliverablesOf } from '@/lib/delivery';
import { STAGES, FORMATS, fmtLabel, platLabel, thisMonth, mLabel, shiftMonth, fdate, localDate, cx, sum, iso } from '@/lib/utils';

export default function Work() { return <Shell title="Work"><Board /></Shell>; }

function Board() {
  const { caps, profile, settings, toast } = useApp();
  const r = useRouter();
  const ed = useEditors();
  const db = useDb();
  const mm = useMemberMap();
  const clients = useClientList();
  const people = useMemberOpts();
  const cmap = useMemo(() => Object.fromEntries(clients.map((c: any) => [c.id, c])), [clients]);
  const { rows: content } = useRows('content');
  const [view, setView] = useState('board');
  const packCounts = (cid: string) => { const out: Record<string, number> = {}; deliverablesOf(cmap[cid] || {}).filter((d) => d.format && d.freq !== 'once').forEach((d) => { out[d.format!] = (out[d.format!] || 0) + (d.freq === 'week' ? Math.round(d.qty * 4.3) : +d.qty); }); return out; };
  const [f, setF] = useState({ client: '', editor: caps.staff ? '' : profile?.id || '', format: '' });
  const [over, setOver] = useState<string | null>(null);
  const [pack, setPack] = useState(false);
  const [pk, setPk] = useState<any>({ client: '', month: thisMonth(), counts: {} as Record<string, number>, assignee: '' });

  const list = content.filter((c: any) => (!f.client || c.client_id === f.client) && (!f.editor || c.assignee_id === f.editor) && (!f.format || c.format === f.format));
  const allowed = (st: string) => caps.staff || !['approved', 'published'].includes(st);
  const move = async (id: string, st: string) => {
    setOver(null);
    const c = content.find((x: any) => x.id === id); if (!c || c.stage === st) return;
    if (!allowed(st)) return toast('Only a manager can approve or publish', true);
    if (c.locked && !caps.staff) return toast('This item is approved and locked', true);
    const patch: any = { stage: st };
    if (st === 'published' && !c.done_at) patch.done_at = new Date().toISOString();
    if (st === 'approved') { patch.approved_at = new Date().toISOString(); patch.locked = true; if (!c.done_at) patch.done_at = new Date().toISOString(); }
    if (st === 'revisions') patch.revisions = (c.revisions || 0) + 1;
    const saved = await db.update('content', id, patch, true); if (!saved) return;
    toast(`${c.title} → ${STAGES.find((s) => s.k === st)?.l}`, false);
    if (st === 'review') await db.notify([c.reviewer_id, c.created_by], { type: 'review', title: `Ready for review: ${c.title}`, link: '/work/' + id });
    if (st === 'revisions') await db.notify([c.assignee_id], { type: 'changes', title: `Changes requested: ${c.title}`, body: `Revision round ${patch.revisions}`, link: '/work/' + id });
    if (st === 'approved' && settings.automations.approved_notify) await db.notify([c.assignee_id], { type: 'approved', title: `Approved: ${c.title} ✅`, link: '/work/' + id });
  };

  const makePack = async () => {
    const c = cmap[pk.client]; if (!c) return toast('Choose a client', true);
    const counts = Object.entries(pk.counts).filter(([, n]) => +n > 0) as [string, number][];
    if (!counts.length) return toast('Set how many of each format', true);
    const [y, m] = pk.month.split('-').map(Number); const days = new Date(y, m, 0).getDate();
    const total = sum(counts, ([, n]) => n); let i = 0;
    const rows: any[] = [];
    counts.forEach(([fmt, n]) => { for (let k = 1; k <= n; k++) { const day = Math.max(1, Math.round(((i + 0.5) / total) * days)); i++;
      rows.push({ title: `${c.name} · ${fmtLabel(fmt)} ${k}`, client_id: c.id, format: fmt, platform: 'instagram', stage: 'idea', assignee_id: pk.assignee || null, publish_at: new Date(iso(new Date(y, m - 1, day)) + 'T18:00:00').toISOString() }); } });
    for (const row of rows) await db.insert('content', row, true);
    if (pk.assignee) await db.notify([pk.assignee], { type: 'assign', title: `${rows.length} new items for ${c.name}`, body: mLabel(pk.month, true) + ' content pack', link: '/my-work' });
    toast(`${rows.length} items created for ${mLabel(pk.month, true)}`, false); setPack(false);
  };

  return (
    <>
      <div className="bar">
        <Seg value={view} onChange={setView} options={[['board', <><Kanban />Board</>], ['table', <><List />Table</>]]} />
        <select aria-label="Client" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">All clients</option>{clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        {caps.staff && <select aria-label="Assigned to" value={f.editor} onChange={(e) => setF({ ...f, editor: e.target.value })}><option value="">Everyone</option>{people.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
        <select aria-label="Format" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}><option value="">All formats</option>{FORMATS.map((x) => <option key={x.k} value={x.k}>{x.l}</option>)}</select>
        {caps.staff && <div className="row grow"><button className="btn" onClick={() => { setPk({ ...pk, client: f.client || clients[0]?.id || '', counts: packCounts(f.client || clients[0]?.id) }); setPack(true); }}><PackagePlus />Monthly pack</button><button className="btn pri" onClick={() => ed.open('content', { preset: { client_id: f.client || undefined } })}><Plus />Content</button></div>}
      </div>
      {!content.length ? <div className="card"><Empty title={caps.staff ? 'No content yet' : 'No work assigned to you yet'} text={caps.staff ? 'Add reels, posts and videos, or create a whole month for a client with Monthly pack.' : 'When a manager assigns you work it appears here and in My Work.'} /></div>
        : view === 'board' ? (
          <div className="board">{STAGES.map((s) => { const cs = list.filter((c: any) => c.stage === s.k).sort((a: any, b: any) => (a.hard_date || a.publish_at || '9').localeCompare(b.hard_date || b.publish_at || '9'));
            return (
              <section key={s.k} className={cx('colm', over === s.k && 'over')} aria-label={s.l} onDragOver={(e) => { e.preventDefault(); setOver(s.k); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), s.k); }}>
                <h3>{s.l}<span className="n">{cs.length}</span></h3>
                {(s.k === 'published' ? cs.slice(-15) : cs).map((c: any) => (
                  <button key={c.id} className="kc" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)} onClick={() => r.push('/work/' + c.id)}>
                    <span className="strip" style={{ background: cmap[c.client_id]?.color || 'var(--border2)' }} />
                    <span className="t">{c.title}</span>
                    <span className="m">{cmap[c.client_id]?.name} · {fmtLabel(c.format)}</span>
                    <span className="f"><DueChip c={c} />{c.revisions > 0 && <Chip tone={c.revisions >= (settings.rev_limit || 3) ? 'bad' : 'mute'}>{c.revisions} rev</Chip>}<Person id={c.assignee_id} map={mm} /></span>
                  </button>))}
              </section>); })}</div>
        ) : (
          <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Content</th><th>Client</th><th>Stage</th><th>Assigned</th><th>Soft</th><th>Hard</th><th>Publish</th>{caps.staff && <th className="r">Fee</th>}</tr></thead><tbody>
            {list.sort((a: any, b: any) => (a.publish_at || '9').localeCompare(b.publish_at || '9')).map((c: any) => (
              <tr key={c.id} className="link" onClick={() => r.push('/work/' + c.id)}>
                <td data-l="Content"><span className="row nw"><FormatIcon f={c.format} /><b>{c.title}</b></span></td><td data-l="Client">{cmap[c.client_id]?.name}</td><td data-l="Stage"><StageChip s={c.stage} /></td>
                <td data-l="Assigned">{mm[c.assignee_id]?.name || '—'}</td><td data-l="Soft">{fdate(c.soft_date)}</td><td data-l="Hard">{fdate(c.hard_date)}</td><td data-l="Publish">{fdate(localDate(c.publish_at))}</td>
                {caps.staff && <td className="r" data-l="Fee">{c.fee ? '₹' + c.fee : ''}</td>}
              </tr>))}
          </tbody></table></div></div>
        )}
      <Modal open={pack} onClose={() => setPack(false)}>
        <h2>Monthly content pack</h2>
        <p className="muted small">Creates every item for the month in one go, spread across the calendar as ideas. Adjust dates afterwards by dragging on the calendar.</p>
        <div className="grid2">
          <div className="fld"><label htmlFor="pc">Client</label><select id="pc" value={pk.client} onChange={(e) => setPk({ ...pk, client: e.target.value, counts: packCounts(e.target.value) })}>{clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="fld"><label htmlFor="pm">Month</label><input id="pm" type="month" value={pk.month} onChange={(e) => setPk({ ...pk, month: e.target.value })} /></div>
          {FORMATS.slice(0, 6).map((x) => <div key={x.k} className="fld"><label>{x.l}s</label><input type="number" min={0} value={pk.counts[x.k] || ''} onChange={(e) => setPk({ ...pk, counts: { ...pk.counts, [x.k]: +e.target.value } })} /></div>)}
          <div className="fld full"><label htmlFor="pa">Assign all to</label><select id="pa" value={pk.assignee} onChange={(e) => setPk({ ...pk, assignee: e.target.value })}><option value="">Assign later</option>{people.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        </div>
        <div className="acts"><button className="btn" onClick={() => setPack(false)}>Cancel</button><button className="btn pri" onClick={makePack}><PackagePlus />Create items</button></div>
      </Modal>
    </>
  );
}
