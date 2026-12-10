'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, X, Save, Send, Download, MessageCircle, IndianRupee, Ban, Trash2, Lock } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Modal, Chip, Form, confirmBox, Empty } from '@/components/ui';
import { celebrate } from '@/components/editors';
import { useApp, useDb, useRows } from '@/lib/store';
import { useMoney, nextInvoiceNo } from '@/lib/money';
import { sb } from '@/lib/supabase';
import { makePDF } from '@/lib/pdf';
import { calc, invState, paidOf, inr, rs, words, today, addDays, fdateY, mLabel, thisMonth, ITYPES, MODES, wa, cx } from '@/lib/utils';

const r2 = (n: any) => '₹' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InvoicePage() { return <Shell title="Invoice"><Suspense><Inv /></Suspense></Shell>; }

function Inv() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const r = useRouter();
  const { caps, settings, agency, toast, members } = useApp();
  const db = useDb();
  const money = useMoney();
  const { rows: clients } = useRows('clients', { order: 'name', asc: true });
  const { rows: services } = useRows('services', { order: 'name', asc: true });
  const { rows: projects } = useRows('projects');
  const isNew = id === 'new';
  const [d, setD] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);

  useEffect(() => {
    if (isNew) {
      if (money.loading) return;
      setD((v: any) => v || { number: nextInvoiceNo(money.invoices, settings.inv_prefix), client_id: sp.get('client') || '', type: 'Retainer', issue_date: today(), due_date: addDays(today(), +settings.pay_days || 7), period: thisMonth(), status: 'draft', lines: [{ desc: '', qty: 1, rate: 0, gst: 18, sac: '998361' }], discount: 0, notes: settings.inv_notes, payments: [] });
    } else sb().from('invoices').select('*').eq('id', id).single().then(({ data }) => setD(data || 'missing'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, money.loading]);
  const client = useMemo(() => clients.find((c: any) => c.id === d?.client_id), [clients, d?.client_id]);
  if (!caps.money) return <Empty title="Invoices are for owners and admins" />;
  if (d === 'missing') return <Empty title="Invoice not found"><Link className="btn" href="/money">Back to Money</Link></Empty>;
  if (!d) return <div className="loading">Loading…</div>;

  const c = calc(d, settings, client?.state);
  const paid = paidOf(d), bal = Math.max(0, c.total - paid), state = invState(d, c.total);
  const locked = d.status !== 'draft';
  const gst = !!settings.gst;
  const setLine = (i: number, k: string, v: any) => setD({ ...d, lines: d.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l) });
  const pickService = (i: number, sid: string) => { const s = services.find((x: any) => x.id === sid); if (!s) return; setD({ ...d, lines: d.lines.map((l: any, j: number) => j === i ? { ...l, svc: sid, desc: s.name + (s.description ? ' – ' + s.description : ''), rate: s.rate, gst: s.gst, sac: s.sac } : l) }); };

  const save = async (issue = false) => {
    if (!d.client_id) return toast('Choose the client', true);
    const lines = d.lines.filter((l: any) => l.desc || +l.rate);
    if (!lines.length) return toast('Add at least one line', true);
    if (!isNew && !locked && money.invoices.some((i: any) => i.number === d.number && i.id !== d.id)) return toast('That invoice number is already used', true);
    const row: any = { ...d, lines }; delete row.id; delete row.created_at; delete row.updated_at;
    if (issue) { row.status = 'sent'; row.sent_at = new Date().toISOString(); }
    const s = isNew ? await db.insert('invoices', row, true) : await db.update('invoices', d.id, row, true);
    if (!s) return;
    toast(issue ? 'Invoice issued' : 'Draft saved', false);
    db.log(issue ? 'issued' : 'saved', 'invoice', s.id, s.number);
    if (isNew) r.replace('/money/invoice/' + s.id); else setD(s);
  };
  const pdf = () => makePDF({
    title: gst ? 'Tax invoice' : 'Invoice', no: d.number, settings, agencyName: agency.name,
    to: { label: 'BILL TO', name: client?.legal_name || client?.name, address: client?.address, gstin: client?.gstin, state: gst ? client?.state : undefined },
    meta: [['Invoice date', fdateY(d.issue_date)], ['Due date', fdateY(d.due_date)], ...(d.period ? [['For', mLabel(d.period, true)] as [string, string]] : [])],
    table: { head: gst ? ['Description', 'SAC', 'Qty', 'Rate', 'Amount'] : ['Description', 'Qty', 'Rate', 'Amount'], align: gst ? ['l', 'l', 'r', 'r', 'r'] : ['l', 'r', 'r', 'r'], widths: gst ? [235, 60, 45, 85, 90] : [295, 50, 85, 85],
      rows: d.lines.filter((l: any) => l.desc || +l.rate).map((l: any) => gst ? [l.desc, l.sac || '', l.qty, rs(l.rate), rs(l.qty * l.rate)] : [l.desc, l.qty, rs(l.rate), rs(l.qty * l.rate)]) },
    totals: [['Subtotal', rs(c.sub)], ...(c.disc ? [[`Discount (${d.discount}%)`, '- ' + rs(c.disc)] as [string, string]] : []), ...(c.cg ? [['CGST', rs(c.cg)], ['SGST', rs(c.sg)]] as [string, string][] : []), ...(c.ig ? [['IGST', rs(c.ig)] as [string, string]] : []), ['Total', rs(c.total), true], ...(paid ? [['Received', rs(paid)], ['Balance due', rs(bal), true]] as any : [])],
    words: 'Amount in words: Rupees ' + words(c.total) + ' only',
    sections: [['Notes', d.notes], ['Payment details', [settings.bank, settings.upi ? 'UPI: ' + settings.upi : ''].filter(Boolean).join('\n')]],
    file: `${d.number} ${client?.name || ''}`,
  });
  const recordPay = async () => {
    if (!+pay.amount) return toast('Enter the amount received', true);
    const payments = [...(d.payments || []), { id: Math.random().toString(36).slice(2), amount: +pay.amount, date: pay.date, mode: pay.mode, tds: +pay.tds || 0, ref: pay.ref }];
    const s = await db.update('invoices', d.id, { payments }, true); if (!s) return;
    setD(s); setPay(null);
    const nowPaid = paidOf(s) >= c.total - 0.5;
    toast(inr(pay.amount) + ' recorded' + (nowPaid ? ' · invoice paid' : ''), false);
    if (nowPaid && settings.automations.invoice_paid) { await db.notify(members.filter((m: any) => ['owner', 'admin'].includes(m.role)).map((m: any) => m.user_id), { type: 'paid', title: `Invoice paid: ${client?.name} ${inr(c.total)}`, body: d.number, link: '/money/invoice/' + d.id }); celebrate(); }
  };
  const ph = client?.contacts?.[0]?.phone;

  return (
    <>
      <div className="row">
        <Link href="/money" className="btn ghost"><ArrowLeft />Money</Link>
        <h1 style={{ fontSize: 20, marginRight: 'auto' }}>{isNew ? 'New invoice' : d.number}</h1>
        <Chip tone={state === 'Paid' ? 'good' : state === 'Overdue' ? 'bad' : state === 'Part paid' ? 'warn' : state === 'Sent' ? 'info' : 'mute'}>{state}</Chip>
        {locked && <span className="small muted"><Lock style={{ width: 13, height: 13, verticalAlign: -2 }} /> Issued invoices are locked. Cancel and reissue to change.</span>}
      </div>
      <div className="cols" style={{ gridTemplateColumns: 'minmax(0,1.05fr) minmax(0,1fr)' }}>
        <div className="col">
          <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 14 }}>
            <div className="card pad"><Form value={d} onChange={setD} fields={[
              { k: 'client_id', l: 'Client', t: 'select', o: clients.map((x: any) => [x.id, x.name]), blank: 'Choose…', req: true },
              { k: 'number', l: 'Invoice number' }, { k: 'type', l: 'Type', t: 'select', o: ITYPES },
              { k: 'period', l: 'For month', t: 'month' }, { k: 'issue_date', l: 'Invoice date', t: 'date' }, { k: 'due_date', l: 'Due date', t: 'date' },
              { k: 'project_id', l: 'Project', t: 'select', o: projects.filter((p: any) => !d.client_id || p.client_id === d.client_id).map((p: any) => [p.id, p.name]), blank: 'None' },
              { k: 'discount', l: 'Discount (%)', t: 'number' },
            ]} />{client && !client.address && <p className="small muted" style={{ marginTop: 8 }}>Tip: add {client.name}'s billing address and GSTIN on their client page so they print here.</p>}</div>
            <div className="card pad col">
              <div className="row"><h3>Line items</h3><button type="button" className="btn sm grow" onClick={() => setD({ ...d, lines: [...d.lines, { desc: '', qty: 1, rate: 0, gst: 18, sac: '998361' }] })}><Plus />Add line</button></div>
              <div className="lines">
                <div className={cx('ln h', !gst && 'nogst')}><span>Service / description</span><span>Qty</span><span>Rate (₹)</span>{gst && <span>GST %</span>}<span className="r">Amount</span><span /></div>
                {d.lines.map((l: any, i: number) => (
                  <div key={i} className={cx('ln', !gst && 'nogst')}>
                    <div className="wide2" style={{ display: 'grid', gap: 6 }}>
                      {services.length > 0 && <select aria-label="Service" value={l.svc || ''} onChange={(e) => pickService(i, e.target.value)}><option value="">Custom line</option>{services.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
                      <input aria-label="Description" placeholder="Monthly social media management" value={l.desc} onChange={(e) => setLine(i, 'desc', e.target.value)} />
                    </div>
                    <input aria-label="Quantity" type="number" step="any" value={l.qty} onChange={(e) => setLine(i, 'qty', +e.target.value)} />
                    <input aria-label="Rate" type="number" step="any" value={l.rate} onChange={(e) => setLine(i, 'rate', +e.target.value)} />
                    {gst && <input aria-label="GST %" type="number" step="any" value={l.gst ?? 18} onChange={(e) => setLine(i, 'gst', +e.target.value)} />}
                    <span className="amt">{inr((+l.qty || 0) * (+l.rate || 0))}</span>
                    <button type="button" className="btn icon ghost" aria-label="Remove line" onClick={() => setD({ ...d, lines: d.lines.length > 1 ? d.lines.filter((_: any, j: number) => j !== i) : [{ desc: '', qty: 1, rate: 0, gst: 18 }] })}><X /></button>
                  </div>))}
              </div>
              {!services.length && <p className="small muted">Add your services and rates in Settings → Services so lines fill in with one click.</p>}
            </div>
            <div className="card pad"><div className="fld"><label htmlFor="nt">Notes on the invoice</label><textarea id="nt" rows={3} value={d.notes || ''} onChange={(e) => setD({ ...d, notes: e.target.value })} /></div></div>
          </fieldset>
          {!isNew && locked && <div className="card pad col">
            <div className="row"><h3>Payments</h3>{bal > 0.5 && d.status !== 'cancelled' && <button className="btn sm pri grow" onClick={() => setPay({ amount: Math.round(bal), date: today(), mode: 'UPI', tds: 0, ref: '' })}><IndianRupee />Record payment</button>}</div>
            {(d.payments || []).map((p: any) => <div key={p.id} className="row"><b className="num">{inr(p.amount)}</b>{+p.tds ? <span className="small muted">+ TDS {inr(p.tds)}</span> : null}<span className="small muted">{fdateY(p.date)} · {p.mode}{p.ref ? ' · ' + p.ref : ''}</span></div>)}
            {!(d.payments || []).length && <span className="muted small">No payments yet.</span>}
          </div>}
          <div className="row">
            {!locked && <><button className="btn" onClick={() => save(false)}><Save />Save draft</button><button className="btn pri" onClick={() => save(true)}><Send />Issue invoice</button></>}
            <button className="btn" onClick={pdf}><Download />PDF</button>
            {ph && !isNew && <a className="btn" target="_blank" rel="noopener" href={wa(ph, bal > 0.5 && locked ? `Hi ${client?.contacts?.[0]?.name || ''}, invoice ${d.number} for ${inr(bal)} is due on ${fdateY(d.due_date)}.${settings.upi ? ' UPI: ' + settings.upi + '.' : ''} I've attached the PDF. Thank you! – ${agency.name}` : `Hi ${client?.contacts?.[0]?.name || ''}, sharing invoice ${d.number} for ${inr(c.total)}. Thank you! – ${agency.name}`)}><MessageCircle />WhatsApp</a>}
            {locked && d.status !== 'cancelled' && !paid && <button className="btn danger" onClick={async () => { if (await confirmBox(`Cancel invoice ${d.number}?`, 'Cancel invoice', 'It stays on record as cancelled.')) { const s = await db.update('invoices', d.id, { status: 'cancelled' }, true); if (s) setD(s); } }}><Ban />Cancel</button>}
            {!isNew && !locked && <button className="btn ghost danger grow" onClick={async () => { if (await confirmBox('Delete this draft?')) { await db.remove('invoices', d.id); r.replace('/money'); } }}><Trash2 />Delete draft</button>}
          </div>
        </div>

        <div className="inv" aria-label="Invoice preview" style={{ position: 'sticky', top: 74 }}>
          <div className="ih">
            <div>{settings.logo && <img src={settings.logo} alt="" style={{ height: 36, marginBottom: 8, display: 'block' }} />}<b>{settings.legal_name || agency.name}</b><div className="small" style={{ whiteSpace: 'pre-line', color: '#4A4743' }}>{settings.address}</div><div className="small" style={{ color: '#4A4743' }}>{[settings.phones, settings.email].filter(Boolean).join(' · ')}</div>{settings.gstin && <div className="small">GSTIN {settings.gstin}</div>}</div>
            <div><div className="ttlx">{gst ? 'TAX INVOICE' : 'INVOICE'}</div><div className="small r num">{d.number}</div></div>
          </div>
          <div className="row" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div><div className="tiny muted">BILL TO</div><b>{client?.legal_name || client?.name || 'Choose a client'}</b><div className="small" style={{ whiteSpace: 'pre-line' }}>{client?.address}</div>{client?.gstin && <div className="small">GSTIN {client.gstin}</div>}{gst && client?.state && <div className="small">Place of supply: {client.state}</div>}</div>
            <div className="kv" style={{ gridTemplateColumns: '90px auto', fontSize: 12.5 }}><span>Date</span><span>{fdateY(d.issue_date)}</span><span>Due</span><span>{fdateY(d.due_date)}</span>{d.period && <><span>For</span><span>{mLabel(d.period, true)}</span></>}</div>
          </div>
          <table><thead><tr><th>Description</th>{gst && <th>SAC</th>}<th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
            <tbody>{d.lines.filter((l: any) => l.desc || +l.rate).map((l: any, i: number) => <tr key={i}><td>{l.desc}</td>{gst && <td>{l.sac}</td>}<td className="r">{l.qty}</td><td className="r">{r2(l.rate)}</td><td className="r">{r2((+l.qty || 0) * (+l.rate || 0))}</td></tr>)}</tbody></table>
          <div className="tot">
            <div><span>Subtotal</span><span>{r2(c.sub)}</span></div>
            {c.disc > 0 && <div><span>Discount ({d.discount}%)</span><span>− {r2(c.disc)}</span></div>}
            {c.cg > 0 && <><div><span>CGST</span><span>{r2(c.cg)}</span></div><div><span>SGST</span><span>{r2(c.sg)}</span></div></>}
            {c.ig > 0 && <div><span>IGST</span><span>{r2(c.ig)}</span></div>}
            <div className="g"><span>Total</span><span>{r2(c.total)}</span></div>
            {paid > 0 && <><div><span>Received</span><span>{r2(paid)}</span></div><div style={{ fontWeight: 700 }}><span>Balance due</span><span>{r2(bal)}</span></div></>}
          </div>
          <div className="small" style={{ fontStyle: 'italic', color: '#7A746B' }}>Rupees {words(c.total)} only</div>
          {(settings.bank || settings.upi) && <div className="small"><b>Payment details</b><div style={{ whiteSpace: 'pre-line' }}>{settings.bank}{settings.upi ? '\nUPI: ' + settings.upi : ''}</div></div>}
          {d.notes && <div className="small" style={{ whiteSpace: 'pre-line', color: '#4A4743' }}>{d.notes}</div>}
          {!settings.legal_name && !settings.address && <div className="note acc small">Add your letterhead (legal name, address, GSTIN, bank, UPI) in <Link href="/settings">Settings</Link>.</div>}
        </div>
      </div>
      <Modal open={!!pay} onClose={() => setPay(null)}>
        <h2>Record a payment</h2>
        {pay && <Form value={pay} onChange={setPay} fields={[{ k: 'amount', l: 'Amount received (₹)', t: 'number', req: true }, { k: 'date', l: 'Date', t: 'date' }, { k: 'mode', l: 'Mode', t: 'select', o: MODES }, { k: 'tds', l: 'TDS deducted (₹)', t: 'number', h: 'Counts towards settling the invoice.' }, { k: 'ref', l: 'Reference / UTR', w: 'full' }]} />}
        <div className="acts"><button className="btn" onClick={() => setPay(null)}>Cancel</button><button className="btn pri" onClick={recordPay}><IndianRupee />Save payment</button></div>
      </Modal>
    </>
  );
}
