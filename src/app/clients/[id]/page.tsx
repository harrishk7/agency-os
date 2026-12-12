'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Pencil, MessageCircle, Plus, Receipt, FileText, Download, ExternalLink, Trash2, FolderOpen, ChevronLeft, ChevronRight, Check, FilePlus2 } from 'lucide-react';
import { Shell, RoleGate } from '@/components/shell';
import { Tabs, Empty, Chip, Track, Modal, Form, confirmBox } from '@/components/ui';
import { useEditors } from '@/components/editors';
import { MoodBoard } from '@/components/moodboard';
import { useMemberMap, StageChip, DueChip, FormatIcon, Person } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { useMoney } from '@/lib/money';
import { delivery, FREQS } from '@/lib/delivery';
import { sb, onChanged } from '@/lib/supabase';
import { attachMoneyOne } from '@/lib/moneyfields';
import { makePDF } from '@/lib/pdf';
import { inr, rs, sum, thisMonth, shiftMonth, mLabel, fdate, fdateY, localDate, fmtLabel, wa, ago, iso, pd, today, uid, FORMATS, cx } from '@/lib/utils';

export default function ClientPage() { return <Shell title="Client"><Suspense><RoleGate cap="clients"><CP /></RoleGate></Suspense></Shell>; }

function CP() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const r = useRouter();
  const { caps, settings, agency, toast } = useApp();
  const ed = useEditors();
  const db = useDb();
  const mm = useMemberMap();
  const money = useMoney();
  const [c, setC] = useState<any>(null);
  const [tab, setTab] = useState(sp.get('tab') || 'overview');
  const { rows: content } = useRows('content', { filter: (q) => q.eq('client_id', id), deps: [id] });
  const { rows: projects } = useRows('projects', { filter: (q) => q.eq('client_id', id), deps: [id] });
  const { rows: docs } = useRows('docs', { filter: (q) => q.eq('client_id', id), order: 'position', asc: true, deps: [id] });
  const { rows: events } = useRows('events', { filter: (q) => q.eq('client_id', id), deps: [id] });
  const { rows: log } = useRows('activity', { enabled: caps.admin, deps: [id] });
  const [ym, setYm] = useState(thisMonth());
  const [proj, setProj] = useState<any>(null);
  const [file, setFile] = useState<any>(null);
  const [rep, setRep] = useState<any>(null);

  const load = async () => { const { data } = await sb().from('clients').select('*').eq('id', id).single(); setC(await attachMoneyOne('clients', data)); };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);
  useEffect(() => onChanged((t) => { if (t === 'clients' || t === '*') load(); }), /* eslint-disable-next-line */ [id]);
  useEffect(() => { if (c) setRep(c.report_notes?.[ym] || {}); }, [c, ym]);
  if (!c) return <div className="loading">Loading client…</div>;

  const month = content.filter((x: any) => (localDate(x.publish_at) || '').startsWith(ym));
  const published = month.filter((x: any) => x.stage === 'published');
  const dv = delivery(c, content, ym);
  const target = dv.target;
  const tick = async (did: string, n: number) => { const { data: fresh } = await sb().from('clients').select('delivered').eq('id', id).single(); const dl = fresh?.delivered || {}; const cur = +(dl?.[ym]?.[did] || 0); const next = Math.max(0, cur + n); await save({ delivered: { ...dl, [ym]: { ...(dl?.[ym] || {}), [did]: next } } }); };
  const invs = money.invoices.filter((i: any) => i.client_id === id).sort((a: any, b: any) => (b.issue_date || '').localeCompare(a.issue_date || ''));
  const owes = money.clientOwes(id), paid = money.clientPaid(id);
  const cost = sum(money.expenses.filter((e: any) => e.client_id === id), (e: any) => e.amount) + sum(content.filter((x: any) => x.fee_paid), (x: any) => x.fee);
  const pc = (c.contacts || [])[0] || {};
  const save = async (patch: any) => { const s = await db.update('clients', id, patch, true); if (s) setC(s); return s; };

  const statement = () => makePDF({ title: 'Statement', no: fdateY(today()), settings, agencyName: agency.name, to: { label: 'STATEMENT FOR', name: c.legal_name || c.name, address: c.address, gstin: c.gstin },
    meta: [['As of', fdateY(today())]], table: { head: ['Invoice', 'Date', 'Status', 'Balance'], align: ['l', 'l', 'l', 'r'], widths: [160, 110, 110, 135], rows: invs.filter((i: any) => i.balance > 0).map((i: any) => [i.number, fdateY(i.issue_date), i.state, rs(i.balance)]) },
    totals: [['Total outstanding', rs(owes), true]], sections: [['Payment details', [settings.bank, settings.upi ? 'UPI: ' + settings.upi : ''].filter(Boolean).join('\n')]], file: 'Statement ' + c.name });
  const reportPDF = async () => {
    await save({ report_notes: { ...(c.report_notes || {}), [ym]: rep } });
    makePDF({ title: 'Monthly report', no: mLabel(ym, true), settings, agencyName: agency.name, to: { label: 'PREPARED FOR', name: c.name }, meta: [['Month', mLabel(ym, true)], ['Delivered', `${dv.done} of ${target}`]],
      table: { head: ['Date', 'Format', 'Content', 'Link'], widths: [70, 80, 215, 150], rows: published.map((x: any) => [fdate(localDate(x.publish_at)), fmtLabel(x.format), x.title, x.links?.live || '']) },
      sections: [['Key numbers', rep.numbers], ['Highlights', rep.highlights], ['Plan for next month', rep.next]], file: `Report ${c.name} ${ym}` });
  };
  const newBrandGuide = async () => {
    const d = await db.insert('docs', { title: `${c.name} · Brand guide`, client_id: id, visibility: 'team', content: { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Colours & fonts' }] }, { type: 'paragraph' },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Tone of voice' }] }, { type: 'paragraph' },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: "Do's and don'ts" }] }, { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Logins & links' }] }, { type: 'paragraph' },
    ] } }, true);
    if (d) r.push('/docs/' + d.id);
  };

  const cells = () => { const [y, m] = ym.split('-').map(Number); const first = new Date(y, m - 1, 1); const start = (first.getDay() + 6) % 7; const days = new Date(y, m, 0).getDate(); const out: string[] = []; for (let i = 0; i < 42; i++) { const dn = i - start + 1; if (i >= 35 && dn > days) break; out.push(iso(new Date(y, m - 1, dn))); } return out; };
  const tabs: [string, string][] = [['overview', 'Overview'], ['calendar', 'Calendar'], ['grid', 'IG grid'], ['work', `Work (${content.length})`], ['projects', `Projects (${projects.length})`], ...(caps.money ? [['money', 'Money'] as [string, string]] : []), ['mood', 'Mood board'], ['docs', `Docs (${docs.length})`], ['files', 'Files'], ...(caps.admin ? [['log', 'Log'] as [string, string]] : [])];

  return (
    <>
      <div className="card pad" style={{ display: 'grid', gap: 12 }}>
        <div className="row">
          <Link href="/clients" className="btn icon ghost" aria-label="Back"><ChevronLeft /></Link>
          <span className="ib" style={{ background: c.color, color: '#fff', width: 42, height: 42 }}><b style={{ fontSize: 17 }}>{c.name[0]}</b></span>
          <div style={{ marginRight: 'auto' }}><h1 style={{ fontSize: 22 }}>{c.name}</h1><p className="muted small">{[c.contract, caps.money && c.retainer ? inr(c.retainer) + '/mo' : '', mm[c.owner_id]?.name ? 'Owner ' + mm[c.owner_id].name : '', c.ig_handle].filter(Boolean).join(' · ')}</p></div>
          <Chip tone={c.status === 'active' ? 'good' : 'warn'}>{c.status}</Chip>
          {pc.phone && <a className="btn" href={wa(pc.phone, `Hi ${pc.name || ''}, `)} target="_blank" rel="noopener"><MessageCircle />WhatsApp</a>}
          <button className="btn" onClick={() => ed.open('client', { id })}><Pencil />Edit</button>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <span style={{ minWidth: 220, flex: 1 }}><span className="small muted">{mLabel(ym, true)}: {dv.done} of {target} delivered</span><Track pct={dv.pct} tone="good" /></span>
          {caps.money && <><span><span className="small muted">Owes you</span><div className="bold num" style={owes ? { color: 'var(--bad)' } : undefined}>{inr(owes)}</div></span>
            <span><span className="small muted">Lifetime paid</span><div className="bold num">{inr(paid)}</div></span>
            <span><span className="small muted">Margin</span><div className="bold num">{paid ? Math.round(((paid - cost) / paid) * 100) + '%' : '—'}</div></span></>}
          {c.renewal_date && <span><span className="small muted">Renewal</span><div className="bold">{fdateY(c.renewal_date)}</div></span>}
        </div>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' && <div className="cols">
        <div className="card pad col">
          <h3>Details</h3>
          <div className="kv"><span>Legal name</span><span>{c.legal_name || '—'}</span><span>GSTIN</span><span>{c.gstin || '—'}</span><span>State</span><span>{c.state || '—'}</span><span>Industry</span><span>{c.industry || '—'}</span>
            <span>Started</span><span>{fdateY(c.start_date)}</span><span>Approval</span><span>{({ none: 'No approval', single: 'Client approves', double: 'Internal + client' } as any)[c.approval_mode]}</span><span>Address</span><span style={{ whiteSpace: 'pre-line' }}>{c.address || '—'}</span></div>
          <h3>Contacts</h3>
          {(c.contacts || []).length ? (c.contacts || []).map((p: any, i: number) => <div key={i} className="row"><b>{p.name}</b><span className="muted small">{[p.role, p.phone, p.email].filter(Boolean).join(' · ')}</span>{p.phone && <a className="btn sm grow" href={wa(p.phone, `Hi ${p.name || ''}, `)} target="_blank" rel="noopener"><MessageCircle /></a>}</div>) : <span className="muted small">No contacts yet.</span>}
          {c.notes && <><h3>Notes</h3><p style={{ whiteSpace: 'pre-line' }}>{c.notes}</p></>}
        </div>
        <div className="col">
          <div className="card pad col"><div className="row"><h3>Deliverables · {mLabel(ym, true)}</h3><span className="grow row"><button className="btn sm icon ghost" aria-label="Previous month" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft /></button><button className="btn sm icon ghost" aria-label="Next month" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight /></button></span></div>
            {dv.lines.length ? dv.lines.map((l) => (
              <div key={l.d.id} className="dlline">
                <span><b>{l.d.name}</b><div className="small muted">{l.d.qty} {FREQS.find((f) => f[0] === l.d.freq)?.[1]}{l.d.platform ? ' · ' + l.d.platform : ''}{l.contentBased ? ` · ${l.planned} planned` : ''}</div></span>
                <Track pct={l.target ? (l.done / l.target) * 100 : 0} tone={l.done >= l.target ? 'good' : 'warn'} />
                <span className="num small nowrap">{l.done}/{l.target}</span>
                <span className="row nw"><button className="btn sm icon" aria-label={'One less ' + l.d.name} disabled={!l.manual} onClick={() => tick(l.d.id, -1)}>−</button><button className="btn sm icon" aria-label={'Tick one ' + l.d.name} onClick={() => tick(l.d.id, 1)}><Check /></button></span>
              </div>)) : <span className="muted small">No deliverables yet. Add what you promised (Reels, shoot days, a landing page…) in Edit.</span>}
            <p className="tiny muted">Published content counts automatically. Use ✓ for anything delivered outside the app, like shoot days or reports.</p>
            <button className="btn sm" onClick={() => ed.open('content', { preset: { client_id: id } })}><Plus />Add content</button>
          </div>
          <div className="card pad col"><h3>Monthly report · {mLabel(ym, true)}</h3>
            <Form cols={1} fields={[{ k: 'numbers', l: 'Key numbers', t: 'textarea', rows: 2, ph: 'Reach 48,200 · Followers +612 · 23 DM enquiries' }, { k: 'highlights', l: 'Highlights', t: 'textarea', rows: 2 }, { k: 'next', l: 'Plan for next month', t: 'textarea', rows: 2 }]} value={rep || {}} onChange={setRep} />
            <div className="row"><button className="btn" onClick={async () => { await save({ report_notes: { ...(c.report_notes || {}), [ym]: rep } }); toast('Notes saved', false); }}>Save notes</button><button className="btn pri" onClick={reportPDF}><Download />Report PDF</button></div>
          </div>
        </div>
      </div>}

      {(tab === 'calendar' || tab === 'overview') && tab === 'calendar' && <div className="col">
        <div className="bar"><button className="btn icon" aria-label="Previous month" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft /></button><h2>{mLabel(ym, true)}</h2><button className="btn icon" aria-label="Next month" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight /></button>
          <Link className="btn grow" href="/calendar">Full calendar</Link><button className="btn pri" onClick={() => ed.open('content', { preset: { client_id: id } })}><Plus />Content</button></div>
        <div className="cal">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dh">{d}</div>)}
          {cells().map((d) => { const its = content.filter((x: any) => localDate(x.publish_at) === d); const evs = events.filter((e: any) => localDate(e.start_at) === d);
            return <div key={d} className={cx('d', !d.startsWith(ym) && 'x', d === today() && 'today')}><div className="n"><b>{pd(d)!.getDate()}</b></div>
              {evs.map((e: any) => <button key={e.id} className="ev" style={{ ['--c' as any]: 'var(--info)' }} onClick={() => ed.open('event', { id: e.id })}><span>{e.title}</span></button>)}
              {its.map((x: any) => <Link key={x.id} href={'/work/' + x.id} className={cx('ev', x.stage === 'published' && 'done')} style={{ ['--c' as any]: c.color, textDecoration: 'none' }}><FormatIcon f={x.format} /><span>{x.title}</span></Link>)}</div>; })}
        </div>
      </div>}

      {tab === 'grid' && (() => { const posts = content.filter((x: any) => x.publish_at && x.platform === 'instagram' && ['post', 'reel', 'carousel'].includes(x.format)).sort((a: any, b: any) => b.publish_at.localeCompare(a.publish_at));
        return <div className="card pad col"><span className="muted small">{c.ig_handle || 'Instagram'} · newest first. Solid = published, dashed = planned.</span>
          {posts.length ? <div className="ggrid">{posts.map((x: any) => <Link key={x.id} href={'/work/' + x.id} className="g" style={{ textDecoration: 'none', background: x.stage === 'published' ? c.color + '26' : undefined, outline: x.stage === 'published' ? 'none' : '1px dashed var(--border2)' }}><span>{x.title}</span><small>{fdate(localDate(x.publish_at))}</small></Link>)}</div> : <Empty title="No Instagram posts yet" />}</div>; })()}

      {tab === 'work' && <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Content</th><th>Stage</th><th>Assigned</th><th>Due</th><th>Publish</th></tr></thead><tbody>
        {content.sort((a: any, b: any) => (b.publish_at || '').localeCompare(a.publish_at || '')).map((x: any) => <tr key={x.id} className="link" onClick={() => r.push('/work/' + x.id)}><td data-l="Content"><span className="row nw"><FormatIcon f={x.format} /><b>{x.title}</b></span></td><td data-l="Stage"><StageChip s={x.stage} /></td><td data-l="Assigned">{mm[x.assignee_id]?.name || '—'}</td><td data-l="Due"><DueChip c={x} /></td><td data-l="Publish">{fdate(localDate(x.publish_at))}</td></tr>)}
        {!content.length && <tr><td colSpan={5} className="muted">No content yet.</td></tr>}</tbody></table></div></div>}

      {tab === 'projects' && <div className="col">
        <div className="bar"><button className="btn pri grow" onClick={() => setProj({ client_id: id, status: 'active', type: 'Monthly retainer', start_date: today() })}><Plus />Project</button></div>
        {projects.length ? <div className="card"><div className="bd"><div className="list">{projects.map((p: any) => { const items = content.filter((x: any) => x.project_id === p.id); const done = items.filter((x: any) => x.stage === 'published').length;
          return <button key={p.id} className="li" onClick={() => setProj(p)}><span className="ib"><FolderOpen /></span><span style={{ flex: 1 }}><div className="t">{p.name}</div><div className="m">{p.type} · {(p.deliverables || '').split('\n')[0]}</div></span><span className="e"><Chip tone={p.status === 'active' ? 'good' : 'mute'}>{p.status}</Chip><span className="small muted">{done}/{items.length} delivered{caps.money && p.value ? ' · ' + inr(p.value) : ''}</span></span></button>; })}</div></div></div>
          : <div className="card"><Empty title="No projects" text="Use projects for one-off work like a launch video or website, alongside the retainer." /></div>}
      </div>}

      {tab === 'money' && caps.money && <div className="col">
        <div className="bar"><span className="muted small">{inr(paid)} paid lifetime · {inr(owes)} outstanding</span>
          <div className="row grow">{owes > 0 && <button className="btn" onClick={statement}><Download />Statement PDF</button>}<Link className="btn pri" href={`/money/invoice/new?client=${id}`}><Receipt />New invoice</Link></div></div>
        <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Invoice</th><th>Date</th><th>Due</th><th className="r">Total</th><th className="r">Balance</th><th>Status</th></tr></thead><tbody>
          {invs.map((i: any) => <tr key={i.id} className="link" onClick={() => r.push('/money/invoice/' + i.id)}><td data-l="Invoice"><b className="num">{i.number}</b><div className="small muted">{i.type}</div></td><td data-l="Date">{fdate(i.issue_date)}</td><td data-l="Due">{fdate(i.due_date)}</td><td className="r" data-l="Total">{inr(i.total)}</td><td className="r" data-l="Balance">{i.balance ? inr(i.balance) : '—'}</td><td data-l="Status"><Chip tone={i.state === 'Paid' ? 'good' : i.state === 'Overdue' ? 'bad' : i.state === 'Part paid' ? 'warn' : 'mute'}>{i.state}</Chip></td></tr>)}
          {!invs.length && <tr><td colSpan={6} className="muted">No invoices yet.</td></tr>}</tbody></table></div></div>
      </div>}

      {tab === 'mood' && <MoodBoard clientId={id} />}
      {tab === 'docs' && <div className="col">
        <div className="bar"><span className="muted small">Brand guides, tone, logins and meeting notes. Editors see team docs next to their brief.</span><div className="row grow"><button className="btn" onClick={newBrandGuide}><FilePlus2 />Brand guide</button>
          <button className="btn pri" onClick={async () => { const d = await db.insert('docs', { title: `${c.name} · Notes`, client_id: id, visibility: 'team' }, true); if (d) r.push('/docs/' + d.id); }}><Plus />Doc</button></div></div>
        {docs.length ? <div className="card"><div className="bd"><div className="list">{docs.map((d: any) => <Link key={d.id} href={'/docs/' + d.id} className="li" style={{ textDecoration: 'none' }}><span className="ib"><FileText /></span><span style={{ flex: 1 }}><div className="t">{d.title}</div><div className="m">Edited {ago(d.updated_at)} · {d.visibility === 'team' ? 'Whole team' : d.visibility === 'staff' ? 'Managers only' : 'Private'}</div></span></Link>)}</div></div></div>
          : <div className="card"><Empty title="No docs for this client" text="Start with a brand guide: colours, tone, do's and don'ts, logins." /></div>}
      </div>}

      {tab === 'files' && <div className="col">
        <div className="bar">{c.drive_url && <a className="btn" href={c.drive_url} target="_blank" rel="noopener"><FolderOpen />Drive folder</a>}<button className="btn pri grow" onClick={() => setFile({ id: uid(), name: '', url: '', kind: 'Brand asset' })}><Plus />Add file link</button></div>
        <div className="card"><div className="bd"><div className="list">{(c.files || []).map((x: any) => <div key={x.id} className="li" style={{ cursor: 'default' }}><span className="ib"><FileText /></span><span style={{ flex: 1 }}><a className="t" href={x.url} target="_blank" rel="noopener">{x.name}</a><div className="m">{x.kind}</div></span>
          <button className="btn sm icon ghost" aria-label="Remove" onClick={async () => { if (await confirmBox('Remove this file link?', 'Remove')) save({ files: (c.files || []).filter((f: any) => f.id !== x.id) }); }}><Trash2 /></button></div>)}
          {!(c.files || []).length && <span className="muted small">Logos, brand kits, fonts, contracts: add links so the team finds them in one place.</span>}</div></div></div>
      </div>}

      {tab === 'log' && caps.admin && <div className="card"><div className="bd"><div className="list">{log.filter((l: any) => l.entity_id === id || content.some((x: any) => x.id === l.entity_id)).slice(0, 60).map((l: any) => <div key={l.id} className="li" style={{ cursor: 'default' }}><span className="ib"><Check /></span><span><div className="t">{l.actor_name} {l.action} {l.summary}</div><div className="m">{ago(l.created_at)}</div></span></div>)}
        <span className="muted small">Everything that happens on this client's work, newest first.</span></div></div></div>}

      <Modal open={!!proj} onClose={() => setProj(null)}>
        <h2>{proj?.id ? 'Project' : 'New project'}</h2>
        {proj && <Form value={proj} onChange={setProj} fields={[{ k: 'name', l: 'Name', req: true, w: 'full' }, { k: 'type', l: 'Type', t: 'select', o: ['Monthly retainer', 'One-off project', 'Event coverage', 'Campaign', 'Website'] }, { k: 'status', l: 'Status', t: 'select', o: [['planning', 'Planning'], ['active', 'Active'], ['on_hold', 'On hold'], ['completed', 'Completed'], ['cancelled', 'Cancelled']] },
          ...(caps.money ? [{ k: 'value', l: 'Value (₹)', t: 'number' } as any] : []), { k: 'start_date', l: 'Start', t: 'date' }, { k: 'end_date', l: 'End', t: 'date' }, { k: 'deliverables', l: 'Deliverables promised', t: 'textarea', w: 'full' }]} />}
        <div className="acts">{proj?.id && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete project?')) { await db.remove('projects', proj.id); setProj(null); } }}><Trash2 /></button>}
          <button className="btn" onClick={() => setProj(null)}>Cancel</button><button className="btn pri" onClick={async () => { if (!proj.name) return toast('Name the project', true); const row = { ...proj }; delete row.id; delete row.created_at; delete row.updated_at; const s = proj.id ? await db.update('projects', proj.id, row) : await db.insert('projects', row); if (s) setProj(null); }}>Save</button></div>
      </Modal>
      <Modal open={!!file} onClose={() => setFile(null)}>
        <h2>Add file link</h2>
        {file && <Form cols={1} value={file} onChange={setFile} fields={[{ k: 'name', l: 'Name', req: true, ph: 'Logo pack' }, { k: 'url', l: 'Link', req: true, ph: 'https://drive.google.com/…' }, { k: 'kind', l: 'Type', t: 'select', o: ['Brand asset', 'Logo', 'Font', 'Contract', 'Report', 'Other'] }]} />}
        <div className="acts"><button className="btn" onClick={() => setFile(null)}>Cancel</button><button className="btn pri" onClick={async () => { if (!file.name || !file.url) return toast('Add a name and link', true); await save({ files: [...(c.files || []), file] }); setFile(null); }}>Add</button></div>
      </Modal>
    </>
  );
}
