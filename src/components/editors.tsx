'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Trash2, MessageCircle, ExternalLink, BadgeCheck, Plus, X } from 'lucide-react';
import { useApp, useDb, useRows, toastNow } from '@/lib/store';
import { sb } from '@/lib/supabase';
import { MONEY, attachMoneyOne } from '@/lib/moneyfields';
import {
  STAGES, FORMATS, PLATFORMS, L_STAGES, SOURCES, LOST, ECATS, MODES, STATES, EVENT_KINDS, PRIORITIES, CLIENT_COLORS,
  today, addDays, wa, fdateY, uid, ROLE_LABEL,
} from '@/lib/utils';
import { Drawer, Form, F, missing, confirmBox, Field } from './ui';
import { deliverablesOf, FREQS, Deliverable } from '@/lib/delivery';
import { TEMPLATES } from '@/lib/invoice';

type Kind = 'content' | 'task' | 'reminder' | 'event' | 'lead' | 'client' | 'expense';
type Open = { kind: Kind; id?: string; preset?: any } | null;
const EdCtx = createContext<{ open: (kind: Kind, opts?: { id?: string; preset?: any }) => void }>(null as any);
export const useEditors = () => useContext(EdCtx);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [cur, setCur] = useState<Open>(null);
  const open = useCallback((kind: Kind, opts: { id?: string; preset?: any } = {}) => setCur({ kind, ...opts }), []);
  const close = () => setCur(null);
  return (
    <EdCtx.Provider value={{ open }}>
      {children}
      {cur?.kind === 'content' && <ContentEditor id={cur.id} preset={cur.preset} close={close} />}
      {cur?.kind === 'task' && <TaskEditor id={cur.id} preset={cur.preset} close={close} />}
      {cur?.kind === 'reminder' && <ReminderEditor preset={cur.preset} close={close} />}
      {cur?.kind === 'event' && <EventEditor id={cur.id} preset={cur.preset} close={close} />}
      {cur?.kind === 'lead' && <LeadEditor id={cur.id} preset={cur.preset} close={close} />}
      {cur?.kind === 'client' && <ClientEditor id={cur.id} preset={cur.preset} close={close} />}
      {cur?.kind === 'expense' && <ExpenseEditor id={cur.id} preset={cur.preset} close={close} />}
    </EdCtx.Provider>
  );
}

// ---------- shared data hooks ----------
export function useClientList() {
  const { caps } = useApp();
  const full = useRows('clients', { order: 'name', asc: true, enabled: caps.clients });
  const dir = useRows('client_directory', { order: 'name', asc: true, enabled: !caps.clients });
  return caps.clients ? full.rows : dir.rows;
}
export function useMemberOpts(all = true) {
  const { members } = useApp();
  return members.filter((m) => m.status === 'active' && (all || !['owner', 'admin', 'manager'].includes(m.role))).map((m) => [m.user_id, `${m.name} · ${ROLE_LABEL[m.role]}`] as [string, string]);
}
async function loadOne(table: string, id?: string) {
  if (!id) return null;
  const { data } = await sb().from(table).select('*').eq('id', id).single();
  if (data && MONEY[table]) return attachMoneyOne(table, data);
  return data;
}
// remembers what the record looked like when the form opened, so a save sends only what you changed
function useRecord(table: string, id: string | undefined, blank: () => any) {
  const [rec, setRec] = useState<any>(id ? null : blank());
  const [orig, setOrig] = useState<any>(null);
  useEffect(() => { if (id) loadOne(table, id).then((d) => { setRec(d || blank()); setOrig(d || null); }); /* eslint-disable-next-line */ }, [id, table]);
  return [rec, setRec, orig] as const;
}

const SKIP = new Set(['id', 'created_at', 'updated_at', 'agency_id', 'created_by']);
const same = (a: any, b: any) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** save only the fields that changed; if someone else changed one of them meanwhile, ask before overwriting */
export async function saveChanges(db: ReturnType<typeof useDb>, table: string, id: string, orig: any, next: any, quiet = false) {
  const changed: Record<string, any> = {};
  for (const k of Object.keys(next)) if (!SKIP.has(k) && !same(next[k], orig?.[k])) changed[k] = next[k];
  if (!Object.keys(changed).length) { if (!quiet) toastNow('No changes to save', false); return orig || next; }
  if (orig) {
    const { data: cur0 } = await sb().from(table).select('*').eq('id', id).maybeSingle();
    const cur: any = MONEY[table] ? await attachMoneyOne(table, cur0) : cur0;
    if (!cur) { toastNow('This was deleted by someone else.'); return null; }
    const clash = Object.keys(changed).filter((k) => !same(cur[k], orig[k]) && !same(cur[k], changed[k]));
    if (clash.length) {
      const names = clash.map((k) => k.replace(/_id$/, '').replace(/_/g, ' ')).join(', ');
      if (!(await confirmBox(`Someone else changed ${names} while you were editing`, 'Save mine anyway', 'Saving replaces their change with yours. Cancel to keep theirs.'))) return null;
    }
  }
  return db.update(table, id, changed, quiet);
}

export function celebrate() {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#C8561F', '#2A2826', '#F3EDE3', '#E9A27A', '#3E7A57'];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:200;overflow:hidden';
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    const x = 50 + (Math.random() - 0.5) * 30, dx = (Math.random() - 0.5) * 900, dy = -(300 + Math.random() * 500);
    p.style.cssText = `position:absolute;left:${x}%;top:70%;width:8px;height:12px;border-radius:2px;background:${colors[i % colors.length]}`;
    host.appendChild(p);
    p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx * 1.2}px,${dy + 700}px) rotate(${Math.random() * 1080}deg)`, opacity: 0 }], { duration: 1600 + Math.random() * 600, easing: 'cubic-bezier(0.23,1,0.32,1)', fill: 'forwards' });
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 2400);
}

function MultiPeople({ value, onChange, label }: { value: string[]; onChange: (v: string[]) => void; label: string }) {
  const { members } = useApp();
  return (
    <div className="fld full"><label>{label}</label>
      <div className="row">{members.filter((m) => m.status === 'active').map((m) => {
        const on = value.includes(m.user_id);
        return <button type="button" key={m.user_id} className={'layer' + (on ? ' on' : '')} onClick={() => onChange(on ? value.filter((x) => x !== m.user_id) : [...value, m.user_id])}>{on && <Check />}{m.name}</button>;
      })}</div>
    </div>
  );
}

// ---------- content ----------
export function ContentEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const { caps, settings } = useApp();
  const db = useDb();
  const clients = useClientList();
  const people = useMemberOpts();
  const [c, setC, origC] = useRecord('content', id, () => ({ title: '', format: 'reel', platform: 'instagram', stage: 'idea', links: {}, ...preset }));
  if (!c) return null;
  const isNew = !id;
  const fs: F[] = [
    { k: 'title', l: 'Title', req: true, w: 'full', ph: 'Clinic tour reel' },
    { k: 'client_id', l: 'Client', t: 'select', o: clients.map((x: any) => [x.id, x.name]), blank: 'Choose…', req: true, dis: !caps.staff },
    { k: 'format', l: 'Format', t: 'select', o: FORMATS.map((f) => [f.k, f.l]), dis: !caps.staff },
    { k: 'platform', l: 'Platform', t: 'select', o: PLATFORMS.map((f) => [f.k, f.l]), dis: !caps.staff },
    ...(caps.staff && c.client_id ? [{ k: 'deliverable_id', l: 'Counts towards', t: 'select', o: deliverablesOf(clients.find((x: any) => x.id === c.client_id) || {}).map((d) => [d.id, `${d.name} (${d.qty} ${FREQS.find((f) => f[0] === d.freq)?.[1] || ''})`]), blank: 'Automatic (matches format)' } as F] : []),
    { k: 'stage', l: 'Stage', t: 'select', o: STAGES.filter((s) => caps.staff || !['approved', 'published'].includes(s.k) || s.k === c.stage).map((s) => [s.k, s.l]) },
    { k: 'assignee_id', l: 'Assigned to', t: 'select', o: people, blank: 'Unassigned', dis: !caps.staff },
    { k: 'reviewer_id', l: 'Reviewer', t: 'select', o: people, blank: 'None', dis: !caps.staff },
    { k: 'soft_date', l: 'Soft deadline', t: 'date', dis: !caps.staff },
    { k: 'hard_date', l: 'Hard deadline', t: 'date', dis: !caps.staff },
    { k: 'publish_at', l: 'Publish date & time', t: 'datetime', dis: !caps.staff },
    ...(caps.money ? [{ k: 'fee', l: 'Freelancer fee (₹)', t: 'number' } as F] : []),
    { k: 'brief', l: 'Brief / script', t: 'textarea', w: 'full', rows: 5, dis: !caps.staff },
    { k: 'caption', l: 'Caption & hashtags', t: 'textarea', w: 'full', rows: 3 },
  ];
  const linkF: F[] = [{ k: 'ref', l: 'Reference link' }, { k: 'raw', l: 'Raw footage link' }, { k: 'assets', l: 'Assets link' }, { k: 'live', l: 'Published post link' }];
  const save = async () => {
    const miss = missing(fs, c); if (miss.length) return toastNow('Fill in: ' + miss.join(', '));
    const prev = id ? await loadOne('content', id) : null;
    const row = { ...c }; delete row.id; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('content', row) : await saveChanges(db, 'content', id!, origC, row);
    if (!saved) return;
    if (c.assignee_id && settings.automations.assign_notify && (!prev || prev.assignee_id !== c.assignee_id))
      await db.notify([c.assignee_id], { type: 'assign', title: `New work: ${c.title}`, body: c.hard_date ? `Hard deadline ${fdateY(c.hard_date)}` : 'Open it for the brief', link: '/work/' + saved.id });
    if (prev && prev.stage !== c.stage && c.stage === 'review' && saved.reviewer_id) await db.notify([saved.reviewer_id], { type: 'review', title: `Ready for review: ${c.title}`, link: '/work/' + saved.id });
    db.log(isNew ? 'created' : 'updated', 'content', saved.id, c.title);
    close();
  };
  return (
    <Drawer open title={isNew ? 'New content' : c.title} onClose={close} wide
      foot={<>
        {!isNew && caps.staff && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this content?')) { await db.remove('content', id!); close(); } }}><Trash2 />Delete</button>}
        {!isNew && <Link className="btn" href={'/work/' + id} onClick={close}><ExternalLink />Open review page</Link>}
        <button className="btn pri grow" onClick={save}><Check />Save</button>
      </>}>
      {c.locked && <div className="note good"><BadgeCheck />Approved and locked. Only managers can change it.</div>}
      <Form fields={fs} value={c} onChange={setC} />
      <div className="sec"><h3>Links</h3><Form fields={linkF} value={c.links || {}} onChange={(l) => setC({ ...c, links: l })} /></div>
    </Drawer>
  );
}

// ---------- task ----------
export function TaskEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const { profile } = useApp();
  const db = useDb();
  const clients = useClientList();
  const people = useMemberOpts();
  const [t, setT, origT] = useRecord('tasks', id, () => ({ title: '', status: 'todo', priority: 'normal', assignee_id: profile?.id, checklist: [], ...preset }));
  const [item, setItem] = useState('');
  if (!t) return null;
  const isNew = !id;
  const fs: F[] = [
    { k: 'title', l: 'Task', req: true, w: 'full', ph: 'Collect brand assets from Café Y' },
    { k: 'assignee_id', l: 'Assigned to', t: 'select', o: people, blank: 'Unassigned' },
    { k: 'due_date', l: 'Due date', t: 'date' },
    { k: 'priority', l: 'Priority', t: 'select', o: PRIORITIES.map((p) => [p.k, p.l]) },
    { k: 'status', l: 'Status', t: 'select', o: [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']] },
    { k: 'client_id', l: 'Client', t: 'select', o: clients.map((x: any) => [x.id, x.name]), blank: 'None' },
    { k: 'repeat', l: 'Repeats', t: 'select', o: [['', 'Never'], ['weekly', 'Every week'], ['monthly', 'Every month']] },
    { k: 'description', l: 'Notes', t: 'textarea', w: 'full', rows: 3 },
  ];
  const save = async () => {
    if (!t.title?.trim()) return toastNow('Write the task first');
    const prev = id ? await loadOne('tasks', id) : null;
    const row = { ...t, done_at: t.status === 'done' ? (prev?.done_at || new Date().toISOString()) : null }; delete row.id; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('tasks', row) : await saveChanges(db, 'tasks', id!, origT, row);
    if (!saved) return;
    if (t.assignee_id && (!prev || prev.assignee_id !== t.assignee_id)) await db.notify([t.assignee_id], { type: 'task', title: `Task for you: ${t.title}`, body: t.due_date ? 'Due ' + fdateY(t.due_date) : undefined, link: '/tasks?open=' + saved.id });
    if (prev && prev.status !== 'done' && t.status === 'done' && t.repeat) {
      const next = t.due_date ? (t.repeat === 'weekly' ? addDays(t.due_date, 7) : addMonth(t.due_date)) : null;
      const copy = { ...row, status: 'todo', done_at: null, due_date: next, checklist: (t.checklist || []).map((c: any) => ({ ...c, done: false })) };
      await db.insert('tasks', copy, true);
    }
    close();
  };
  const cl = t.checklist || [];
  return (
    <Drawer open title={isNew ? 'New task' : t.title} onClose={close}
      foot={<>{!isNew && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this task?')) { await db.remove('tasks', id!); close(); } }}><Trash2 />Delete</button>}<button className="btn pri grow" onClick={save}><Check />Save task</button></>}>
      <Form fields={fs} value={t} onChange={setT} />
      <div className="sec"><h3>Checklist <span className="muted small">{cl.filter((c: any) => c.done).length}/{cl.length}</span></h3>
        {cl.map((c: any, i: number) => (
          <label key={c.id} className="chk"><input type="checkbox" checked={c.done} onChange={(e) => setT({ ...t, checklist: cl.map((x: any, j: number) => j === i ? { ...x, done: e.target.checked } : x) })} />
            <span style={{ textDecoration: c.done ? 'line-through' : 'none', flex: 1 }}>{c.text}</span>
            <button className="btn sm icon ghost" onClick={(e) => { e.preventDefault(); setT({ ...t, checklist: cl.filter((_: any, j: number) => j !== i) }); }} aria-label="Remove"><X /></button></label>
        ))}
        <div className="row nw"><input value={item} placeholder="Add an item" onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && item.trim()) { setT({ ...t, checklist: [...cl, { id: uid(), text: item.trim(), done: false }] }); setItem(''); } }} />
          <button className="btn" onClick={() => { if (item.trim()) { setT({ ...t, checklist: [...cl, { id: uid(), text: item.trim(), done: false }] }); setItem(''); } }}><Plus />Add</button></div>
      </div>
    </Drawer>
  );
}
const addMonth = (s: string) => { const [y, m, d] = s.split('-').map(Number); const last = new Date(y, m + 1, 0).getDate(); const dt = new Date(y, m, Math.min(d, last)); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; };

// ---------- reminder ----------
export function ReminderEditor({ preset, close }: { preset?: any; close: () => void }) {
  const { profile } = useApp();
  const db = useDb();
  const people = useMemberOpts();
  const tomorrow10 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); };
  const [r, setR] = useState<any>({ target_id: profile?.id, remind_at: tomorrow10(), text: '', ...preset });
  const fs: F[] = [
    { k: 'target_id', l: 'Remind', t: 'select', o: people, req: true },
    { k: 'remind_at', l: 'When', t: 'datetime', req: true },
    { k: 'text', l: 'What', t: 'textarea', w: 'full', rows: 2, req: true, ph: 'Export reel v2 for Brand X' },
    { k: 'link', l: 'Link in the app (optional)', w: 'full', ph: '/work/…' },
  ];
  const presets: [string, () => string][] = [
    ['In 1 hour', () => new Date(Date.now() + 36e5).toISOString()],
    ['This evening 6 PM', () => { const d = new Date(); d.setHours(18, 0, 0, 0); return d.toISOString(); }],
    ['Tomorrow 10 AM', tomorrow10],
    ['Monday 10 AM', () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(10, 0, 0, 0); return d.toISOString(); }],
  ];
  const save = async () => {
    const miss = missing(fs, r); if (miss.length) return toastNow('Fill in: ' + miss.join(', '));
    const saved = await db.insert('reminders', r, true);
    if (saved) { close(); toastNow('Reminder set', false); }
  };
  return (
    <Drawer open title="New reminder" onClose={close} foot={<button className="btn pri grow" onClick={save}><Check />Set reminder</button>}>
      <div className="row">{presets.map(([l, f]) => <button key={l} className="btn sm" onClick={() => setR({ ...r, remind_at: f() })}>{l}</button>)}</div>
      <Form fields={fs} value={r} onChange={setR} />
      <p className="small muted">They get it in their inbox and by email at that time. You can also open WhatsApp to nudge them right away.</p>
    </Drawer>
  );
}

// ---------- calendar event ----------
export function EventEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const db = useDb();
  const clients = useClientList();
  const at10 = (d: string) => { const x = new Date(d + 'T10:00:00'); return x.toISOString(); };
  const [e, setE, origE] = useRecord('events', id, () => ({ kind: 'shoot', title: '', start_at: at10(preset?.date || today()), attendees: [], all_day: false, ...preset }));
  if (!e) return null;
  const isNew = !id;
  const fs: F[] = [
    { k: 'kind', l: 'Type', t: 'select', o: EVENT_KINDS.map((x) => [x.k, x.l]) },
    { k: 'title', l: 'Title', req: true, ph: 'Shoot at Brand X clinic' },
    { k: 'client_id', l: 'Client', t: 'select', o: clients.map((x: any) => [x.id, x.name]), blank: 'None' },
    { k: 'location', l: 'Location', ph: 'Adyar' },
    { k: 'start_at', l: 'Starts', t: 'datetime', req: true },
    { k: 'end_at', l: e.kind === 'campaign' ? 'Ends (campaign end date)' : 'Ends', t: 'datetime' },
    { k: 'all_day', l: 'All day', t: 'check' },
    { k: 'notes', l: 'Notes', t: 'textarea', w: 'full' },
  ];
  const save = async () => {
    const miss = missing(fs, e); if (miss.length) return toastNow('Fill in: ' + miss.join(', '));
    const row = { ...e }; delete row.id; delete row.date; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('events', row) : await saveChanges(db, 'events', id!, origE, row);
    if (saved && e.attendees?.length) await db.notify(e.attendees, { type: 'event', title: `${EVENT_KINDS.find((k) => k.k === e.kind)?.l}: ${e.title}`, body: new Date(e.start_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), link: '/calendar' });
    if (saved) close();
  };
  return (
    <Drawer open title={isNew ? 'New calendar event' : e.title} onClose={close}
      foot={<>{!isNew && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this event?')) { await db.remove('events', id!); close(); } }}><Trash2 />Delete</button>}<button className="btn pri grow" onClick={save}><Check />Save</button></>}>
      <Form fields={fs} value={e} onChange={setE} />
      <MultiPeople label="Who is involved (they see it on their calendar)" value={e.attendees || []} onChange={(v) => setE({ ...e, attendees: v })} />
    </Drawer>
  );
}

// ---------- lead ----------
export function LeadEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const { profile, members, settings, agency, caps } = useApp();
  const db = useDb();
  const [l, setL, origL] = useRecord('leads', id, () => ({ company: '', stage: 'new', source: 'Instagram', temp: 'warm', owner_id: profile?.id, next_date: addDays(today(), 2), log: [], state: settings.state, ...preset }));
  const [act, setAct] = useState<any>({ type: 'Call', text: '', next: addDays(today(), 3) });
  if (!l) return null;
  const isNew = !id;
  const owners = members.filter((m) => ['owner', 'admin', 'manager'].includes(m.role)).map((m) => [m.user_id, m.name] as [string, string]);
  const fs: F[] = [
    { k: 'company', l: 'Company or brand', req: true }, { k: 'contact', l: 'Contact person' },
    { k: 'phone', l: 'Phone', t: 'tel' }, { k: 'email', l: 'Email', t: 'email' },
    { k: 'source', l: 'Source', t: 'select', o: SOURCES }, { k: 'stage', l: 'Stage', t: 'select', o: L_STAGES.map((s) => [s.k, s.l]) },
    { k: 'temp', l: 'Temperature', t: 'select', o: [['hot', 'Hot'], ['warm', 'Warm'], ['cold', 'Cold']] }, { k: 'owner_id', l: 'Owner', t: 'select', o: owners },
    { k: 'need', l: 'Requirement', w: 'full', ph: 'Social media management, 12 reels a month' },
    ...(caps.money ? [{ k: 'value', l: 'Expected monthly value (₹)', t: 'number' } as F] : []), { k: 'next_date', l: 'Next follow-up', t: 'date' },
    { k: 'city', l: 'City' }, { k: 'state', l: 'State', t: 'select', o: STATES },
    ...(l.stage === 'lost' ? [{ k: 'lost_reason', l: 'Why was it lost?', t: 'select', o: LOST, blank: 'Choose…' } as F] : []),
    { k: 'link', l: 'Instagram or website', w: 'full' }, { k: 'notes', l: 'Notes', t: 'textarea', w: 'full' },
  ];
  const save = async (patch: any = {}) => {
    const v = { ...l, ...patch };
    if (!v.company?.trim()) return toastNow('Company is required');
    const prev = id ? await loadOne('leads', id) : null;
    const row = { ...v }; delete row.id; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('leads', row) : await saveChanges(db, 'leads', id!, origL, row);
    if (!saved) return null;
    if (prev && prev.stage !== 'won' && v.stage === 'won') await won(saved);
    return saved;
  };
  const won = (lead: any) => leadWon(lead, db, members, settings);
  const logAct = async () => {
    if (!act.text.trim()) return toastNow('Write what happened');
    const log = [{ id: uid(), date: today(), type: act.type, text: act.text, by: profile?.full_name }, ...(l.log || [])];
    const patch = { log, next_date: act.next || l.next_date, stage: l.stage === 'new' ? 'contacted' : l.stage };
    setL({ ...l, ...patch }); await save(patch); setAct({ ...act, text: '' });
  };
  return (
    <Drawer open title={isNew ? 'New lead' : l.company} onClose={close} wide
      foot={<>{!isNew && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this lead?')) { await db.remove('leads', id!); close(); } }}><Trash2 />Delete</button>}
        {!isNew && l.stage !== 'won' && <button className="btn" onClick={async () => { const s = await save({ stage: 'won' }); if (s) { setL({ ...l, stage: 'won' }); close(); } }}><BadgeCheck />Mark won → client</button>}
        <button className="btn pri grow" onClick={async () => { if (await save()) close(); }}><Check />Save lead</button></>}>
      {!isNew && <div className="row">
        {l.phone && <a className="btn sm" href={wa(l.phone, `Hi ${l.contact || ''}, this is ${profile?.full_name} from ${agency?.name}. `)} target="_blank" rel="noopener"><MessageCircle />WhatsApp</a>}
        {l.client_id && <Link className="btn sm" href={'/clients/' + l.client_id} onClick={close}>Open client</Link>}
        {l.phone && <span className="small muted">{l.phone}</span>}
      </div>}
      <Form fields={fs} value={l} onChange={setL} />
      {!isNew && <div className="sec"><h3>Activity</h3>
        <div className="grid3">
          <Field f={{ k: 'type', l: 'Type', t: 'select', o: ['Call', 'WhatsApp', 'Meeting', 'Email', 'Note'] }} v={act.type} set={(v) => setAct({ ...act, type: v })} />
          <Field f={{ k: 'next', l: 'Next follow-up', t: 'date' }} v={act.next} set={(v) => setAct({ ...act, next: v })} />
          <div className="fld"><label>&nbsp;</label><button className="btn" onClick={logAct}><Plus />Log activity</button></div>
          <Field f={{ k: 'text', l: 'What happened', w: 'full', ph: 'Spoke to the owner, sending rate card' }} v={act.text} set={(v) => setAct({ ...act, text: v })} />
        </div>
        <div className="list">{(l.log || []).map((e: any) => <div key={e.id} className="li" style={{ cursor: 'default' }}><span className="ib">{e.type[0]}</span><span><div className="t">{e.text}</div><div className="m">{fdateY(e.date)} · {e.type} · {e.by}</div></span></div>)}
          {!(l.log || []).length && <span className="muted small">No activity yet.</span>}</div>
      </div>}
    </Drawer>
  );
}


/** a lead was won: make the client, tell the team, celebrate */
export async function leadWon(lead: any, db: any, members: any[], settings: any) {
  let cid = lead.client_id;
  if (!cid) {
    const c = await db.insert('clients', { name: lead.company, status: 'active', contract: 'retainer', retainer: lead.value, owner_id: lead.owner_id, start_date: today(), state: lead.state, contacts: [{ name: lead.contact, phone: lead.phone, email: lead.email, role: '' }], notes: lead.need, color: CLIENT_COLORS[Math.floor(Math.random() * CLIENT_COLORS.length)] }, true);
    cid = c?.id;
  }
  await sb().from('leads').update({ client_id: cid || null, stage: 'won' }).eq('id', lead.id);
  if (settings.automations.deal_won) await db.notify(members.filter((m: any) => m.status === 'active').map((m: any) => m.user_id), { type: 'win', title: `Deal won: ${lead.company} 🎉`, body: lead.value ? `₹${Math.round(lead.value).toLocaleString('en-IN')}/month` : undefined, link: cid ? '/clients/' + cid : '/leads' });
  db.log('won', 'lead', lead.id, lead.company);
  celebrate();
  return cid;
}

// ---------- client (create / quick edit) ----------
export function ClientEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const { profile, members, settings, caps } = useApp();
  const db = useDb();
  const [c, setC, origC] = useRecord('clients', id, () => ({ name: '', status: 'active', contract: 'retainer', owner_id: profile?.id, start_date: today(), state: settings.state, color: CLIENT_COLORS[0], approval_mode: 'single', contacts: [], monthly_target: {}, deliverables: [], ...preset }));
  const { rows: services } = useRows('services', { order: 'name', asc: true });
  if (!c) return null;
  const dels: Deliverable[] = Array.isArray(c.deliverables) && c.deliverables.length ? c.deliverables : deliverablesOf(c);
  const setDels = (list: Deliverable[]) => setC({ ...c, deliverables: list });
  const addDel = (d: Partial<Deliverable>) => setDels([...dels, { id: 'd_' + uid(), name: '', qty: 1, freq: 'month', platform: 'instagram', format: '', ...d } as Deliverable]);
  const isNew = !id;
  const owners = members.filter((m) => ['owner', 'admin', 'manager'].includes(m.role)).map((m) => [m.user_id, m.name] as [string, string]);
  const fs: F[] = [
    { k: 'name', l: 'Brand name', req: true }, { k: 'legal_name', l: 'Legal name (for invoices)' },
    { k: 'status', l: 'Status', t: 'select', o: [['active', 'Active'], ['paused', 'Paused'], ['churned', 'Churned']] },
    { k: 'contract', l: 'Contract', t: 'select', o: [['retainer', 'Retainer'], ['project', 'Project-based'], ['hourly', 'Hourly']] },
    ...(caps.money ? [{ k: 'retainer', l: 'Monthly retainer (₹)', t: 'number' } as F] : []), { k: 'owner_id', l: 'Account owner', t: 'select', o: owners },
    { k: 'start_date', l: 'Start date', t: 'date' }, { k: 'renewal_date', l: 'Renewal date', t: 'date' },
    { k: 'gstin', l: 'GSTIN' }, { k: 'state', l: 'State', t: 'select', o: STATES },
    { k: 'invoice_template', l: 'Invoice template', t: 'select', o: TEMPLATES.map(([k, l]) => [k, l]), blank: 'Agency default' },
    { k: 'industry', l: 'Industry' }, { k: 'ig_handle', l: 'Instagram handle', ph: '@brandx' },
    { k: 'color', l: 'Calendar colour', t: 'color' },
    { k: 'approval_mode', l: 'Content approval', t: 'select', o: [['none', 'No approval needed'], ['single', 'Client approves'], ['double', 'Internal + client']] },
    { k: 'drive_url', l: 'Drive folder link', w: 'full' }, { k: 'address', l: 'Billing address', t: 'textarea', w: 'full', rows: 2 },
    { k: 'notes', l: 'Notes', t: 'textarea', w: 'full', rows: 2 },
  ];
  const contacts = c.contacts || [];
  const save = async () => {
    if (!c.name?.trim()) return toastNow('Brand name is required');
    const list = dels.filter((d) => d.name?.trim()).map((d) => ({ ...d, name: d.name.trim(), qty: +d.qty || 0 }));
    const monthly_target: Record<string, number> = {};
    list.filter((d) => d.format && d.freq === 'month').forEach((d) => { monthly_target[d.format!] = (monthly_target[d.format!] || 0) + d.qty; });
    const row = { ...c, deliverables: list, monthly_target }; delete row.id; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('clients', row) : await saveChanges(db, 'clients', id!, origC, row);
    if (saved) { close(); if (isNew) location.href = '/clients/' + saved.id; }
  };
  return (
    <Drawer open title={isNew ? 'New client' : c.name} onClose={close} wide foot={<button className="btn pri grow" onClick={save}><Check />Save client</button>}>
      <Form fields={fs} value={c} onChange={setC} />
      <div className="sec"><h3>Contacts<button className="btn sm" onClick={() => setC({ ...c, contacts: [...contacts, { name: '', role: '', phone: '', email: '' }] })}><Plus />Add contact</button></h3>
        {contacts.map((p: any, i: number) => (
          <div key={i} className="grid3" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr auto' }}>
            {['name', 'role', 'phone', 'email'].map((k) => <input key={k} placeholder={k[0].toUpperCase() + k.slice(1)} value={p[k] || ''} aria-label={k} onChange={(e) => setC({ ...c, contacts: contacts.map((x: any, j: number) => j === i ? { ...x, [k]: e.target.value } : x) })} />)}
            <button className="btn icon ghost" aria-label="Remove contact" onClick={() => setC({ ...c, contacts: contacts.filter((_: any, j: number) => j !== i) })}><X /></button>
          </div>
        ))}
        {!contacts.length && <span className="small muted">The first contact gets approval links and payment reminders.</span>}
      </div>
      <div className="sec">
        <h3>Deliverables promised<span className="row" style={{ marginLeft: 'auto' }}>
          {services.length > 0 && <select aria-label="Add from your services" value="" style={{ width: 'auto', minHeight: 32, fontSize: 13 }} onChange={(e) => { const sv = services.find((x: any) => x.id === e.target.value); if (sv) addDel({ name: sv.name, service_id: sv.id, freq: /month/.test(sv.unit || '') ? 'month' : 'once' }); }}>
            <option value="">+ From services…</option>{services.map((sv: any) => <option key={sv.id} value={sv.id}>{sv.name}</option>)}</select>}
          <button className="btn sm" onClick={() => addDel({})}><Plus />Add deliverable</button></span></h3>
        <p className="small muted">List exactly what this client gets, e.g. 8 Reels per month, 2 shoot days per month, 1 landing page one-time. Content types are counted automatically when published; anything else you tick off on the client page.</p>
        {dels.length > 0 && <div className="dl dlh"><span>What</span><span>Qty</span><span>How often</span><span>Platform</span><span>Counted from</span><span /></div>}
        {dels.map((d, i) => {
          const set = (k: string, v: any) => setDels(dels.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
          return (
            <div key={d.id} className="dl">
              <input aria-label="Deliverable" list="dl-names" placeholder="Reels" value={d.name} onChange={(e) => { const v = e.target.value; const f = FORMATS.find((x) => x.l.toLowerCase() + 's' === v.toLowerCase() || x.l.toLowerCase() === v.toLowerCase()); setDels(dels.map((x, j) => (j === i ? { ...x, name: v, format: x.format || (f ? f.k : '') } : x))); }} />
              <input aria-label="Quantity" type="number" min={0} value={d.qty} onChange={(e) => set('qty', +e.target.value)} />
              <select aria-label="How often" value={d.freq} onChange={(e) => set('freq', e.target.value)}>{FREQS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <select aria-label="Platform" value={d.platform || ''} onChange={(e) => set('platform', e.target.value)}><option value="">—</option>{PLATFORMS.map((p) => <option key={p.k} value={p.k}>{p.l}</option>)}</select>
              <select aria-label="Counted from" value={d.format || ''} onChange={(e) => set('format', e.target.value)}><option value="">Ticked manually</option>{FORMATS.map((f) => <option key={f.k} value={f.k}>Published {f.l.toLowerCase()}s</option>)}</select>
              <button className="btn icon ghost" aria-label="Remove deliverable" onClick={() => setDels(dels.filter((_, j) => j !== i))}><X /></button>
            </div>
          );
        })}
        {!dels.length && <div className="row">{[['Reels', 'reel', 8], ['Posts', 'post', 12], ['Stories', 'story', 15], ['Shoot days', '', 2]].map(([n, f, q]: any) => <button key={n} className="btn sm" onClick={() => addDel({ name: n, format: f, qty: q })}><Plus />{q} {n}</button>)}</div>}
        <datalist id="dl-names">{[...FORMATS.map((f) => f.l + 's'), 'Shoot days', 'Landing page', 'Website pages', 'Ad campaigns', 'Blog articles', 'Monthly report', 'Strategy call'].map((x) => <option key={x} value={x} />)}</datalist>
      </div>
    </Drawer>
  );
}

// ---------- expense ----------
export function ExpenseEditor({ id, preset, close }: { id?: string; preset?: any; close: () => void }) {
  const db = useDb();
  const clients = useClientList();
  const people = useMemberOpts(false);
  const [e, setE, origE] = useRecord('expenses', id, () => ({ date: today(), category: 'Tools & subscriptions', mode: 'UPI', paid: true, ...preset }));
  if (!e) return null;
  const isNew = !id;
  const fs: F[] = [
    { k: 'date', l: 'Date', t: 'date', req: true }, { k: 'amount', l: 'Amount (₹)', t: 'number', req: true },
    { k: 'category', l: 'Category', t: 'select', o: ECATS }, { k: 'payee', l: 'Paid to', req: true },
    { k: 'member_id', l: 'Team member (freelancer payout)', t: 'select', o: people, blank: 'None' },
    { k: 'client_id', l: 'For client', t: 'select', o: clients.map((x: any) => [x.id, x.name]), blank: 'Agency cost' },
    { k: 'gst_amount', l: 'GST included (₹)', t: 'number' }, { k: 'mode', l: 'Mode', t: 'select', o: MODES },
    { k: 'note', l: 'Note', w: 'full' }, { k: 'recurring', l: 'Repeats every month', t: 'check' }, { k: 'paid', l: 'Paid', t: 'check' },
  ];
  const save = async () => {
    const miss = missing(fs, e); if (miss.length) return toastNow('Fill in: ' + miss.join(', '));
    const row = { ...e }; delete row.id; delete row.created_at; delete row.updated_at;
    const saved = isNew ? await db.insert('expenses', row) : await saveChanges(db, 'expenses', id!, origE, row);
    if (saved) close();
  };
  return (
    <Drawer open title={isNew ? 'New expense' : 'Expense'} onClose={close}
      foot={<>{!isNew && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this expense?')) { await db.remove('expenses', id!); close(); } }}><Trash2 />Delete</button>}<button className="btn pri grow" onClick={save}><Check />Save expense</button></>}>
      <Form fields={fs} value={e} onChange={setE} />
    </Drawer>
  );
}
