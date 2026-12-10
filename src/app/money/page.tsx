'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Download, MessageCircle, Repeat, Receipt } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Tabs, Empty, Chip } from '@/components/ui';
import { useEditors } from '@/components/editors';
import { useApp, useDb, useRows } from '@/lib/store';
import { useMoney, nextInvoiceNo } from '@/lib/money';
import { makePDF } from '@/lib/pdf';
import { inr, rs, sum, thisMonth, shiftMonth, mLabel, fdate, fdateY, today, addDays, daysBetween, ECATS, wa } from '@/lib/utils';

export default function Money() { return <Shell title="Money"><Suspense><M /></Suspense></Shell>; }

const tone = (s: string) => (s === 'Paid' ? 'good' : s === 'Overdue' ? 'bad' : s === 'Part paid' ? 'warn' : s === 'Sent' ? 'info' : 'mute');

function M() {
  const { caps, settings, agency, toast } = useApp();
  const r = useRouter();
  const sp = useSearchParams();
  const ed = useEditors();
  const db = useDb();
  const m = useMoney();
  const { rows: clients } = useRows('clients', { order: 'name', asc: true });
  const [tab, setTab] = useState(sp.get('tab') || 'invoices');
  const [fs, setFs] = useState('');
  const [ym, setYm] = useState(thisMonth());
  if (!caps.money) return <Empty title="Money is for owners and admins" />;

  const ymNow = thisMonth();
  const retainerDue = clients.filter((c: any) => c.status === 'active' && c.contract === 'retainer' && +c.retainer > 0 && !m.invoices.some((i: any) => i.client_id === c.id && i.type === 'Retainer' && i.period === ymNow && i.status !== 'cancelled'));
  const recurringDue = m.expenses.filter((e: any) => e.recurring && (e.date || '').startsWith(shiftMonth(ymNow, -1)) && !m.expenses.some((x: any) => x.recurring && x.payee === e.payee && x.category === e.category && (x.date || '').startsWith(ymNow)));

  const genRetainers = async () => {
    let list = [...m.invoices];
    for (const c of retainerDue) {
      const number = nextInvoiceNo(list, settings.inv_prefix);
      const inv = await db.insert('invoices', { client_id: c.id, number, type: 'Retainer', period: ymNow, issue_date: today(), due_date: addDays(today(), +settings.pay_days || 7), status: 'draft', lines: [{ desc: `Monthly retainer · ${mLabel(ymNow, true)}`, qty: 1, rate: +c.retainer, gst: 18, sac: '998361' }], notes: settings.inv_notes }, true);
      if (inv) list = [...list, inv];
    }
    toast(`${retainerDue.length} retainer draft(s) created. Review and issue them.`, false); setFs('Draft');
  };
  const genRecurring = async () => {
    for (const e of recurringDue) { const row = { ...e }; delete row.id; delete row.created_at; delete row.updated_at; row.date = ymNow + '-' + e.date.slice(8); if (row.date > today()) row.date = today(); await db.insert('expenses', row, true); }
    toast(`${recurringDue.length} monthly expense(s) added`, false);
  };
  const csv = (name: string, rows: (string | number)[][]) => {
    const q = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const blob = new Blob([rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  };

  const tabs: [string, string][] = [['invoices', 'Invoices'], ['payments', 'Payments'], ['expenses', 'Expenses'], ['owed', 'Who owes you'], ['gst', 'GST summary']];
  return (
    <>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'invoices' && <>
        <div className="bar">
          <select aria-label="Status" value={fs} onChange={(e) => setFs(e.target.value)}><option value="">All invoices</option>{['Draft', 'Sent', 'Part paid', 'Overdue', 'Paid', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
          <span className="muted small">{inr(m.owed)} to collect · {inr(m.collectedIn(ymNow))} collected in {mLabel(ymNow, true)}</span>
          <div className="row grow"><button className="btn" onClick={() => csv(`invoices-${today()}.csv`, [['Invoice', 'Client', 'Date', 'Due', 'Type', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Received', 'Balance', 'Status'], ...m.invoices.map((i: any) => [i.number, i.client?.name, i.issue_date, i.due_date, i.type, i.taxable.toFixed(2), i.cg.toFixed(2), i.sg.toFixed(2), i.ig.toFixed(2), i.total.toFixed(2), i.paid.toFixed(2), i.balance.toFixed(2), i.state])])}><Download />CSV</button>
            <Link className="btn pri" href="/money/invoice/new"><Plus />New invoice</Link></div>
        </div>
        {retainerDue.length > 0 && <div className="note acc"><Repeat /><span>{retainerDue.length} retainer invoice(s) not raised for {mLabel(ymNow, true)}: {retainerDue.map((c: any) => c.name).join(', ')}</span><button className="btn sm grow" onClick={genRetainers}>Create drafts</button></div>}
        {m.invoices.length ? <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Invoice</th><th>Client</th><th>Date</th><th>Due</th><th className="r">Total</th><th className="r">Balance</th><th>Status</th><th /></tr></thead><tbody>
          {m.invoices.filter((i: any) => !fs || i.state === fs).sort((a: any, b: any) => (b.issue_date || '').localeCompare(a.issue_date || '') || (b.number || '').localeCompare(a.number || '')).map((i: any) => {
            const ph = i.client?.contacts?.[0]?.phone;
            return <tr key={i.id} className="link" onClick={() => r.push('/money/invoice/' + i.id)}>
              <td data-l="Invoice"><b className="num">{i.number}</b><div className="small muted">{i.type}{i.period ? ' · ' + mLabel(i.period) : ''}</div></td><td data-l="Client">{i.client?.name || '—'}</td>
              <td data-l="Date">{fdate(i.issue_date)}</td><td data-l="Due">{fdate(i.due_date)}</td><td className="r" data-l="Total">{inr(i.total)}</td><td className="r" data-l="Balance">{['Draft', 'Cancelled'].includes(i.state) ? '—' : inr(i.balance)}</td>
              <td data-l="Status"><Chip tone={tone(i.state)}>{i.state}</Chip></td>
              <td className="r" onClick={(e) => e.stopPropagation()}>{i.balance > 0 && ph && <a className="btn sm" href={wa(ph, `Hi ${i.client?.contacts?.[0]?.name || ''}, a gentle reminder that invoice ${i.number} for ${inr(i.balance)} is due on ${fdateY(i.due_date)}.${settings.upi ? ' UPI: ' + settings.upi + '.' : ''} Thank you! – ${agency.name}`)} target="_blank" rel="noopener"><MessageCircle />Remind</a>}</td></tr>; })}
        </tbody></table></div></div> : <div className="card"><Empty title="No invoices yet" text="GST-ready invoices with automatic numbering, part payments, TDS and WhatsApp reminders."><Link className="btn pri" href="/money/invoice/new"><Plus />New invoice</Link></Empty></div>}
      </>}

      {tab === 'payments' && <>
        <div className="bar"><span className="muted small">{inr(m.collectedIn(ymNow))} received in {mLabel(ymNow, true)}</span></div>
        <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Date</th><th>Client</th><th>Invoice</th><th>Mode</th><th className="r">Amount</th><th className="r">TDS</th></tr></thead><tbody>
          {m.payments.sort((a: any, b: any) => (b.date || '').localeCompare(a.date || '')).map((p: any, i: number) => <tr key={i} className="link" onClick={() => r.push('/money/invoice/' + p.inv.id)}><td data-l="Date">{fdateY(p.date)}</td><td data-l="Client">{p.inv.client?.name}</td><td data-l="Invoice" className="num">{p.inv.number}</td><td data-l="Mode">{p.mode}</td><td className="r" data-l="Amount"><b>{inr(p.amount)}</b></td><td className="r" data-l="TDS">{+p.tds ? inr(p.tds) : ''}</td></tr>)}
          {!m.payments.length && <tr><td colSpan={6} className="muted">Payments are recorded on each invoice.</td></tr>}</tbody></table></div></div>
      </>}

      {tab === 'expenses' && (() => { const es = m.expenses.slice().sort((a: any, b: any) => (b.date || '').localeCompare(a.date || '')); const byCat = ECATS.map((c) => [c, sum(es.filter((e: any) => e.category === c && (e.date || '').startsWith(ymNow)), (e: any) => e.amount)] as [string, number]).filter((x) => x[1]); const mx = Math.max(1, ...byCat.map((x) => x[1]));
        return <>
          <div className="bar"><span className="muted small">{inr(m.spentIn(ymNow))} spent in {mLabel(ymNow, true)}</span><button className="btn pri grow" onClick={() => ed.open('expense')}><Plus />Add expense</button></div>
          {recurringDue.length > 0 && <div className="note acc"><Repeat /><span>{recurringDue.length} monthly expense(s) from last month not logged yet: {recurringDue.map((e: any) => e.payee).join(', ')}</span><button className="btn sm grow" onClick={genRecurring}>Add for this month</button></div>}
          {byCat.length > 0 && <div className="card"><div className="hd"><h2>This month by category</h2></div><div className="bd">{byCat.map(([c, v]) => <div key={c} className="hbar"><span>{c}</span><span className="track"><i style={{ width: (v / mx) * 100 + '%' }} /></span><span className="num">{inr(v)}</span></div>)}</div></div>}
          <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Date</th><th>Paid to</th><th>Category</th><th>For</th><th className="r">Amount</th></tr></thead><tbody>
            {es.map((e: any) => <tr key={e.id} className="link" onClick={() => ed.open('expense', { id: e.id })}><td data-l="Date">{fdateY(e.date)}</td><td data-l="Paid to"><b>{e.payee}</b>{e.recurring && <> <Chip tone="mute">Monthly</Chip></>}{e.paid === false && <> <Chip tone="warn">Unpaid</Chip></>}</td><td data-l="Category">{e.category}</td><td data-l="For">{e.client_id ? m.cmap[e.client_id]?.name : <span className="muted">Agency</span>}</td><td className="r" data-l="Amount">{inr(e.amount)}</td></tr>)}
            {!es.length && <tr><td colSpan={5} className="muted">Log freelancer payouts, tools, ad spend and travel to see real profit.</td></tr>}</tbody></table></div></div>
        </>; })()}

      {tab === 'owed' && (() => {
        const age = (i: any) => Math.max(0, daysBetween(i.due_date || i.issue_date, today()));
        const bk: [string, (i: any) => boolean][] = [['Not yet due', (i) => !i.due_date || i.due_date >= today()], ['1–30 days late', (i) => i.due_date < today() && age(i) <= 30], ['31–60 days late', (i) => age(i) > 30 && age(i) <= 60], ['60+ days late', (i) => age(i) > 60]];
        const byC: Record<string, any[]> = {}; m.open.forEach((i: any) => (byC[i.client_id] = byC[i.client_id] || []).push(i));
        return <>
          <div className="figs" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>{bk.map(([l, fn], n) => { const v = sum(m.open.filter(fn), (i: any) => i.balance); return <div key={l} className="fig"><div className="l">{l}</div><div className="v" style={n > 1 && v ? { color: 'var(--bad)' } : undefined}>{inr(v)}</div><div className="s">{m.open.filter(fn).length} invoice(s)</div></div>; })}</div>
          {m.open.length ? <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Client</th><th>Invoices</th><th>Oldest due</th><th className="r">Owes</th><th /></tr></thead><tbody>
            {Object.entries(byC).sort((a, b) => sum(b[1], (i: any) => i.balance) - sum(a[1], (i: any) => i.balance)).map(([cid, is]) => { const c = m.cmap[cid] || {}; const pc = (c.contacts || [])[0] || {}; const tot = sum(is, (i: any) => i.balance); const old = is.map((i: any) => i.due_date || i.issue_date).sort()[0];
              return <tr key={cid}><td data-l="Client"><Link href={'/clients/' + cid}><b>{c.name || '—'}</b></Link></td><td data-l="Invoices" className="num">{is.map((i: any) => i.number).join(', ')}</td><td data-l="Oldest">{fdate(old)}{old < today() && <> <Chip tone="bad">{age({ due_date: old })}d late</Chip></>}</td><td className="r" data-l="Owes"><b>{inr(tot)}</b></td>
                <td className="r">{pc.phone && <a className="btn sm" target="_blank" rel="noopener" href={wa(pc.phone, `Hi ${pc.name || ''}, a gentle reminder that ${inr(tot)} is pending against ${is.map((i: any) => i.number).join(', ')}.${settings.upi ? ' UPI: ' + settings.upi + '.' : ''} Thank you! – ${agency.name}`)}><MessageCircle />Remind</a>}</td></tr>; })}
          </tbody></table></div></div> : <div className="note good">Nobody owes you anything right now.</div>}
        </>; })()}

      {tab === 'gst' && (() => {
        const inv = m.invoices.filter((i: any) => (i.issue_date || '').startsWith(ym) && !['Draft', 'Cancelled'].includes(i.state));
        const out = { taxable: sum(inv, (i: any) => i.taxable), cg: sum(inv, (i: any) => i.cg), sg: sum(inv, (i: any) => i.sg), ig: sum(inv, (i: any) => i.ig) };
        const input = sum(m.expenses.filter((e: any) => (e.date || '').startsWith(ym)), (e: any) => e.gst_amount);
        const net = out.cg + out.sg + out.ig - input;
        return <>
          <div className="bar"><input type="month" aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ maxWidth: 200 }} />
            <div className="row grow"><button className="btn" onClick={() => csv(`gst-${ym}.csv`, [['Invoice', 'Date', 'Client', 'GSTIN', 'Place of supply', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'], ...inv.map((i: any) => [i.number, i.issue_date, i.client?.legal_name || i.client?.name, i.client?.gstin || '', i.client?.state || '', i.taxable.toFixed(2), i.cg.toFixed(2), i.sg.toFixed(2), i.ig.toFixed(2), i.total.toFixed(2)])])}><Download />Sales register CSV</button>
              <button className="btn" onClick={() => makePDF({ title: 'GST summary', no: mLabel(ym, true), settings, agencyName: agency.name, table: { head: ['Item', 'Amount'], align: ['l', 'r'], widths: [350, 165], rows: [['Taxable value of sales', rs(out.taxable)], ['CGST collected', rs(out.cg)], ['SGST collected', rs(out.sg)], ['IGST collected', rs(out.ig)], ['GST paid on expenses (input)', rs(input)], ['Net GST (before adjustments)', rs(net)]] }, sections: [['Note', 'Prepared from invoices and expenses recorded in Agency OS. Your CA should confirm input credit eligibility before filing.']], file: `GST ${ym}` })}><Receipt />PDF for your CA</button></div></div>
          {!settings.gst && <div className="note warn">GST is switched off in Settings, so invoices carry no tax lines. Switch it on once you're registered.</div>}
          <div className="figs" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
            <div className="fig"><div className="l">Taxable sales</div><div className="v">{inr(out.taxable)}</div><div className="s">{inv.length} invoice(s)</div></div>
            <div className="fig"><div className="l">GST collected</div><div className="v">{inr(out.cg + out.sg + out.ig)}</div><div className="s">CGST {inr(out.cg)} · SGST {inr(out.sg)} · IGST {inr(out.ig)}</div></div>
            <div className="fig"><div className="l">GST on expenses</div><div className="v">{inr(input)}</div><div className="s">from expenses with GST</div></div>
            <div className="fig hero"><div className="l">Net GST</div><div className="v">{inr(net)}</div><div className="s">before adjustments</div></div>
          </div>
          <p className="small muted">A working summary for your CA, not a filing. Confirm input credit eligibility with them.</p>
        </>; })()}
    </>
  );
}
