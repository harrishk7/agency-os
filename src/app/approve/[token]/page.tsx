'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, MessageSquare, ExternalLink } from 'lucide-react';
import { embedOf } from '@/lib/embed';
import { fmtLabel, platLabel, stageLabel } from '@/lib/utils';

export default function Approve() {
  const { token } = useParams<{ token: string }>();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>('');
  const load = () => fetch('/api/approve?token=' + token).then(async (r) => { const j = await r.json(); if (!r.ok) setErr(j.error); else setD(j); });
  useEffect(() => { load(); try { setName(localStorage.getItem('aos-client-name') || ''); } catch {} /* eslint-disable-next-line */ }, [token]);
  const act = async (id: string, action: string) => {
    if (action === 'changes' && !notes[id]?.trim()) { alertBox(id); return; }
    setBusy(id + action);
    try { localStorage.setItem('aos-client-name', name); } catch {}
    const r = await fetch('/api/approve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, content_id: id, action, name, comment: notes[id] }) });
    const j = await r.json(); setBusy('');
    if (!r.ok) setErr(j.error); else { setNotes({ ...notes, [id]: '' }); load(); }
  };
  const alertBox = (id: string) => document.getElementById('note-' + id)?.focus();
  if (err) return <div className="pub"><div className="card pad col"><h1>Review link</h1><div className="note bad">{err}</div></div></div>;
  if (!d) return <div className="loading">Loading…</div>;
  const pending = d.items.filter((x: any) => !['approved', 'published'].includes(x.stage)).length;
  const changing = d.items.filter((x: any) => x.stage === 'revisions').length;
  const waiting = pending - changing;
  return (
    <div className="pub">
      <div className="row"><div className="brand" style={{ padding: 0 }}><div className="mk">{d.logo ? <img src={d.logo} alt="" /> : d.agency[0]}</div><div><b style={{ color: 'var(--ink)' }}>{d.agency}</b><small style={{ color: 'var(--muted)' }}>Content review</small></div></div></div>
      <div><h1>{d.client?.name}: {d.items.length} item{d.items.length === 1 ? '' : 's'} to review</h1><p className="muted" style={{ marginTop: 4 }}>{!pending ? 'Everything here is approved. Thank you!' : [waiting ? `${waiting} waiting for your approval. Approve, or tell us what to change.` : '', changing ? `${changing} being changed after your feedback.` : ''].filter(Boolean).join(' ')}</p></div>
      <div className="fld" style={{ maxWidth: 320 }}><label htmlFor="nm">Your name</label><input id="nm" value={name} onChange={(e) => setName(e.target.value)} placeholder="So the team knows who approved" /></div>
      {d.items.map((x: any) => { const v = (x.versions || [])[x.versions?.length - 1]; const e = embedOf(v?.url); const done = ['approved', 'published'].includes(x.stage);
        return <div key={x.id} className="card pad col">
          <div className="row"><div style={{ marginRight: 'auto' }}><h2>{x.title}</h2><p className="small muted">{fmtLabel(x.format)} · {platLabel(x.platform)}{x.publish_at ? ' · goes live ' + new Date(x.publish_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</p></div>
            <span className={'chip ' + (done ? 'good' : x.stage === 'revisions' ? 'bad' : 'warn')}>{done ? 'Approved' : x.stage === 'revisions' ? 'Changes requested' : stageLabel(x.stage)}</span></div>
          {e ? (e.kind === 'frame' ? <div className="player"><iframe src={e.src} allowFullScreen title={x.title} /></div> : e.kind === 'video' ? <div className="player"><video src={e.src} controls /></div> : e.kind === 'image' ? <div className="player"><img src={e.src} alt={x.title} /></div> : <a className="btn" href={e.src} target="_blank" rel="noopener"><ExternalLink />Open the file</a>) : <div className="note">The preview isn't uploaded yet.</div>}
          {x.caption && <div><div className="lbl">Caption</div><p style={{ whiteSpace: 'pre-line' }}>{x.caption}</p></div>}
          {d.comments.filter((c: any) => c.entity_id === x.id).slice(-4).map((c: any, i: number) => <div key={i} className="small"><b>{c.author_name}</b>: {c.body}</div>)}
          {!done && <>
            <div className="fld"><label htmlFor={'note-' + x.id}>Changes or comments</label><textarea id={'note-' + x.id} rows={2} placeholder="e.g. Use the new logo at the end, swap the music" value={notes[x.id] || ''} onChange={(ev) => setNotes({ ...notes, [x.id]: ev.target.value })} /></div>
            <div className="row"><button className="btn pri" disabled={!!busy} onClick={() => act(x.id, 'approve')}><Check />Approve</button><button className="btn" disabled={!!busy} onClick={() => act(x.id, 'changes')}><MessageSquare />Ask for changes</button></div>
          </>}
        </div>; })}
      <p className="small muted">Shared by {d.agency} with Agency OS.</p>
    </div>
  );
}
