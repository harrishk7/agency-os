'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Play, Send, ExternalLink, AlarmClock, Plus, Check, CheckSquare } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty, Chip, Tabs } from '@/components/ui';
import { useEditors, useClientList } from '@/components/editors';
import { StageChip, DueChip, FormatIcon, dueOf, isLate } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { inr, today, addDays, fdate, sum, thisMonth, mLabel, fmtLabel, localDate } from '@/lib/utils';

export default function MyWork() { return <Shell title="My Work"><Mine /></Shell>; }

function Mine() {
  const { profile, settings } = useApp();
  const db = useDb();
  const ed = useEditors();
  const clients = useClientList();
  const cmap = useMemo(() => Object.fromEntries(clients.map((c: any) => [c.id, c])), [clients]);
  const me = profile?.id;
  const { rows: content } = useRows('content', { filter: (q) => q.eq('assignee_id', me), deps: [me] });
  const { rows: tasks } = useRows('tasks', { filter: (q) => q.eq('assignee_id', me).neq('status', 'done'), order: 'due_date', asc: true, deps: [me] });
  const { rows: rem } = useRows('reminders', { filter: (q) => q.eq('target_id', me).eq('done', false), order: 'remind_at', asc: true, deps: [me] });
  const { rows: paid } = useRows('expenses', { filter: (q) => q.eq('member_id', me), order: 'date', deps: [me] });
  const { rows: notes } = useRows('notifications', { filter: (q) => q.eq('user_id', me).eq('done', false).in('type', ['comment', 'mention', 'changes']), deps: [me] });
  const [tab, setTab] = useState('today');
  const t = today(), wk = addDays(t, 7), ym = thisMonth();

  const open = content.filter((c: any) => !['approved', 'published'].includes(c.stage));
  const groups: Record<string, any[]> = {
    today: open.filter((c: any) => { const d = dueOf(c) || c.soft_date; return d && d <= t; }),
    overdue: open.filter(isLate),
    upcoming: open.filter((c: any) => { const d = dueOf(c); return !d || d > t; }),
    waiting: open.filter((c: any) => ['revisions'].includes(c.stage) || notes.some((n: any) => n.link?.includes(c.id))),
    done: content.filter((c: any) => ['approved', 'published', 'review', 'client_review'].includes(c.stage)).slice(0, 40),
  };
  const owed = content.filter((c: any) => +c.fee > 0 && !c.fee_paid && ['approved', 'published'].includes(c.stage));
  const paidMonth = sum(paid.filter((e: any) => (e.date || '').startsWith(ym)), (e: any) => e.amount);
  const earnedMonth = sum(content.filter((c: any) => +c.fee > 0 && ['approved', 'published'].includes(c.stage) && (c.done_at || '').startsWith(ym)), (c: any) => c.fee);

  const move = async (c: any, stage: string) => {
    const saved = await db.update('content', c.id, { stage }, true);
    if (!saved) return;
    if (stage === 'review') {
      await db.notify([c.reviewer_id, c.created_by], { type: 'review', title: `Ready for review: ${c.title}`, body: `${profile?.full_name} marked it ready`, link: '/work/' + c.id });
      db.log('ready', 'content', c.id, c.title);
    }
  };
  const list = groups[tab] || [];

  return (
    <>
      <div className="pagehead"><div><h1>Hi {profile?.full_name?.split(' ')[0]}</h1>
        <p>{groups.upcoming.filter((c: any) => { const d = dueOf(c); return d && d <= wk; }).length + groups.today.length} due this week{groups.overdue.length ? ` · ${groups.overdue.length} overdue` : ''} · {inr(earnedMonth)} earned in {mLabel(ym, true)}</p></div>
        <div className="row grow"><button className="btn" onClick={() => ed.open('reminder')}><AlarmClock />Reminder</button><button className="btn pri" onClick={() => ed.open('task')}><Plus />Task</button></div>
      </div>
      <div className="cols">
        <div className="card">
          <div className="pad" style={{ paddingBottom: 0 }}><Tabs value={tab} onChange={setTab} tabs={[['today', `Today (${groups.today.length})`], ['overdue', `Overdue (${groups.overdue.length})`], ['upcoming', `Upcoming (${groups.upcoming.length})`], ['waiting', `Feedback (${groups.waiting.length})`], ['done', 'Sent / done']]} /></div>
          <div className="bd"><div className="list">
            {list.length ? list.map((c: any) => (
              <div key={c.id} className="li" style={{ cursor: 'default', flexWrap: 'wrap' }}>
                <span className="ib" style={{ background: (cmap[c.client_id]?.color || '#ccc') + '22', color: cmap[c.client_id]?.color }}><FormatIcon f={c.format} /></span>
                <span style={{ flex: 1, minWidth: 180 }}><Link href={'/work/' + c.id} className="t" style={{ textDecoration: 'none' }}>{c.title}</Link>
                  <div className="m">{cmap[c.client_id]?.name || 'Client'} · {fmtLabel(c.format)}{c.soft_date ? ` · soft ${fdate(c.soft_date)}` : ''}{c.hard_date ? ` · hard ${fdate(c.hard_date)}` : ''}</div></span>
                <span className="row">
                  <StageChip s={c.stage} /><DueChip c={c} />
                  {['idea', 'script', 'shoot'].includes(c.stage) && <button className="btn sm" onClick={() => move(c, 'editing')}><Play />Start</button>}
                  {['editing', 'revisions'].includes(c.stage) && <button className="btn sm pri" onClick={() => move(c, 'review')}><Send />Ready for review</button>}
                  <Link className="btn sm ghost" href={'/work/' + c.id}><ExternalLink />Open</Link>
                </span>
              </div>
            )) : <Empty title={tab === 'overdue' ? 'Nothing overdue' : 'Nothing here'} text={tab === 'today' ? 'No deadlines today. Check Upcoming.' : 'New work shows here when it is assigned to you.'} />}
          </div></div>
        </div>
        <div className="col">
          <div className="card"><div className="hd"><h2>My tasks</h2><Link className="btn sm ghost" href="/tasks">All</Link></div><div className="bd"><div className="list">
            {tasks.length ? tasks.slice(0, 6).map((x: any) => (
              <div key={x.id} className="li" style={{ cursor: 'default' }}>
                <button className="btn sm icon" aria-label="Mark done" onClick={() => db.update('tasks', x.id, { status: 'done', done_at: new Date().toISOString() }, true)}><Check /></button>
                <button className="ell" style={{ all: 'unset', cursor: 'pointer', flex: 1 }} onClick={() => ed.open('task', { id: x.id })}><div className="t ell">{x.title}</div><div className="m">{x.due_date ? 'Due ' + fdate(x.due_date) : 'No date'}</div></button>
                {x.due_date && x.due_date < t && <Chip tone="bad">Late</Chip>}
              </div>)) : <span className="muted small"><CheckSquare style={{ verticalAlign: -4 }} /> No open tasks.</span>}
          </div></div></div>
          <div className="card"><div className="hd"><h2>My reminders</h2><button className="btn sm ghost" onClick={() => ed.open('reminder')}><Plus />Add</button></div><div className="bd"><div className="list">
            {rem.length ? rem.slice(0, 6).map((x: any) => (
              <div key={x.id} className="li" style={{ cursor: 'default' }}><span className="ib acc"><AlarmClock /></span>
                <span className="ell" style={{ flex: 1 }}><div className="t ell">{x.text}</div><div className="m">{new Date(x.remind_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></span>
                <button className="btn sm" onClick={() => db.update('reminders', x.id, { done: true }, true)}>Done</button></div>)) : <span className="muted small">Nothing scheduled.</span>}
          </div></div></div>
          <div className="card"><div className="hd"><h2>Earnings</h2><Link className="btn sm ghost" href="/team">Details</Link></div><div className="bd">
            <div className="stats">
              <div className="stat"><div className="l">Earned · {mLabel(ym)}</div><div className="v">{inr(earnedMonth)}</div></div>
              <div className="stat"><div className="l">Waiting for payout</div><div className="v">{inr(sum(owed, (c: any) => c.fee))}</div></div>
              <div className="stat"><div className="l">Paid · {mLabel(ym)}</div><div className="v">{inr(paidMonth)}</div></div>
            </div>
            {!profile?.upi && <p className="small muted" style={{ marginTop: 10 }}>Add your UPI ID in <Link href="/settings">Settings → Profile</Link> so payouts reach you.</p>}
          </div></div>
        </div>
      </div>
    </>
  );
}
