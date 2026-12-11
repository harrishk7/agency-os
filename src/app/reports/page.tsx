'use client';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Track, Empty } from '@/components/ui';
import { useMemberMap } from '@/components/bits';
import { useApp, useRows } from '@/lib/store';
import { useMoney } from '@/lib/money';
import { makePDF } from '@/lib/pdf';
import { inr, rs, sum, thisMonth, mLabel, localDate, SOURCES, L_STAGES, ECATS } from '@/lib/utils';

export default function Reports() { return <Shell title="Reports"><R /></Shell>; }

function R() {
  const { caps, settings, agency } = useApp();
  const mm = useMemberMap();
  const m = useMoney();
  const { rows: content } = useRows('content');
  const { rows: leads } = useRows('leads');
  const { rows: clients } = useRows('clients', { order: 'name', asc: true });
  const [ym, setYm] = useState(thisMonth());
  if (!caps.reports) return <Empty title="Reports are for managers" />;

  const col = m.collectedIn(ym), sp = m.spentIn(ym), earned = m.earnedIn(ym), gstCol = m.gstIn(ym), pr = earned - sp;
  const month = content.filter((c: any) => (localDate(c.publish_at) || '').startsWith(ym));
  const pub = month.filter((c: any) => c.stage === 'published');
  const doneM = content.filter((c: any) => ['approved', 'published'].includes(c.stage) && (c.done_at || '').startsWith(ym));
  const onTime = doneM.filter((c: any) => !c.hard_date || localDate(c.done_at)! <= c.hard_date);
  const added = leads.filter((l: any) => (l.created_at || '').startsWith(ym));
  const won = leads.filter((l: any) => l.stage === 'won' && (l.updated_at || '').startsWith(ym));
  const lost = leads.filter((l: any) => l.stage === 'lost' && (l.updated_at || '').startsWith(ym));

  const byClient = clients.map((c: any) => {
    const pays = m.payments.filter((p: any) => p.inv.client_id === c.id && (p.date || '').startsWith(ym));
    const rev = sum(pays, (p: any) => p.amount), net = sum(pays, (p: any) => p.net);
    const cost = sum(m.expenses.filter((e: any) => e.client_id === c.id && (e.date || '').startsWith(ym)), (e: any) => e.amount) + sum(content.filter((x: any) => x.client_id === c.id && x.fee_paid && (x.done_at || '').startsWith(ym)), (x: any) => x.fee);
    const its = month.filter((x: any) => x.client_id === c.id);
    return { c, rev, cost, profit: net - cost, planned: its.length, published: its.filter((x: any) => x.stage === 'published').length, revs: its.length ? sum(its, (x: any) => x.revisions) / its.length : 0 };
  }).filter((x) => x.rev || x.cost || x.planned);
  const mxRev = Math.max(1, ...byClient.map((x) => x.rev));
  const src = SOURCES.map((s) => { const ls = leads.filter((l: any) => l.source === s); return { s, n: ls.length, w: ls.filter((l: any) => l.stage === 'won').length, v: sum(ls.filter((l: any) => l.stage === 'won'), (l: any) => l.value) }; }).filter((x) => x.n);
  const editors = Object.values(mm).map((x: any) => {
    const done = doneM.filter((c: any) => c.assignee_id === x.user_id);
    const ot = done.filter((c: any) => !c.hard_date || localDate(c.done_at)! <= c.hard_date);
    return { x, done: done.length, onTime: done.length ? Math.round((ot.length / done.length) * 100) : null, revs: done.length ? (sum(done, (c: any) => c.revisions) / done.length).toFixed(1) : '—', open: content.filter((c: any) => c.assignee_id === x.user_id && !['approved', 'published'].includes(c.stage)).length };
  }).filter((e) => e.done || e.open);

  const founderPDF = () => makePDF({ title: 'Founder report', no: mLabel(ym, true), settings, agencyName: agency.name, sections: [
    ...(caps.money ? [['Money', `Collected ${rs(col)}${gstCol ? ` (incl. GST ${rs(gstCol)})` : ''}\nSpent ${rs(sp)}\nProfit ${rs(pr)}${earned ? ` (${Math.round((pr / earned) * 100)}% margin, excl. GST)` : ''}\nOwed to the agency today ${rs(m.owed)}`] as [string, string],
      ['Expenses by category', ECATS.map((c) => [c, sum(m.expenses.filter((e: any) => e.category === c && (e.date || '').startsWith(ym)), (e: any) => e.amount)] as [string, number]).filter((x) => x[1]).map(([c, v]) => `${c}: ${rs(v)}`).join('\n')] as [string, string]] : []),
    ['Clients', `${clients.filter((c: any) => c.status === 'active').length} active · ${clients.filter((c: any) => (c.start_date || '').startsWith(ym)).length} new this month\n` + byClient.map((x) => `${x.c.name}: ${x.published}/${x.planned} delivered${caps.money ? ', received ' + rs(x.rev) : ''}`).join('\n')],
    ['Sales', `${added.length} leads added · ${won.length} won · ${lost.length} lost${won.length + lost.length ? ` · ${Math.round((won.length / (won.length + lost.length)) * 100)}% win rate` : ''}\n` + L_STAGES.slice(0, 5).map((s) => `${s.l}: ${leads.filter((l: any) => l.stage === s.k).length}`).join(' · ')],
    ['Production', `${pub.length} of ${month.length} planned pieces published · ${doneM.length} finished · ${doneM.length ? Math.round((onTime.length / doneM.length) * 100) : 0}% on time\n` + editors.map((e) => `${e.x.name}: ${e.done} done, ${e.onTime ?? '—'}% on time, ${e.revs} revisions avg`).join('\n')],
  ], file: `Founder report ${ym}` });

  return (
    <>
      <div className="bar"><input type="month" aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ maxWidth: 200 }} /><button className="btn pri grow" onClick={founderPDF}><Download />Founder report PDF</button></div>
      <div className="figs">
        {caps.money && <><div className="fig hero"><div className="l">Collected</div><div className="v">{inr(col)}</div><div className="s">Invoiced {inr(sum(m.invoices.filter((i: any) => (i.issue_date || '').startsWith(ym) && !['Draft', 'Cancelled'].includes(i.state)), (i: any) => i.total))}</div></div>
          <div className="fig"><div className="l">Spent</div><div className="v">{inr(sp)}</div><div className="s">{m.expenses.filter((e: any) => (e.date || '').startsWith(ym)).length} expenses</div></div>
          <div className="fig"><div className="l">Profit</div><div className="v" style={pr < 0 ? { color: 'var(--bad)' } : undefined}>{inr(pr)}</div><div className="s">{earned ? Math.round((pr / earned) * 100) + '% margin · excl. GST' : '—'}</div></div></>}
        <div className="fig"><div className="l">Published</div><div className="v">{pub.length}<span className="muted" style={{ fontSize: 15 }}> / {month.length}</span></div><div className="s">planned this month</div></div>
        <div className="fig"><div className="l">On time</div><div className="v">{doneM.length ? Math.round((onTime.length / doneM.length) * 100) + '%' : '—'}</div><div className="s">{doneM.length} finished</div></div>
      </div>
      <div className="cols">
        <div className="card"><div className="hd"><h2>By client</h2></div><div className="tw"><table className="stack"><thead><tr><th>Client</th>{caps.money && <><th>Received</th><th className="r">Cost</th><th className="r">Profit</th></>}<th className="r">Delivered</th><th className="r">Avg rev</th></tr></thead><tbody>
          {byClient.map((x) => <tr key={x.c.id}><td data-l="Client"><span className="dot" style={{ background: x.c.color, marginRight: 6 }} />{x.c.name}</td>
            {caps.money && <><td data-l="Received" style={{ minWidth: 140 }}><div className="row nw"><Track pct={(x.rev / mxRev) * 100} tone="ink" /><span className="small num">{inr(x.rev)}</span></div></td><td className="r" data-l="Cost">{inr(x.cost)}</td><td className="r" data-l="Profit"><b>{inr(x.profit)}</b></td></>}
            <td className="r" data-l="Delivered">{x.published}/{x.planned}</td><td className="r" data-l="Avg rev">{x.revs.toFixed(1)}</td></tr>)}
          {!byClient.length && <tr><td colSpan={6} className="muted">Nothing for this month yet.</td></tr>}</tbody></table></div></div>
        <div className="col">
          <div className="card"><div className="hd"><h2>Sales</h2></div><div className="bd">
            <div className="stats"><div className="stat"><div className="l">Leads added</div><div className="v">{added.length}</div></div><div className="stat"><div className="l">Won</div><div className="v">{won.length}</div></div><div className="stat"><div className="l">Win rate</div><div className="v">{won.length + lost.length ? Math.round((won.length / (won.length + lost.length)) * 100) + '%' : '—'}</div></div></div>
            {src.length > 0 && <div className="tw" style={{ marginTop: 12 }}><table><thead><tr><th>Source (all time)</th><th className="r">Leads</th><th className="r">Won</th><th className="r">Won / mo</th></tr></thead><tbody>{src.map((x) => <tr key={x.s}><td>{x.s}</td><td className="r">{x.n}</td><td className="r">{x.w}</td><td className="r">{inr(x.v)}</td></tr>)}</tbody></table></div>}
          </div></div>
          <div className="card"><div className="hd"><h2>Team performance</h2></div><div className="tw"><table><thead><tr><th>Person</th><th className="r">Done</th><th className="r">On time</th><th className="r">Avg rev</th><th className="r">Open</th></tr></thead><tbody>
            {editors.map((e) => <tr key={e.x.user_id}><td>{e.x.name}</td><td className="r">{e.done}</td><td className="r">{e.onTime == null ? '—' : e.onTime + '%'}</td><td className="r">{e.revs}</td><td className="r">{e.open}</td></tr>)}
            {!editors.length && <tr><td colSpan={5} className="muted">No finished work this month.</td></tr>}</tbody></table></div></div>
        </div>
      </div>
      <p className="small muted">Owners get this report by email every Monday when “Weekly founder report” is on in Automations.</p>
    </>
  );
}
