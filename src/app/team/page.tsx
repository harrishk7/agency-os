'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, UserPlus, MessageCircle, IndianRupee } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Tabs, Drawer, Empty, Chip, Form, Avatar, Modal, confirmBox } from '@/components/ui';
import { useMemberOpts } from '@/components/editors';
import { useMemberMap, StageChip } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { inr, sum, today, addDays, pd, fdate, fdateY, ROLE_LABEL, UNITS, STAFF, wa, thisMonth, mLabel, cx, localDate } from '@/lib/utils';

export default function Team() { return <Shell><Suspense><TeamInner /></Suspense></Shell>; }

function TeamInner() {
  const { caps } = useApp();
  return caps.staff ? <Staff /> : <Earnings />;
}

function useStats(content: any[]) {
  return (uid: string) => {
    const its = content.filter((c: any) => c.assignee_id === uid);
    const done = its.filter((c: any) => ['approved', 'published'].includes(c.stage));
    const onT = done.filter((c: any) => !c.hard_date || (c.done_at && localDate(c.done_at)! <= c.hard_date));
    const owedItems = done.filter((c: any) => +c.fee > 0 && !c.fee_paid);
    return { active: its.length - done.length, done: done.length, onTime: done.length ? Math.round((onT.length / done.length) * 100) : null, avgRev: done.length ? (sum(done, (c: any) => c.revisions) / done.length).toFixed(1) : '—', owedItems, owed: sum(owedItems, (c: any) => c.fee) };
  };
}

function Staff() {
  const { caps, members, toast, reloadMembers, agency } = useApp();
  const sp = useSearchParams();
  const db = useDb();
  const mm = useMemberMap();
  const people = useMemberOpts();
  const { rows: content } = useRows('content');
  const { rows: events } = useRows('events');
  const { rows: payRows, reload: reloadPay } = useRows('member_pay', { enabled: caps.money }) as any;
  const pay: Record<string, any> = useMemo(() => { const o: Record<string, any> = {}; (payRows || []).forEach((p: any) => (o[p.membership_id] = p)); return o; }, [payRows]);
  const { rows: paid } = useRows('expenses', { filter: (q) => q.not('member_id', 'is', null), order: 'date', enabled: caps.money });
  const [tab, setTab] = useState(sp.get('tab') || 'people');
  const [open, setOpen] = useState<any>(null);
  const [cell, setCell] = useState<any>(null);
  const stats = useStats(content);
  const active = members.filter((m) => m.status === 'active');
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  const workOn = (uid: string, d: string) => [
    ...content.filter((c: any) => c.assignee_id === uid && !['approved', 'published'].includes(c.stage) && (c.hard_date === d || (!c.hard_date && c.soft_date === d))),
    ...events.filter((e: any) => (e.attendees || []).includes(uid) && localDate(e.start_at) === d).map((e: any) => ({ ...e, isEvent: true })),
  ];

  const payOut = async (m: any) => {
    const s = stats(m.user_id); if (!s.owedItems.length) return;
    if (!(await confirmBox(`Mark ${inr(s.owed)} paid to ${m.name}?`, 'Mark paid', `${s.owedItems.length} finished item(s). UPI: ${m.profile?.upi || 'not added'}`))) return;
    await db.insert('expenses', { date: today(), amount: s.owed, category: 'Freelancer', payee: m.name, member_id: m.user_id, mode: 'UPI', paid: true, note: s.owedItems.map((c: any) => c.title).join(', ').slice(0, 300) }, true);
    for (const c of s.owedItems) await db.update('content', c.id, { fee_paid: true }, true);
    await db.notify([m.user_id], { type: 'paid', title: `Payout of ${inr(s.owed)} sent`, body: `For ${s.owedItems.length} item(s)`, link: '/team' });
    toast(`Payout to ${m.name} recorded`, false);
  };

  return (
    <>
      <div className="pagehead"><div><h1>Team</h1><p>{active.length} people{caps.money ? ` · ${inr(sum(active, (m: any) => stats(m.user_id).owed))} owed for finished work` : ''}</p></div>
        {caps.users && <Link className="btn pri grow" href="/settings?tab=users&invite=1"><UserPlus />Invite person</Link>}</div>
      <Tabs value={tab} onChange={setTab} tabs={[['people', 'People'], ['capacity', 'Capacity'], ...(caps.money ? [['payouts', 'Payouts'] as [string, string]] : [])]} />

      {tab === 'people' && (active.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 14 }}>
        {active.map((m) => { const s = stats(m.user_id); return (
          <button key={m.id} className="card pad col" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', gap: 10 }} onClick={() => setOpen({ ...m, rate: pay[m.id]?.rate ?? '', rate_unit: pay[m.id]?.rate_unit ?? '' })}>
            <span className="row nw"><Avatar lg name={m.name} src={m.profile?.avatar_url} /><span className="ell"><b>{m.name}</b><div className="small muted">{m.title || ROLE_LABEL[m.role]}</div></span>
              <Chip tone={m.availability === 'available' ? 'good' : m.availability === 'busy' ? 'warn' : 'mute'}>{m.availability}</Chip></span>
            <span className="small muted ell">{m.profile?.skills || (STAFF.includes(m.role) ? ROLE_LABEL[m.role] : 'Add skills in their profile')}</span>
            <span className="row small"><span>{s.active} active</span><span>{s.done} done</span>{s.onTime != null && <span>{s.onTime}% on time</span>}<span>{s.avgRev} rev avg</span></span>
            <span className="row"><span className="small">{pay[m.id]?.rate && caps.money ? `${inr(pay[m.id].rate)} ${pay[m.id].rate_unit || ''}` : ''}</span>{s.owed > 0 && caps.money && <Chip tone="acc">Owe {inr(s.owed)}</Chip>}</span>
          </button>); })}
      </div> : <div className="card"><Empty title="Just you so far" text="Invite editors, designers and writers so you can assign work and track it." /></div>)}

      {tab === 'capacity' && <div className="card pad col">
        <p className="small muted">Work due per person for the next 7 days (hard deadlines, soft deadlines and shoots). Click a busy cell to hand items to someone with space.</p>
        <div className="heat">
          <div className="hr"><span /> {days.map((d) => <span key={d} className="tiny muted" style={{ textAlign: 'center' }}>{pd(d)!.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}</span>)}</div>
          {active.filter((m) => !['owner'].includes(m.role) || content.some((c: any) => c.assignee_id === m.user_id)).map((m) => (
            <div key={m.id} className="hr"><span className="row nw ell small"><Avatar name={m.name} /><span className="ell">{m.name}</span></span>
              {days.map((d) => { const w = workOn(m.user_id, d); const n = w.length; return <button key={d} className={cx('c', n >= 4 ? 'l3' : n >= 2 ? 'l2' : n >= 1 ? 'l1' : '')} style={{ border: 0, cursor: n ? 'pointer' : 'default' }} onClick={() => n && setCell({ m, d, w })} aria-label={`${m.name} ${fdate(d)}: ${n} items`}>{n || ''}</button>; })}
            </div>))}
        </div>
      </div>}

      {tab === 'payouts' && caps.money && <div className="cols">
        <div className="card"><div className="hd"><h2>Owed for finished work</h2></div><div className="bd"><div className="list">
          {active.map((m) => ({ m, s: stats(m.user_id) })).filter((x) => x.s.owed > 0).map(({ m, s }) => (
            <div key={m.id} className="li" style={{ cursor: 'default' }}><Avatar name={m.name} /><span style={{ flex: 1 }}><div className="t">{m.name}</div><div className="m">{s.owedItems.length} item(s){m.profile?.upi ? ' · UPI ' + m.profile.upi : ' · no UPI saved'}</div></span>
              <b className="num">{inr(s.owed)}</b><button className="btn sm pri" onClick={() => payOut(m)}><Check />Mark paid</button></div>))}
          {!active.some((m) => stats(m.user_id).owed > 0) && <span className="muted small">Nothing owed. Approved or published work with a fee shows here.</span>}
        </div></div></div>
        <div className="card"><div className="hd"><h2>Payout history</h2></div><div className="bd"><div className="list">
          {paid.slice(0, 30).map((e: any) => <div key={e.id} className="li" style={{ cursor: 'default' }}><span className="ib good"><IndianRupee /></span><span style={{ flex: 1 }} className="ell"><div className="t">{mm[e.member_id]?.name || e.payee}</div><div className="m ell">{fdateY(e.date)} · {e.note}</div></span><b className="num">{inr(e.amount)}</b></div>)}
          {!paid.length && <span className="muted small">No payouts yet.</span>}
        </div></div></div>
      </div>}

      <Drawer open={!!open} title={open?.name} onClose={() => setOpen(null)} wide
        foot={open && caps.admin && <button className="btn pri grow" onClick={async () => {
          const { sb } = await import('@/lib/supabase');
          const { error } = await sb().from('memberships').update({ title: open.title, availability: open.availability }).eq('id', open.id);
          if (error) return toast(error.message, true);
          if (caps.money) {
            const { error: pErr } = await sb().from('member_pay').upsert({ membership_id: open.id, agency_id: agency.id, user_id: open.user_id, rate: open.rate === '' || open.rate == null ? null : +open.rate, rate_unit: open.rate_unit || null, updated_at: new Date().toISOString() }, { onConflict: 'membership_id' });
            if (pErr) return toast(pErr.message, true);
            reloadPay?.();
          }
          toast('Saved', false); reloadMembers(); setOpen(null);
        }}><Check />Save</button>}>
        {open && (() => { const s = stats(open.user_id); return <>
          <div className="row"><Avatar lg name={open.name} src={open.profile?.avatar_url} /><div><b>{open.name}</b><div className="small muted">{ROLE_LABEL[open.role]} · {open.profile?.email}{open.profile?.phone ? ' · ' + open.profile.phone : ''}</div></div>
            {open.profile?.phone && <a className="btn sm grow" href={wa(open.profile.phone, `Hi ${open.name.split(' ')[0]}, `)} target="_blank" rel="noopener"><MessageCircle />WhatsApp</a>}</div>
          <div className="stats"><div className="stat"><div className="l">Delivered</div><div className="v">{s.done}</div></div><div className="stat"><div className="l">On time</div><div className="v">{s.onTime == null ? '—' : s.onTime + '%'}</div></div><div className="stat"><div className="l">Avg revisions</div><div className="v">{s.avgRev}</div></div></div>
          {caps.admin && <Form value={open} onChange={setOpen} fields={[{ k: 'title', l: 'Title', ph: 'Senior video editor' }, { k: 'availability', l: 'Availability', t: 'select', o: [['available', 'Available'], ['busy', 'Busy'], ['leave', 'On leave'], ['inactive', 'Inactive']] }, ...(caps.money ? [{ k: 'rate', l: 'Rate (₹)', t: 'number' } as any, { k: 'rate_unit', l: 'Per', t: 'select', o: UNITS }] : [])]} />}
          <div className="sec"><h3>Active work</h3><div className="list">{content.filter((c: any) => c.assignee_id === open.user_id && !['approved', 'published'].includes(c.stage)).map((c: any) => <Link key={c.id} href={'/work/' + c.id} className="li" style={{ textDecoration: 'none' }}><span style={{ flex: 1 }}><div className="t">{c.title}</div><div className="m">Hard {fdate(c.hard_date)}</div></span><StageChip s={c.stage} /></Link>)}</div></div>
          {caps.money && s.owed > 0 && <div className="note acc"><span>Owed {inr(s.owed)} for {s.owedItems.length} item(s)</span><button className="btn sm grow" onClick={() => payOut(open)}>Mark paid</button></div>}
        </>; })()}
      </Drawer>
      <Modal open={!!cell} onClose={() => setCell(null)} wide>
        {cell && <><h2>{cell.m.name} · {fdateY(cell.d)}</h2>
          <div className="list">{cell.w.map((x: any) => x.isEvent ? <div key={x.id} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}><div className="t">{x.title}</div><div className="m">{x.kind}</div></span></div> : (
            <div key={x.id} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}><Link className="t" href={'/work/' + x.id}>{x.title}</Link><div className="m"><StageChip s={x.stage} /></div></span>
              <select aria-label="Reassign" style={{ width: 220 }} value={x.assignee_id || ''} onChange={async (e) => { const to = e.target.value; await db.update('content', x.id, { assignee_id: to }, true); await db.notify([to], { type: 'assign', title: `New work: ${x.title}`, link: '/work/' + x.id }); toast('Reassigned', false); setCell(null); }}>
                {people.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>))}</div>
          <div className="acts"><button className="btn" onClick={() => setCell(null)}>Close</button></div></>}
      </Modal>
    </>
  );
}

function Earnings() {
  const { profile } = useApp();
  const me = profile?.id;
  const { rows: content } = useRows('content', { filter: (q) => q.eq('assignee_id', me), deps: [me] });
  const { rows: paid } = useRows('expenses', { filter: (q) => q.eq('member_id', me), order: 'date', deps: [me] });
  const ym = thisMonth();
  const done = content.filter((c: any) => +c.fee > 0 && ['approved', 'published'].includes(c.stage));
  const owed = done.filter((c: any) => !c.fee_paid);
  return (
    <>
      <div className="pagehead"><div><h1>Earnings</h1><p>{profile?.upi ? 'Payouts go to UPI ' + profile.upi : 'Add your UPI ID in Settings → Profile'}</p></div></div>
      <div className="figs" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
        <div className="fig hero"><div className="l">Waiting for payout</div><div className="v">{inr(sum(owed, (c: any) => c.fee))}</div><div className="s">{owed.length} finished item(s)</div></div>
        <div className="fig"><div className="l">Earned · {mLabel(ym)}</div><div className="v">{inr(sum(done.filter((c: any) => (c.done_at || '').startsWith(ym)), (c: any) => c.fee))}</div><div className="s">approved or published</div></div>
        <div className="fig"><div className="l">Paid · {mLabel(ym)}</div><div className="v">{inr(sum(paid.filter((e: any) => (e.date || '').startsWith(ym)), (e: any) => e.amount))}</div><div className="s">all time {inr(sum(paid, (e: any) => e.amount))}</div></div>
      </div>
      <div className="cols">
        <div className="card"><div className="hd"><h2>Finished, not yet paid</h2></div><div className="bd"><div className="list">{owed.map((c: any) => <Link key={c.id} href={'/work/' + c.id} className="li" style={{ textDecoration: 'none' }}><span style={{ flex: 1 }}><div className="t">{c.title}</div><div className="m">{c.done_at ? 'Done ' + fdate(localDate(c.done_at)) : ''}</div></span><b className="num">{inr(c.fee)}</b></Link>)}{!owed.length && <span className="muted small">All paid up.</span>}</div></div></div>
        <div className="card"><div className="hd"><h2>Payouts received</h2></div><div className="bd"><div className="list">{paid.map((e: any) => <div key={e.id} className="li" style={{ cursor: 'default' }}><span className="ib good"><IndianRupee /></span><span style={{ flex: 1 }} className="ell"><div className="t">{fdateY(e.date)}</div><div className="m ell">{e.note}</div></span><b className="num">{inr(e.amount)}</b></div>)}{!paid.length && <span className="muted small">No payouts yet.</span>}</div></div></div>
      </div>
    </>
  );
}
