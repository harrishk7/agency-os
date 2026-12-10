'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Clock, ExternalLink, AlarmClock, Bell, Trophy, MessageSquare, Receipt, Clapperboard, CheckCheck } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty, Tabs } from '@/components/ui';
import { useApp, useDb, useRows } from '@/lib/store';
import { sb } from '@/lib/supabase';
import { ago, cx } from '@/lib/utils';

export default function Inbox() { return <Shell title="Inbox"><Box /></Shell>; }

const ICON: Record<string, any> = { win: Trophy, paid: Receipt, comment: MessageSquare, mention: MessageSquare, assign: Clapperboard, review: Clapperboard, reminder: AlarmClock, approved: Check, changes: MessageSquare };

function Box() {
  const { profile, agency } = useApp();
  const db = useDb();
  const r = useRouter();
  const me = profile?.id;
  const { rows, reload } = useRows('notifications', { filter: (q) => q.eq('user_id', me), deps: [me] });
  const { rows: rem } = useRows('reminders', { filter: (q) => q.eq('target_id', me).eq('done', false).lte('remind_at', new Date().toISOString()), deps: [me] });
  const [tab, setTab] = useState('primary');
  const [sel, setSel] = useState<any>(null);
  const now = new Date().toISOString();
  const lists = useMemo(() => ({
    primary: rows.filter((n: any) => !n.done && (!n.snooze_until || n.snooze_until <= now)),
    later: rows.filter((n: any) => !n.done && n.snooze_until && n.snooze_until > now),
    done: rows.filter((n: any) => n.done).slice(0, 100),
  }), [rows, now]);
  const list = (lists as any)[tab] as any[];
  const mark = async (n: any, patch: any) => { await sb().from('notifications').update(patch).eq('id', n.id); reload(); };
  const open = async (n: any) => { setSel(n); if (!n.read_at) mark(n, { read_at: new Date().toISOString() }); };
  const snooze = (n: any, ms: number) => { mark(n, { snooze_until: new Date(Date.now() + ms).toISOString(), read_at: n.read_at || new Date().toISOString() }); setSel(null); };
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.getTime() - Date.now(); };
  const allRead = async () => { await sb().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', me).eq('agency_id', agency?.id).is('read_at', null); reload(); };

  return (
    <>
      {rem.length > 0 && <div className="card"><div className="hd"><h2>Reminders due</h2></div><div className="bd"><div className="list">
        {rem.map((x: any) => <div key={x.id} className="li" style={{ cursor: 'default' }}><span className="ib acc"><AlarmClock /></span><span style={{ flex: 1 }}><div className="t">{x.text}</div><div className="m">{new Date(x.remind_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></span>
          {x.link && <button className="btn sm ghost" onClick={() => r.push(x.link)}><ExternalLink />Open</button>}
          <button className="btn sm" onClick={async () => { const d = new Date(Date.now() + 36e5).toISOString(); await db.update('reminders', x.id, { remind_at: d, sent_at: null }, true); }}><Clock />1 hour</button>
          <button className="btn sm pri" onClick={() => db.update('reminders', x.id, { done: true }, true)}><Check />Done</button></div>)}
      </div></div></div>}
      <div className="cols" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <div className="card">
          <div className="pad" style={{ paddingBottom: 0 }}><div className="row"><Tabs value={tab} onChange={(v) => { setTab(v); setSel(null); }} tabs={[['primary', `Inbox (${lists.primary.length})`], ['later', `Later (${lists.later.length})`], ['done', 'Done']]} />
            <button className="btn sm ghost grow" onClick={allRead}><CheckCheck />Mark all read</button></div></div>
          <div className="bd"><div className="list">
            {list.length ? list.map((n: any) => { const I = ICON[n.type] || Bell; return (
              <button key={n.id} className="li" onClick={() => open(n)} style={sel?.id === n.id ? { background: 'var(--surface2)' } : undefined}>
                <span className={cx('ib', n.type === 'win' || n.type === 'paid' ? 'good' : !n.read_at ? 'acc' : '')}><I /></span>
                <span className="ell" style={{ flex: 1 }}><div className="t ell" style={{ fontWeight: n.read_at ? 500 : 700 }}>{n.title}</div><div className="m ell">{n.body || ''}</div></span>
                <span className="e"><span className="tiny muted">{ago(n.created_at)}</span>{!n.read_at && <span className="dot" style={{ background: 'var(--accent)' }} />}</span>
              </button>); }) : <Empty title={tab === 'primary' ? 'Inbox zero' : 'Nothing here'} text="New work, comments, approvals, payments and reminders arrive here." />}
          </div></div>
        </div>
        <div className="card" style={{ position: 'sticky', top: 74 }}>
          {sel ? <div className="pad col">
            <h2>{sel.title}</h2>
            {sel.body && <p style={{ whiteSpace: 'pre-line' }}>{sel.body}</p>}
            <p className="small muted">{new Date(sel.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <div className="row">
              {sel.link && <button className="btn pri" onClick={() => r.push(sel.link)}><ExternalLink />Open</button>}
              {!sel.done && <><button className="btn" onClick={() => snooze(sel, 36e5)}><Clock />Snooze 1h</button><button className="btn" onClick={() => snooze(sel, tomorrow())}><Clock />Tomorrow 10 AM</button>
                <button className="btn" onClick={() => { mark(sel, { done: true }); setSel(null); }}><Check />Done</button></>}
              {sel.done && <button className="btn" onClick={() => { mark(sel, { done: false, snooze_until: null }); setSel(null); }}>Move back to inbox</button>}
            </div>
          </div> : <Empty title="Pick a notification" text="Snooze it, mark it done, or open what it is about." />}
        </div>
      </div>
    </>
  );
}
