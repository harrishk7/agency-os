'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft, ChevronRight, Plus, Clapperboard, MapPin, Clock, Phone, Rocket, PartyPopper, Receipt, Repeat, Flag, Share2, Printer, Copy, Sparkles,
} from 'lucide-react';
import { Shell } from '@/components/shell';
import { Seg, Modal, Empty, Chip } from '@/components/ui';
import { useEditors, useClientList } from '@/components/editors';
import { useMemberMap, StageChip, FormatIcon } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { useMoney } from '@/lib/money';
import { sb } from '@/lib/supabase';
import {
  thisMonth, shiftMonth, mLabel, iso, pd, today, addDays, specialDays, localDate, ftime, fdate, fdateY, STAGES, PLATFORMS, platLabel, fmtLabel, stageLabel, cx, inr, daysBetween,
} from '@/lib/utils';

export default function CalendarPage() { return <Shell title="Content calendar"><Cal /></Shell>; }

type Item = { key: string; date: string; kind: string; label: string; icon: any; color?: string; cls?: string; time?: string; go?: () => void; drag?: string; sort: number; fmt?: string };
const LAYERS: [string, string][] = [['posts', 'Posts'], ['shoots', 'Shoots'], ['deadlines', 'Editor deadlines'], ['meetings', 'Meetings'], ['events', 'Events & campaigns'], ['festivals', 'Festivals'], ['invoices', 'Invoices due'], ['renewals', 'Renewals']];
const STAGE_COLOR: Record<string, string> = { idea: '#A59E93', script: '#A59E93', shoot: '#43668F', editing: '#43668F', review: '#B7862C', client_review: '#B7862C', revisions: '#B0413A', approved: '#3E7A57', published: '#3E7A57' };
const PLAT_COLOR: Record<string, string> = { instagram: '#C8561F', youtube: '#B0413A', linkedin: '#43668F', facebook: '#4C6A92', x: '#2A2826', website: '#3E7A57', other: '#7A746B' };
const hashColor = (s: string) => ['#C8561F', '#3E6B58', '#4C6A92', '#8A5A9E', '#B7862C', '#2F7C83', '#A8473D'][[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % 7];

function Cal() {
  const { caps, settings, agency, toast } = useApp();
  const r = useRouter();
  const ed = useEditors();
  const db = useDb();
  const mm = useMemberMap();
  const clients = useClientList();
  const cmap = useMemo(() => Object.fromEntries(clients.map((c: any) => [c.id, c])), [clients]);
  const { rows: content } = useRows('content');
  const { rows: events } = useRows('events', { order: 'start_at', asc: true });
  const money = useMoney();
  const { rows: fullClients } = useRows('clients', { enabled: caps.clients });

  const [ym, setYm] = useState(thisMonth());
  const [weekStart, setWeekStart] = useState(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); });
  const [view, setView] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 760 ? 'week' : 'month'));
  const [showF, setShowF] = useState(() => !(typeof window !== 'undefined' && window.innerWidth < 760));
  const [f, setF] = useState({ client: '', platform: '', stage: '', editor: '' });
  const [colorBy, setColorBy] = useState('client');
  const [layers, setLayers] = useState<Record<string, boolean>>({ posts: true, shoots: true, deadlines: true, meetings: true, events: true, festivals: true, invoices: false, renewals: false });
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [dayMenu, setDayMenu] = useState<string | null>(null);
  const [share, setShare] = useState<string | null>(null);
  const [gridClient, setGridClient] = useState('');

  const passes = (c: any) => (!f.client || c.client_id === f.client) && (!f.platform || c.platform === f.platform) && (!f.stage || c.stage === f.stage) && (!f.editor || c.assignee_id === f.editor);
  const colorOf = (c: any) => colorBy === 'status' ? STAGE_COLOR[c.stage] : colorBy === 'platform' ? PLAT_COLOR[c.platform] : colorBy === 'editor' ? hashColor(c.assignee_id || 'x') : (cmap[c.client_id]?.color || '#A59E93');

  const items = useMemo(() => {
    const out: Item[] = [];
    const t = today();
    content.filter(passes).forEach((c: any) => {
      const done = c.stage === 'published';
      if (layers.posts && c.publish_at) {
        const d = localDate(c.publish_at)!;
        const late = d < t && !done;
        out.push({ key: 'p' + c.id, date: d, kind: 'post', label: c.title, icon: FormatIcon, color: colorOf(c), cls: cx(done && 'done', late && 'late'), time: ftime(c.publish_at), go: () => r.push('/work/' + c.id), drag: caps.staff ? c.id : undefined, sort: 1, fmt: c.format });
      }
      if (layers.deadlines && !done && !['approved'].includes(c.stage)) {
        if (c.soft_date) out.push({ key: 's' + c.id, date: c.soft_date, kind: 'deadline', label: 'Soft: ' + c.title, icon: Clock, color: '#B7862C', cls: 'dl', go: () => r.push('/work/' + c.id), sort: 3 });
        if (c.hard_date) out.push({ key: 'h' + c.id, date: c.hard_date, kind: 'deadline', label: 'Hard: ' + c.title + (c.assignee_id ? ' · ' + (mm[c.assignee_id]?.name?.split(' ')[0] || '') : ''), icon: Clock, color: '#B0413A', cls: 'dl', go: () => r.push('/work/' + c.id), sort: 3 });
      }
    });
    events.filter((e: any) => !f.client || e.client_id === f.client).forEach((e: any) => {
      const layer = e.kind === 'shoot' ? 'shoots' : e.kind === 'meeting' ? 'meetings' : e.kind === 'festival' ? 'festivals' : 'events';
      if (!layers[layer]) return;
      const start = localDate(e.start_at)!; const end = e.end_at ? localDate(e.end_at)! : start;
      const n = Math.min(62, Math.max(0, daysBetween(start, end)));
      const icon = e.kind === 'shoot' ? MapPin : e.kind === 'meeting' ? Phone : e.kind === 'campaign' ? Flag : e.kind === 'festival' ? PartyPopper : Rocket;
      for (let i = 0; i <= n; i++) {
        out.push({ key: 'e' + e.id + i, date: addDays(start, i), kind: e.kind, label: (e.kind === 'campaign' && i > 0 ? '↳ ' : '') + e.title, icon, color: e.kind === 'campaign' ? '#8A5A9E' : e.client_id ? cmap[e.client_id]?.color : '#43668F', cls: e.kind === 'festival' ? 'fest' : '', time: i === 0 && !e.all_day ? ftime(e.start_at) : '', go: caps.staff ? () => ed.open('event', { id: e.id }) : undefined, sort: e.kind === 'campaign' ? 0 : 2 });
      }
    });
    if (layers.festivals) {
      const yrs = [+ym.slice(0, 4) - 1, +ym.slice(0, 4), +ym.slice(0, 4) + 1];
      [...yrs.flatMap(specialDays), ...(settings.festivals || [])].forEach((x: any, i: number) => out.push({ key: 'f' + i + x.date, date: x.date, kind: 'festival', label: x.name, icon: PartyPopper, cls: 'fest', sort: 0 }));
    }
    if (layers.invoices && caps.money) money.open.forEach((i: any) => i.due_date && out.push({ key: 'i' + i.id, date: i.due_date, kind: 'invoice', label: `${i.client?.name || ''} ${inr(i.balance)}`, icon: Receipt, color: '#3E7A57', cls: 'dl', go: () => r.push('/money/invoice/' + i.id), sort: 4 }));
    if (layers.renewals) fullClients.forEach((c: any) => c.renewal_date && out.push({ key: 'r' + c.id, date: c.renewal_date, kind: 'renewal', label: 'Renewal: ' + c.name, icon: Repeat, color: c.color, cls: 'dl', go: () => r.push('/clients/' + c.id), sort: 4 }));
    return out.sort((a, b) => a.sort - b.sort || (a.time || '').localeCompare(b.time || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, events, layers, f, colorBy, cmap, mm, settings.festivals, money.open, fullClients, ym, caps]);

  const byDate = useMemo(() => { const m: Record<string, Item[]> = {}; items.forEach((x) => (m[x.date] = m[x.date] || []).push(x)); return m; }, [items]);
  const backlog = content.filter((c: any) => !c.publish_at && c.stage !== 'published' && passes(c));
  const t = today();
  const upcomingFest = [...specialDays(+t.slice(0, 4)), ...specialDays(+t.slice(0, 4) + 1), ...(settings.festivals || [])].filter((x: any) => x.date > t && x.date <= addDays(t, 14)).sort((a: any, b: any) => a.date.localeCompare(b.date))[0];

  const drop = async (date: string, id: string) => {
    setDragOver(null);
    const c = content.find((x: any) => x.id === id); if (!c) return;
    const old = c.publish_at ? new Date(c.publish_at) : null;
    const nd = new Date(date + 'T' + (old ? `${String(old.getHours()).padStart(2, '0')}:${String(old.getMinutes()).padStart(2, '0')}` : '18:00') + ':00');
    if (old && localDate(c.publish_at) === date) return;
    const saved = await db.update('content', id, { publish_at: nd.toISOString() }, true);
    if (saved) {
      toast(`${c.title} → ${fdate(date)}`, false);
      if (c.assignee_id && old) await db.notify([c.assignee_id], { type: 'assign', title: `Publish date moved: ${c.title}`, body: `Now ${fdateY(date)}. Check if your deadline changes.`, link: '/work/' + id });
    }
  };
  const unschedule = async (id: string) => { setDragOver(null); await db.update('content', id, { publish_at: null }, true); };
  const makeShare = async () => {
    if (!f.client) return toast('Pick a client in the filter first, then share their calendar', true);
    const ids = content.filter((c: any) => c.client_id === f.client && (localDate(c.publish_at) || '').startsWith(ym)).map((c: any) => c.id);
    const tok = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await sb().from('approval_links').insert({ agency_id: agency.id, token: tok, client_id: f.client, content_ids: ids });
    if (error) return toast(error.message, true);
    setShare(`${location.origin}/approve/${tok}`);
  };

  const Ev = ({ x }: { x: Item }) => (
    <button className={cx('ev', x.cls)} style={{ ['--c' as any]: x.color }} draggable={!!x.drag} onDragStart={(e) => { if (x.drag) { e.dataTransfer.setData('text/plain', x.drag); e.dataTransfer.effectAllowed = 'move'; } }}
      onClick={(e) => { e.stopPropagation(); x.go?.(); }} title={`${x.label}${x.time ? ' · ' + x.time : ''}`}>
      {x.kind === 'post' ? <FormatIcon f={x.fmt || 'reel'} /> : <x.icon />}<span>{x.time && x.kind === 'post' ? x.time.replace(':00', '').replace(' ', '') + ' ' : ''}{x.label}</span>
    </button>
  );

  const monthCells = () => {
    const [y, m] = ym.split('-').map(Number); const first = new Date(y, m - 1, 1); const start = (first.getDay() + 6) % 7; const days = new Date(y, m, 0).getDate();
    const cells: string[] = []; for (let i = 0; i < 42; i++) { const dn = i - start + 1; if (i >= 35 && dn > days) break; cells.push(iso(new Date(y, m - 1, dn))); }
    return cells;
  };

  const header = (
    <div className="bar">
      {view === 'week' ? <>
        <button className="btn icon" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft /></button>
        <h2 style={{ minWidth: 190 }}>{fdate(weekStart)} – {fdateY(addDays(weekStart, 6))}</h2>
        <button className="btn icon" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight /></button>
        <button className="btn sm ghost" onClick={() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); setWeekStart(iso(d)); }}>Today</button>
      </> : <>
        <button className="btn icon" aria-label="Previous month" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft /></button>
        <h2 style={{ minWidth: 150 }}>{mLabel(ym, true)}</h2>
        <button className="btn icon" aria-label="Next month" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight /></button>
        <button className="btn sm ghost" onClick={() => setYm(thisMonth())}>Today</button>
      </>}
      <Seg value={view} onChange={setView} options={[['month', 'Month'], ['week', 'Week'], ['list', 'List'], ['grid', 'IG grid']]} />
      <div className="row grow">
        {caps.staff && <button className="btn" onClick={makeShare} title="Share this client's month for approval"><Share2 />Share</button>}
        <button className="btn icon" onClick={() => window.print()} aria-label="Print or save as PDF" title="Print / PDF"><Printer /></button>
        {caps.staff && <button className="btn pri" onClick={() => ed.open('content')}><Plus />Content</button>}
      </div>
    </div>
  );

  const nF = Object.values(f).filter(Boolean).length;
  const filters = !showF ? <div className="bar"><button className="btn sm" onClick={() => setShowF(true)}>Filters & layers{nF ? ` (${nF})` : ''}</button></div> : (
    <div className="bar">
      <select aria-label="Client" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">All clients</option>{clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select aria-label="Platform" value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}><option value="">All platforms</option>{PLATFORMS.map((p) => <option key={p.k} value={p.k}>{p.l}</option>)}</select>
      <select aria-label="Status" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}><option value="">All stages</option>{STAGES.map((s) => <option key={s.k} value={s.k}>{s.l}</option>)}</select>
      {caps.staff && <select aria-label="Editor" value={f.editor} onChange={(e) => setF({ ...f, editor: e.target.value })}><option value="">Everyone</option>{Object.values(mm).map((m: any) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>}
      <select aria-label="Colour by" value={colorBy} onChange={(e) => setColorBy(e.target.value)}><option value="client">Colour by client</option><option value="status">Colour by stage</option><option value="platform">Colour by platform</option><option value="editor">Colour by editor</option></select>
      <div className="layers" style={{ width: '100%' }}>
        {LAYERS.filter(([k]) => (k !== 'invoices' || caps.money) && (k !== 'renewals' || caps.clients)).map(([k, l]) => <button key={k} className={cx('layer', layers[k] && 'on')} onClick={() => setLayers({ ...layers, [k]: !layers[k] })} aria-pressed={layers[k]}>{l}</button>)}
      </div>
    </div>
  );

  return (
    <>
      {header}
      {filters}
      {upcomingFest && caps.staff && (
        <div className="note acc"><Sparkles /><span><b>{upcomingFest.name}</b> is on {fdateY(upcomingFest.date)} ({daysBetween(t, upcomingFest.date)} days away). Plan festive posts for your active clients?</span>
          <button className="btn sm grow" onClick={() => ed.open('content', { preset: { title: upcomingFest.name + ' post', format: 'post', publish_at: new Date(upcomingFest.date + 'T09:00:00').toISOString() } })}><Plus />Plan a post</button></div>
      )}

      {view === 'month' && (
        <div className="calwrap">
          {caps.staff && (
            <aside className={cx('backlog', dragOver === 'backlog' && 'over')} onDragOver={(e) => { e.preventDefault(); setDragOver('backlog'); }} onDragLeave={() => setDragOver(null)} onDrop={(e) => { e.preventDefault(); unschedule(e.dataTransfer.getData('text/plain')); }}>
              <h3>Backlog <span className="muted small">· no date</span></h3>
              <p className="tiny muted">Drag ideas onto a day to schedule them.</p>
              {backlog.map((c: any) => (
                <button key={c.id} className="kc" draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.id); }} onClick={() => r.push('/work/' + c.id)}>
                  <span className="strip" style={{ background: colorOf(c) }} /><span className="t">{c.title}</span><span className="m">{cmap[c.client_id]?.name} · {fmtLabel(c.format)}</span>
                </button>))}
              {!backlog.length && <span className="tiny muted">Nothing waiting for a date.</span>}
              <button className="btn sm" onClick={() => ed.open('content', { preset: { stage: 'idea' } })}><Plus />Idea</button>
            </aside>
          )}
          <div className="cal" style={!caps.staff ? { gridColumn: '1 / -1' } : undefined}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dh">{d}</div>)}
            {monthCells().map((d) => {
              const its = byDate[d] || []; const inM = d.startsWith(ym); const posts = its.filter((x) => x.kind === 'post').length;
              return (
                <div key={d} className={cx('d', !inM && 'x', d === t && 'today', dragOver === d && 'over')}
                  onDragOver={(e) => { if (caps.staff) { e.preventDefault(); setDragOver(d); } }} onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => { e.preventDefault(); drop(d, e.dataTransfer.getData('text/plain')); }}>
                  <div className="n"><b>{pd(d)!.getDate()}</b>{caps.staff && <button className="add" aria-label={'Add on ' + fdate(d)} onClick={() => setDayMenu(d)}><Plus style={{ width: 14, height: 14 }} /></button>}</div>
                  {its.slice(0, 4).map((x) => <Ev key={x.key} x={x} />)}
                  {its.length > 4 && <button className="ev more" onClick={() => { setView('week'); const dd = pd(d)!; dd.setDate(dd.getDate() - ((dd.getDay() + 6) % 7)); setWeekStart(iso(dd)); }}>+{its.length - 4} more</button>}
                  {posts > 0 && <span className="load">{posts} post{posts > 1 ? 's' : ''}</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="week">{Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => (
          <div key={d} className={cx('wd', d === t && 'today')} onDragOver={(e) => { if (caps.staff) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); drop(d, e.dataTransfer.getData('text/plain')); }}>
            <div className="hd"><span>{pd(d)!.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>{caps.staff && <button className="btn sm icon ghost" aria-label="Add" onClick={() => setDayMenu(d)}><Plus /></button>}</div>
            {(byDate[d] || []).map((x) => <Ev key={x.key} x={x} />)}
            {!(byDate[d] || []).length && <span className="tiny" style={{ color: 'var(--faint)' }}>Free</span>}
          </div>))}
        </div>
      )}

      {view === 'list' && (() => {
        const rows = items.filter((x) => x.date.startsWith(ym) && x.kind !== 'festival').sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
        return <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Date</th><th>Time</th><th>What</th><th>Type</th></tr></thead><tbody>
          {rows.map((x) => <tr key={x.key} className="link" onClick={() => x.go?.()}><td data-l="Date" className="nowrap">{pd(x.date)!.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</td><td data-l="Time">{x.time}</td><td data-l="What"><span className="dot" style={{ background: x.color || 'var(--border2)', marginRight: 8 }} />{x.label}</td><td data-l="Type"><Chip tone="mute">{x.kind}</Chip></td></tr>)}
          {!rows.length && <tr><td colSpan={4} className="muted">Nothing this month with these filters.</td></tr>}
        </tbody></table></div></div>;
      })()}

      {view === 'grid' && (() => {
        const cid = gridClient || f.client || clients[0]?.id;
        const posts = content.filter((c: any) => c.client_id === cid && c.publish_at && ['instagram'].includes(c.platform) && ['post', 'reel', 'carousel'].includes(c.format)).sort((a: any, b: any) => b.publish_at.localeCompare(a.publish_at));
        return <div className="cols">
          <div className="card pad col">
            <div className="row"><select aria-label="Client" value={cid || ''} onChange={(e) => setGridClient(e.target.value)} style={{ maxWidth: 260 }}>{clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <span className="muted small">{cmap[cid]?.ig_handle || ''} · newest first, the way the feed shows</span></div>
            {posts.length ? <div className="ggrid">{posts.map((c: any) => (
              <button key={c.id} className="g" onClick={() => r.push('/work/' + c.id)} style={{ background: c.stage === 'published' ? (cmap[c.client_id]?.color || '#ccc') + '26' : undefined, outline: c.stage === 'published' ? 'none' : '1px dashed var(--border2)' }}>
                <span>{c.title}</span><small>{fdate(localDate(c.publish_at))} · {fmtLabel(c.format)}</small></button>))}</div>
              : <Empty title="No Instagram posts planned" text="Posts, reels and carousels for Instagram appear here as a feed preview." />}
          </div>
          <div className="card pad col"><h3>How to read this</h3><p className="small muted">Solid tiles are published, dashed tiles are planned. Check the colour mix and order of the next 9 posts before they go live, the way followers will see the profile.</p></div>
        </div>;
      })()}

      <Modal open={!!dayMenu} onClose={() => setDayMenu(null)}>
        <h2>Add on {dayMenu && fdateY(dayMenu)}</h2>
        <div style={{ display: 'grid', gap: 8 }}>
          <button className="btn" style={{ justifyContent: 'flex-start', minHeight: 48 }} onClick={() => { const d = dayMenu!; setDayMenu(null); ed.open('content', { preset: { publish_at: new Date(d + 'T18:00:00').toISOString(), client_id: f.client || undefined } }); }}><Clapperboard />Post / reel / story</button>
          {[['shoot', 'Shoot day', MapPin], ['meeting', 'Meeting or call', Phone], ['event', 'Client event or launch', Rocket], ['campaign', 'Campaign', Flag], ['festival', 'Festival or special day', PartyPopper]].map(([k, l, I]: any) => (
            <button key={k} className="btn" style={{ justifyContent: 'flex-start', minHeight: 48 }} onClick={() => { const d = dayMenu!; setDayMenu(null); ed.open('event', { preset: { kind: k, date: d, client_id: f.client || undefined, all_day: k === 'festival' || k === 'campaign' } }); }}><I />{l}</button>))}
        </div>
      </Modal>

      <Modal open={!!share} onClose={() => setShare(null)}>
        <h2>Share {cmap[f.client]?.name}'s {mLabel(ym, true)}</h2>
        <p className="muted">The client opens this link without logging in, sees the month, and approves posts or asks for changes. It works for 30 days.</p>
        <input readOnly value={share || ''} onFocus={(e) => e.target.select()} />
        <div className="acts">
          <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(share!); toast('Link copied', false); } catch { toast('Select the link and copy it', true); } }}><Copy />Copy</button>
          <a className="btn pri" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`Hi! Here's your content plan for ${mLabel(ym, true)}. Please review and approve: ${share}`)}`}>Send on WhatsApp</a>
        </div>
      </Modal>
    </>
  );
}
