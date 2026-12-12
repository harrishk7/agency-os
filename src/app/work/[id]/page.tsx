'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, Check, MessageCircle, AlarmClock, Send, BadgeCheck, Undo2, Pencil, Upload, ExternalLink, Columns2, Lock, Unlock, Share2, Rocket, Copy,
} from 'lucide-react';
import { MoodBoard } from '@/components/moodboard';
import { Shell } from '@/components/shell';
import { Modal, Chip, Empty, Avatar } from '@/components/ui';
import { useEditors, useClientList } from '@/components/editors';
import { useMemberMap, StageChip } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { sb, onChanged } from '@/lib/supabase';
import { attachMoneyOne } from '@/lib/moneyfields';
import { fdateY, fmtLabel, platLabel, ago, wa, inr, cx } from '@/lib/utils';
import { embedOf } from '@/lib/embed';

export default function Review() { return <Shell title="Review"><Page /></Shell>; }

const tc = (s?: number | null) => (s == null ? '' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const parseTc = (v: string) => { if (!v.trim()) return null; const p = v.split(':').map(Number); return p.length === 2 ? p[0] * 60 + p[1] : +p[0] || null; };

function Player({ url, onTime, vref }: { url?: string; onTime?: (t: number) => void; vref?: any }) {
  const e = embedOf(url);
  if (!e) return <div className="player"><span>No version uploaded yet</span></div>;
  if (e.kind === 'frame') return <div className="player"><iframe src={e.src} allow="autoplay; fullscreen" allowFullScreen title="Preview" /></div>;
  if (e.kind === 'video') return <div className="player"><video ref={vref} src={e.src} controls onTimeUpdate={(ev) => onTime?.((ev.target as HTMLVideoElement).currentTime)} /></div>;
  if (e.kind === 'image') return <div className="player"><img src={e.src} alt="Design preview" /></div>;
  return <div className="player" style={{ alignContent: 'center', gap: 10, textAlign: 'center' }}><span>This link can't be previewed here.</span><a className="btn" href={e.src} target="_blank" rel="noopener"><ExternalLink />Open in a new tab</a></div>;
}

function Page() {
  const { id } = useParams<{ id: string }>();
  const r = useRouter();
  const { caps, profile, settings, agency, toast, members } = useApp();
  const db = useDb();
  const ed = useEditors();
  const mm = useMemberMap();
  const clients = useClientList();
  const [c, setC] = useState<any>(null);
  const [missing, setMissing] = useState(false);
  const { rows: comments, reload: reloadComments } = useRows('comments', { filter: (q) => q.eq('entity', 'content').eq('entity_id', id), order: 'created_at', asc: true, deps: [id] });
  const { rows: history } = useRows('activity', { filter: (q) => q.eq('entity_id', id), enabled: caps.admin, deps: [id] });
  const [ver, setVer] = useState<number | null>(null);
  const [cmp, setCmp] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const vref = useRef<HTMLVideoElement>(null);
  const [text, setText] = useState('');
  const [tcode, setTcode] = useState('');
  const [addV, setAddV] = useState(false);
  const [nv, setNv] = useState({ url: '', note: '' });
  const [share, setShare] = useState('');
  const [showRes, setShowRes] = useState(false);

  const load = async () => { const { data: d0 } = await sb().from('content').select('*').eq('id', id).single(); const data = await attachMoneyOne('content', d0); if (!data) setMissing(true); else { setC(data); setVer((v) => v ?? (data.versions?.length ? data.versions.length : null)); } };
  useEffect(() => {
    load();
    const ch = sb().channel('content-' + id).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'content', filter: `id=eq.${id}` }, (p: any) => setC(p.new)).subscribe();
    const off = onChanged((t) => { if (t === 'content' || t === '*') load(); });
    return () => { sb().removeChannel(ch); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const client = useMemo(() => clients.find((x: any) => x.id === c?.client_id), [clients, c]);
  if (missing) return <Empty title="Not found" text="This item was deleted or isn't assigned to you."><Link className="btn" href="/work">Back to Work</Link></Empty>;
  if (!c) return <div className="loading">Loading…</div>;

  const versions = c.versions || [];
  const cur = versions[(ver || versions.length) - 1];
  const assignee = mm[c.assignee_id];
  const isMine = c.assignee_id === profile?.id;
  const limit = settings.rev_limit || 3;
  const watchers = [c.assignee_id, c.reviewer_id, c.created_by];

  const patch = async (p: any, msg?: string) => { const s = await db.update('content', c.id, p, true); if (s) { setC(s); if (msg) toast(msg, false); } return s; };
  const addVersion = async () => {
    if (!nv.url.trim()) return toast('Paste the link to this version', true);
    const v = { n: versions.length + 1, url: nv.url.trim(), note: nv.note, by: profile?.full_name, at: new Date().toISOString() };
    const p: any = { versions: [...versions, v] };
    if (isMine && ['editing', 'revisions', 'idea', 'script', 'shoot'].includes(c.stage)) p.stage = 'review';
    const s = await patch(p, `Version ${v.n} added`);
    if (s) { setVer(v.n); setAddV(false); setNv({ url: '', note: '' }); await db.notify([c.reviewer_id, c.created_by, c.assignee_id], { type: 'review', title: `v${v.n} ready: ${c.title}`, body: v.note || `Uploaded by ${profile?.full_name}`, link: '/work/' + c.id }); db.log('version', 'content', c.id, `v${v.n} of ${c.title}`); }
  };
  const comment = async () => {
    if (!text.trim()) return;
    const timecode = tcode ? parseTc(tcode) : (embedOf(cur?.url)?.kind === 'video' ? Math.floor(now) : null);
    const mentions = members.filter((m) => text.toLowerCase().includes('@' + m.name.split(' ')[0].toLowerCase())).map((m) => m.user_id);
    const { error } = await sb().from('comments').insert({ agency_id: agency.id, entity: 'content', entity_id: c.id, body: text.trim(), timecode, version: ver || versions.length || null, mentions, author_id: profile?.id, author_name: profile?.full_name });
    if (error) return toast(error.message, true);
    await db.notify([...watchers, ...mentions], { type: mentions.length ? 'mention' : 'comment', title: `${profile?.full_name} on ${c.title}`, body: (timecode != null ? `[${tc(timecode)}] ` : '') + text.trim(), link: '/work/' + c.id });
    setText(''); setTcode(''); reloadComments();
  };
  const resolve = async (cm: any) => { await sb().from('comments').update({ resolved: !cm.resolved }).eq('id', cm.id); reloadComments(); };
  const seek = (s?: number | null) => { if (s != null && vref.current) { vref.current.currentTime = s; vref.current.play(); } };

  const ready = async () => { const s = await patch({ stage: 'review' }, 'Sent for review'); if (s) await db.notify([c.reviewer_id, c.created_by], { type: 'review', title: `Ready for review: ${c.title}`, link: '/work/' + c.id }); };
  const changes = async () => {
    const n = (c.revisions || 0) + 1;
    const s = await patch({ stage: 'revisions', revisions: n }, `Changes requested · round ${n}`);
    if (s) await db.notify([c.assignee_id], { type: 'changes', title: `Changes requested: ${c.title}`, body: `Round ${n} of ${limit}. See the comments.`, link: '/work/' + c.id });
  };
  const approveInternal = async () => {
    const mode = client?.approval_mode || 'single';
    if (mode === 'none') return approveFinal();
    const s = await patch({ stage: 'client_review' }, 'Approved internally, waiting for client');
    if (s && settings.automations.client_review_notify) toast('Send the client a review link with Share', false);
  };
  const approveFinal = async () => {
    const s = await patch({ stage: 'approved', approved_at: new Date().toISOString(), locked: true, done_at: c.done_at || new Date().toISOString() }, 'Approved and locked');
    if (s && settings.automations.approved_notify) await db.notify([c.assignee_id], { type: 'approved', title: `Approved: ${c.title} ✅`, link: '/work/' + c.id });
    db.log('approved', 'content', c.id, c.title);
  };
  const publish = async () => { await patch({ stage: 'published', done_at: c.done_at || new Date().toISOString() }, 'Marked published'); };
  const makeShare = async () => {
    const tok = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await sb().from('approval_links').insert({ agency_id: agency.id, token: tok, client_id: c.client_id, content_ids: [c.id] });
    if (error) return toast(error.message, true);
    setShare(`${location.origin}/approve/${tok}`);
  };
  const shown = comments.filter((x: any) => showRes || !x.resolved);
  const open = comments.filter((x: any) => !x.resolved).length;
  const markers = comments.filter((x: any) => x.timecode != null && (x.version || versions.length) === (ver || versions.length));
  const dur = vref.current?.duration || Math.max(60, ...markers.map((m: any) => +m.timecode + 5));

  return (
    <>
      <div className="row">
        <button className="btn ghost" onClick={() => r.back()}><ArrowLeft />Back</button>
        <div style={{ marginRight: 'auto' }}><h1 style={{ fontSize: 20 }}>{c.title}</h1><p className="muted small"><span className="dot" style={{ background: client?.color }} /> {client?.name} · {fmtLabel(c.format)} · {platLabel(c.platform)}</p></div>
        <StageChip s={c.stage} />{c.locked && <Chip tone="good"><Lock style={{ width: 12, height: 12 }} />Locked</Chip>}
        {(caps.staff || isMine) && <button className="btn" onClick={() => ed.open('content', { id: c.id })}><Pencil />Edit</button>}
      </div>
      <div className="review">
        <div className="col">
          <div className="row">
            <div className="seg" role="group" aria-label="Version">{versions.map((v: any) => <button key={v.n} className={(ver || versions.length) === v.n ? 'on' : ''} onClick={() => setVer(v.n)}>v{v.n}</button>)}{!versions.length && <button className="on">No versions</button>}</div>
            {versions.length > 1 && <button className={cx('btn sm', cmp && 'dark')} onClick={() => setCmp(cmp ? null : Math.max(1, (ver || versions.length) - 1))}><Columns2 />{cmp ? 'Close compare' : 'Compare'}</button>}
            {(isMine || caps.staff) && !c.locked && <button className="btn sm pri grow" onClick={() => setAddV(true)}><Upload />Add version</button>}
          </div>
          {cmp ? (
            <div className="grid2">
              <div className="col"><select value={cmp} onChange={(e) => setCmp(+e.target.value)} aria-label="Compare with">{versions.map((v: any) => <option key={v.n} value={v.n}>v{v.n}</option>)}</select><Player url={versions[cmp - 1]?.url} /></div>
              <div className="col"><div className="lbl" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>v{ver || versions.length} (current)</div><Player url={cur?.url} /></div>
            </div>
          ) : <Player url={cur?.url} vref={vref} onTime={setNow} />}
          {cur && <p className="small muted">v{cur.n} by {cur.by} · {ago(cur.at)}{cur.note ? ` · “${cur.note}”` : ''} · <a href={cur.url} target="_blank" rel="noopener">Open original</a></p>}
          {markers.length > 0 && <div className="timeline" aria-label="Comments on the timeline">{markers.map((m: any, i: number) => <button key={m.id} className={cx('mk', m.resolved && 'res')} style={{ left: `${Math.min(98, (m.timecode / dur) * 100)}%` }} title={`${tc(m.timecode)} ${m.body}`} onClick={() => seek(m.timecode)}>{i + 1}</button>)}</div>}

          {c.client_id && <details className="card pad"><summary className="bold" style={{ cursor: 'pointer' }}>References & mood board</summary><div style={{ marginTop: 12 }}><MoodBoard clientId={c.client_id} contentId={c.id} compact /></div></details>}
          <div className="card"><div className="hd"><h2>Comments <span className="muted small">{open} open</span></h2><label className="chk small" style={{ minHeight: 0 }}><input type="checkbox" checked={showRes} onChange={(e) => setShowRes(e.target.checked)} />Show resolved</label></div>
            <div className="bd">
              {shown.map((cm: any) => (
                <div key={cm.id} className={cx('cmt', cm.resolved && 'resolved')}>
                  <Avatar name={cm.author_name} />
                  <div><div className="w"><b style={{ color: 'var(--ink)' }}>{cm.author_name}</b>{cm.timecode != null && <button className="tc" onClick={() => seek(cm.timecode)}>{tc(cm.timecode)}</button>}{cm.version && <span>v{cm.version}</span>}<span>{ago(cm.created_at)}</span>
                    <button className="btn sm ghost grow" onClick={() => resolve(cm)}>{cm.resolved ? <><Undo2 />Reopen</> : <><Check />Resolve</>}</button></div>
                    <div style={{ whiteSpace: 'pre-line' }}>{cm.body}</div></div>
                </div>))}
              {!shown.length && <p className="muted small" style={{ padding: '6px 0 10px' }}>No comments yet. Pause the video and comment, or type a time like 0:14.</p>}
              <div className="row nw" style={{ marginTop: 8, alignItems: 'flex-end' }}>
                <div className="fld" style={{ width: 86 }}><label htmlFor="tcx">Time</label><input id="tcx" placeholder={embedOf(cur?.url)?.kind === 'video' ? tc(now) : '0:14'} value={tcode} onChange={(e) => setTcode(e.target.value)} /></div>
                <div className="fld" style={{ flex: 1 }}><label htmlFor="cmx">Comment</label><textarea id="cmx" rows={2} placeholder="Swap the stock shot at the start. Use @name to tag someone." value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) comment(); }} /></div>
                <button className="btn pri" onClick={comment}><Send />Post</button>
              </div>
            </div>
          </div>
        </div>

        <aside className="side">
          <div className="card pad col">
            {caps.staff ? (
              <div className="col" style={{ gap: 8 }}>
                {['review', 'editing', 'revisions', 'idea', 'script', 'shoot'].includes(c.stage) && <button className="btn pri full" onClick={approveInternal}><BadgeCheck />{(client?.approval_mode || 'single') === 'none' ? 'Approve' : 'Approve → client review'}</button>}
                {c.stage === 'client_review' && <button className="btn pri full" onClick={approveFinal}><BadgeCheck />Client approved</button>}
                {!['approved', 'published'].includes(c.stage) && <button className="btn full" onClick={changes}><Undo2 />Request changes</button>}
                {c.stage === 'approved' && <button className="btn pri full" onClick={publish}><Rocket />Mark published</button>}
                {['client_review', 'review'].includes(c.stage) && <button className="btn full" onClick={makeShare}><Share2 />Client review link</button>}
                {c.locked && <button className="btn ghost full" onClick={() => patch({ locked: false }, 'Unlocked')}><Unlock />Unlock</button>}
              </div>
            ) : isMine ? (
              <div className="col" style={{ gap: 8 }}>
                {['editing', 'revisions', 'idea', 'script', 'shoot'].includes(c.stage) && <button className="btn pri full" onClick={ready}><Send />Ready for review</button>}
                {['review', 'client_review'].includes(c.stage) && <div className="note">Waiting for review. You'll be notified about feedback.</div>}
                {['approved', 'published'].includes(c.stage) && <div className="note good"><BadgeCheck />Approved. Nice work.</div>}
              </div>
            ) : null}
            <div className="kv">
              <span>Stage</span><span><StageChip s={c.stage} /></span>
              <span>Assigned to</span><span>{assignee?.name || 'Unassigned'}</span>
              <span>Reviewer</span><span>{mm[c.reviewer_id]?.name || '—'}</span>
              <span>Soft deadline</span><span>{fdateY(c.soft_date)}</span>
              <span>Hard deadline</span><span>{fdateY(c.hard_date)}</span>
              <span>Publish</span><span>{c.publish_at ? new Date(c.publish_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
              <span>Revisions</span><span><Chip tone={c.revisions >= limit ? 'bad' : 'mute'}>{c.revisions || 0} of {limit}</Chip></span>
              {caps.money && <><span>Fee</span><span>{c.fee ? inr(c.fee) : '—'}{c.fee_paid ? ' · paid' : ''}</span></>}
            </div>
            {c.revisions >= limit && caps.staff && <div className="note warn">Revision limit reached. Consider an extra-revision charge on the next invoice.</div>}
            {caps.staff && assignee && <div className="row">
              <button className="btn sm" onClick={() => ed.open('reminder', { preset: { target_id: c.assignee_id, text: `${c.title}: please send the next version`, link: '/work/' + c.id } })}><AlarmClock />Remind</button>
              {assignee.profile?.phone && <a className="btn sm" target="_blank" rel="noopener" href={wa(assignee.profile.phone, `Hi ${assignee.name.split(' ')[0]}, quick nudge on "${c.title}" for ${client?.name}${c.hard_date ? ` (due ${fdateY(c.hard_date)})` : ''}: ${location.origin}/work/${c.id}`)}><MessageCircle />WhatsApp</a>}
            </div>}
          </div>
          <div className="card pad col"><h3>Brief</h3><p style={{ whiteSpace: 'pre-line' }} className={c.brief ? '' : 'muted small'}>{c.brief || 'No brief yet.'}</p>
            {c.caption && <><h3>Caption</h3><p style={{ whiteSpace: 'pre-line' }}>{c.caption}</p></>}
            <h3>Links</h3>
            <div className="col" style={{ gap: 6 }}>{[['ref', 'Reference'], ['raw', 'Raw footage'], ['assets', 'Assets'], ['live', 'Published post']].map(([k, l]) => c.links?.[k] ? <a key={k} className="btn sm" style={{ justifyContent: 'flex-start' }} href={c.links[k]} target="_blank" rel="noopener"><ExternalLink />{l}</a> : null)}
              {!Object.values(c.links || {}).some(Boolean) && <span className="muted small">No links added.</span>}
              {client && caps.staff && <Link className="btn sm ghost" style={{ justifyContent: 'flex-start' }} href={'/clients/' + client.id + '?tab=docs'}>Brand guide & docs</Link>}
              {!caps.staff && <Link className="btn sm ghost" style={{ justifyContent: 'flex-start' }} href="/docs">Brand guides in Docs</Link>}
            </div>
          </div>
          {caps.admin && history.length > 0 && <div className="card pad col"><h3>History</h3>{history.slice(0, 8).map((h: any) => <div key={h.id} className="small"><b>{h.actor_name}</b> {h.action} <span className="muted">· {ago(h.created_at)}</span></div>)}</div>}
        </aside>
      </div>

      <Modal open={addV} onClose={() => setAddV(false)}>
        <h2>Add version {versions.length + 1}</h2>
        <div className="fld"><label htmlFor="vu">Link to the file *</label><input id="vu" placeholder="Google Drive, Frame.io, YouTube (unlisted) or a direct .mp4/.png link" value={nv.url} onChange={(e) => setNv({ ...nv, url: e.target.value })} /><small>For Drive, set sharing to “Anyone with the link can view” so it previews here.</small></div>
        <div className="fld"><label htmlFor="vn">What changed</label><textarea id="vn" rows={2} value={nv.note} onChange={(e) => setNv({ ...nv, note: e.target.value })} /></div>
        <div className="acts"><button className="btn" onClick={() => setAddV(false)}>Cancel</button><button className="btn pri" onClick={addVersion}><Upload />Add and send for review</button></div>
      </Modal>
      <Modal open={!!share} onClose={() => setShare('')}>
        <h2>Client review link</h2>
        <p className="muted">The client opens it without logging in and approves or asks for changes. Their feedback lands in your inbox.</p>
        <input readOnly value={share} onFocus={(e) => e.target.select()} />
        <div className="acts">
          <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(share); toast('Copied', false); } catch {} }}><Copy />Copy</button>
          {client && <a className="btn pri" target="_blank" rel="noopener" href={wa((client as any).contacts?.[0]?.phone, `Hi! "${c.title}" is ready for your review: ${share}`)}><MessageCircle />WhatsApp client</a>}
        </div>
      </Modal>
    </>
  );
}
