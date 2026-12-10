'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Receipt, Phone, Clapperboard, AlarmClock, CircleCheck, Trophy, IndianRupee, Plus } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty, Chip, Track } from '@/components/ui';
import { useEditors } from '@/components/editors';
import { useMemberMap, Person, StageChip, dueOf, isLate } from '@/components/bits';
import { useApp, useRows } from '@/lib/store';
import { useMoney } from '@/lib/money';
import { inr, thisMonth, shiftMonth, mLabel, today, addDays, fdate, sum, L_STAGES, ago, pd, iso, localDate } from '@/lib/utils';

export default function Home() { return <Shell title="Home"><Dash /></Shell>; }

function Dash() {
  const { caps, profile, agency } = useApp();
  const r = useRouter();
  const ed = useEditors();
  const mm = useMemberMap();
  const m = useMoney();
  const { rows: content } = useRows('content');
  const { rows: leads } = useRows('leads', { enabled: caps.leads });
  const { rows: clients } = useRows('clients', { enabled: caps.clients });
  const { rows: events } = useRows('events', { order: 'start_at', asc: true });
  const { rows: reminders } = useRows('reminders', { filter: (q) => q.eq('target_id', profile?.id).eq('done', false), order: 'remind_at', asc: true });
  const { rows: wins } = useRows('notifications', { filter: (q) => q.eq('user_id', profile?.id).in('type', ['win', 'paid', 'approved']), deps: [profile?.id] });

  const t = today(), ym = thisMonth(), pm = shiftMonth(ym, -1);
  if (!caps.staff) return <Empty title="Home is for managers" text="Your work is in My Work."><Link className="btn pri" href="/my-work">Open My Work</Link></Empty>;

  const col = m.collectedIn(ym), sp = m.spentIn(ym), colP = m.collectedIn(pm);
  const retainers = clients.filter((c: any) => c.status === 'active' && c.contract === 'retainer');
  const fu = leads.filter((l: any) => !['won', 'lost'].includes(l.stage) && l.next_date && l.next_date <= addDays(t, 1));
  const approvals = content.filter((c: any) => ['review', 'client_review'].includes(c.stage));
  const late = content.filter(isLate);
  const remDue = reminders.filter((x: any) => localDate(x.remind_at)! <= t);
  const hr = new Date().getHours();
  const hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';

  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i));
  const onDay = (d: string) => [
    ...content.filter((c: any) => localDate(c.publish_at) === d).map((c: any) => ({ k: 'c' + c.id, l: c.title, tone: 'c', go: () => r.push('/work/' + c.id) })),
    ...events.filter((e: any) => localDate(e.start_at) === d).map((e: any) => ({ k: 'e' + e.id, l: e.title, tone: 'e', go: () => ed.open('event', { id: e.id }) })),
  ];

  const health = retainers.map((c: any) => {
    const items = content.filter((x: any) => x.client_id === c.id && (localDate(x.publish_at) || '').startsWith(ym));
    const target = sum(Object.values(c.monthly_target || {}), (v: any) => v) || items.length;
    const done = items.filter((x: any) => x.stage === 'published').length;
    return { c, done, target, planned: items.length };
  }).sort((a, b) => a.done / (a.target || 1) - b.done / (b.target || 1));

  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(ym, i - 5));
  const cash = months.map((x) => [m.collectedIn(x), m.spentIn(x)]);
  const mx = Math.max(1000, ...cash.flat());
  const open = leads.filter((l: any) => !['won', 'lost'].includes(l.stage));
  const load = Object.values(mm).filter((x: any) => x.status === 'active').map((x: any) => ({ x, n: content.filter((c: any) => c.assignee_id === x.user_id && !['approved', 'published'].includes(c.stage)).length })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n);
  const maxLoad = Math.max(1, ...load.map((l) => l.n));

  const needs = [
    ...m.overdue.map((i: any) => ({ k: 'i' + i.id, icon: Receipt, tone: 'bad', t: `${i.client?.name || 'Client'} owes ${inr(i.balance)}`, s: `${i.number} · due ${fdate(i.due_date)}`, chip: <Chip tone="bad">Overdue</Chip>, go: () => r.push('/money/invoice/' + i.id) })),
    ...remDue.map((x: any) => ({ k: 'r' + x.id, icon: AlarmClock, tone: 'acc', t: x.text, s: 'Reminder · ' + new Date(x.remind_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), chip: <Chip tone="acc">Reminder</Chip>, go: () => x.link ? r.push(x.link) : r.push('/inbox') })),
    ...fu.map((l: any) => ({ k: 'l' + l.id, icon: Phone, tone: l.next_date < t ? 'bad' : '', t: 'Follow up ' + l.company, s: l.need || l.source || '', chip: <Chip tone={l.next_date < t ? 'bad' : ''}>{l.next_date < t ? 'Missed ' + fdate(l.next_date) : l.next_date === t ? 'Today' : 'Tomorrow'}</Chip>, go: () => ed.open('lead', { id: l.id }) })),
    ...approvals.slice(0, 6).map((c: any) => ({ k: 'a' + c.id, icon: CircleCheck, tone: '', t: `${c.title} is waiting for approval`, s: (m.cmap[c.client_id]?.name || '') + ' · ' + (mm[c.assignee_id]?.name || ''), chip: <StageChip s={c.stage} />, go: () => r.push('/work/' + c.id) })),
    ...late.slice(0, 6).map((c: any) => ({ k: 'x' + c.id, icon: Clapperboard, tone: 'bad', t: c.title, s: (m.cmap[c.client_id]?.name || '') + ' · ' + (mm[c.assignee_id]?.name || 'Unassigned'), chip: <Chip tone="bad">Late · {fdate(dueOf(c))}</Chip>, go: () => r.push('/work/' + c.id) })),
  ];

  return (
    <>
      <div className="pagehead">
        <div><h1>{hi}, {profile?.full_name?.split(' ')[0]}</h1><p>{caps.money ? `${inr(col)} collected in ${mLabel(ym, true)} · ${inr(m.owed)} still owed to ${agency?.name}` : `${content.filter((c: any) => !['published'].includes(c.stage)).length} pieces in production`}</p></div>
      </div>
      {caps.money && (
        <div className="figs">
          <div className="fig hero"><div className="l">Collected this month</div><div className="v">{inr(col)}</div><div className="s">{colP ? (col >= colP ? 'Up ' : 'Down ') + inr(Math.abs(col - colP)) + ' on ' + mLabel(pm) : 'Nothing collected last month'}</div></div>
          <div className="fig"><div className="l">Owed to you</div><div className="v">{inr(m.owed)}</div><div className="s">{m.overdue.length ? <span style={{ color: 'var(--bad)', fontWeight: 600 }}>{m.overdue.length} overdue · {inr(sum(m.overdue, (i: any) => i.balance))}</span> : 'Nothing overdue'}</div></div>
          <div className="fig"><div className="l">Spent this month</div><div className="v">{inr(sp)}</div><div className="s">Freelancers {inr(sum(m.expenses.filter((e: any) => (e.date || '').startsWith(ym) && e.category === 'Freelancer'), (e: any) => e.amount))}</div></div>
          <div className="fig"><div className="l">Profit this month</div><div className="v" style={col - sp < 0 ? { color: 'var(--bad)' } : undefined}>{inr(col - sp)}</div><div className="s">{col ? Math.round(((col - sp) / col) * 100) + '% margin' : 'Shows once paid'}</div></div>
          <div className="fig"><div className="l">Retainers</div><div className="v">{inr(sum(retainers, (c: any) => c.retainer))}</div><div className="s">{retainers.length} active clients a month</div></div>
        </div>
      )}
      <div className="cols">
        <div className="card"><div className="hd"><h2>Needs you today</h2><span className="muted small">{needs.length} item{needs.length === 1 ? '' : 's'}</span></div>
          <div className="bd"><div className="list">
            {needs.length ? needs.map((n) => (
              <button key={n.k} className="li" onClick={n.go}><span className={'ib ' + n.tone}><n.icon /></span><span className="ell"><div className="t ell">{n.t}</div><div className="m ell">{n.s}</div></span><span className="e">{n.chip}</span></button>
            )) : <Empty title="All clear" text="No overdue invoices, follow-ups, approvals or late work right now." />}
          </div></div>
        </div>
        <div className="col">
          <div className="card"><div className="hd"><h2>Next 7 days</h2><Link className="btn sm ghost" href="/calendar">Calendar</Link></div>
            <div className="bd"><div className="list">{week.map((d) => { const its = onDay(d); return (
              <div key={d} className="li" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <span className="ib" style={d === t ? { background: 'var(--accent)', color: '#fff' } : undefined}><b style={{ fontSize: 13 }}>{pd(d)!.getDate()}</b></span>
                <span style={{ display: 'grid', gap: 3, flex: 1 }}><span className="small muted">{pd(d)!.toLocaleDateString('en-IN', { weekday: 'long' })}</span>
                  {its.length ? its.slice(0, 3).map((x) => <button key={x.k} className="ev" style={{ ['--c' as any]: x.tone === 'e' ? 'var(--info)' : 'var(--accent)' }} onClick={x.go}><span>{x.l}</span></button>) : <span className="small" style={{ color: 'var(--faint)' }}>Nothing scheduled</span>}
                  {its.length > 3 && <span className="small muted">+{its.length - 3} more</span>}</span>
              </div>); })}</div></div>
          </div>
        </div>
      </div>
      <div className="cols3">
        <div className="card"><div className="hd"><h2>Retainer health · {mLabel(ym)}</h2></div><div className="bd">
          {health.length ? health.map(({ c, done, target, planned }) => {
            const pct = target ? (done / target) * 100 : 0; const day = new Date().getDate() / 30;
            const tone = pct / 100 >= day - 0.1 ? 'good' : pct / 100 >= day - 0.35 ? 'warn' : 'bad';
            return <Link key={c.id} href={'/clients/' + c.id} className="hbar" style={{ textDecoration: 'none' }}><span className="ell"><span className="dot" style={{ background: c.color, marginRight: 6 }} />{c.name}</span><Track pct={pct} tone={tone} /><span className="num small">{done}/{target || planned}</span></Link>;
          }) : <span className="muted small">Add retainer clients with monthly deliverables to see delivery health.</span>}
        </div></div>
        <div className="card"><div className="hd"><h2>{caps.money ? 'Cash, last 6 months' : 'Pipeline'}</h2></div><div className="bd">
          {caps.money ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 8, alignItems: 'end', height: 170 }}>
            {cash.map(([a, b], i) => <div key={i} style={{ display: 'grid', gap: 4, justifyItems: 'center', height: '100%', alignContent: 'end' }}>
              <div style={{ display: 'flex', gap: 3, alignItems: 'end', height: 140 }} title={`${mLabel(months[i])}: collected ${inr(a)}, spent ${inr(b)}`}>
                <i style={{ width: 12, height: Math.max(2, (a / mx) * 140), background: 'var(--ink)', borderRadius: 4, display: 'block' }} />
                <i style={{ width: 12, height: Math.max(2, (b / mx) * 140), background: 'var(--accent)', borderRadius: 4, display: 'block' }} />
              </div><span className="tiny muted" style={{ fontWeight: i === 5 ? 700 : 400 }}>{mLabel(months[i])}</span></div>)}
          </div> : null}
          {caps.money && <div className="row small muted" style={{ marginTop: 8 }}><span><span className="dot" style={{ background: 'var(--ink)' }} /> Collected</span><span><span className="dot" style={{ background: 'var(--accent)' }} /> Spent</span></div>}
          <div style={{ marginTop: caps.money ? 14 : 0 }}>{L_STAGES.slice(0, 5).map((s) => { const ls = open.filter((l: any) => l.stage === s.k); return <div key={s.k} className="hbar"><span>{s.l}</span><Track pct={(ls.length / Math.max(1, open.length)) * 100} tone="ink" /><span className="num small">{ls.length} · {inr(sum(ls, (l: any) => l.value))}</span></div>; })}</div>
        </div></div>
        <div className="col">
          <div className="card"><div className="hd"><h2>Team load</h2><Link className="btn sm ghost" href="/team?tab=capacity">Capacity</Link></div><div className="bd">
            {load.length ? load.slice(0, 7).map(({ x, n }) => <div key={x.user_id} className="hbar"><span className="row nw ell"><Person id={x.user_id} map={mm} /><span className="ell">{x.name}</span></span><Track pct={(n / maxLoad) * 100} tone={n >= 6 ? 'bad' : n >= 4 ? 'warn' : 'good'} /><span className="num small">{n}</span></div>) : <span className="muted small">No open work assigned.</span>}
          </div></div>
          <div className="card"><div className="hd"><h2>Wins</h2></div><div className="bd"><div className="list">
            {wins.length ? wins.slice(0, 5).map((w: any) => <Link key={w.id} href={w.link || '/inbox'} className="li" style={{ textDecoration: 'none' }}><span className="ib good">{w.type === 'paid' ? <IndianRupee /> : <Trophy />}</span><span className="ell"><div className="t ell">{w.title}</div><div className="m">{ago(w.created_at)}</div></span></Link>)
              : <span className="muted small">Deals won, invoices paid and client approvals show up here.</span>}
          </div></div></div>
        </div>
      </div>
      {!clients.length && !content.length && (
        <div className="card"><Empty title="Your workspace is empty" text="Add your letterhead in Settings, then add a client and invite your team.">
          <div className="row" style={{ justifyContent: 'center' }}><Link className="btn" href="/settings">Settings</Link><button className="btn pri" onClick={() => ed.open('client')}><Plus />Add a client</button></div></Empty></div>
      )}
    </>
  );
}
