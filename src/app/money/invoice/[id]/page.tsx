'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, X, Save, Send, Download, MessageCircle, IndianRupee, Ban, Trash2, Lock, Copy, Paintbrush, RotateCcw } from 'lucide-react';
import { designOf, TEMPLATES, INV_COLORS, SHOW, upiLink, qrDataUrl, imageData } from '@/lib/invoice';
import { Shell } from '@/components/shell';
import { Modal, Chip, Form, confirmBox, Empty } from '@/components/ui';
import { celebrate, saveChanges } from '@/components/editors';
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
  const { caps, settings, agency, toast, members, reloadMe } = useApp();
  const db = useDb();
  const money = useMoney();
  const { rows: clients } = useRows('clients', { order: 'name', asc: true });
  const { rows: services } = useRows('services', { order: 'name', asc: true });
  const { rows: projects } = useRows('projects');
  const isNew = id === 'new';
  const [d, setD] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  const [qr, setQr] = useState('');
  const [orig, setOrig] = useState<any>(null);
  const [showDesign, setShowDesign] = useState(false);

  useEffect(() => {
    if (isNew) {
      if (money.loading) return;
      let cp: any = null; try { if (sp.get('copy')) { cp = JSON.parse(sessionStorage.getItem('inv-copy') || 'null'); sessionStorage.removeItem('inv-copy'); } } catch {}
      setD((v: any) => v || cp || { number: nextInvoiceNo(money.invoices, settings.inv_prefix), client_id: sp.get('client') || '', type: 'Retainer', issue_date: today(), due_date: addDays(today(), +settings.pay_days || 7), period: thisMonth(), status: 'draft', lines: [{ desc: '', qty: 1, rate: 0, gst: 18, sac: '998361' }], discount: 0, notes: settings.inv_notes, payments: [] });
    } else sb().from('invoices').select('*').eq('id', id).single().then(({ data }) => { setD(data || 'missing'); setOrig(data || null); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, money.loading]);
  const client = useMemo(() => clients.find((c: any) => c.id === d?.client_id), [clients, d?.client_id]);
  const dz = useMemo(() => designOf(settings, client, d && d !== 'missing' ? d : undefined), [settings, client, d]);
  const qrAmount = d && d !== 'missing' ? Math.max(0, calc(d, settings, client?.state).total - paidOf(d)) : 0;
  useEffect(() => {
    if (!settings.upi || !dz.show.qr || !d || d === 'missing') { setQr(''); return; }
    let live = true;
    const t = setTimeout(() => qrDataUrl(upiLink(settings.upi, settings.legal_name || agency.name, qrAmount, d.number || 'Invoice')).then((u) => live && setQr(u)).catch(() => setQr('')), 250);
    return () => { live = false; clearTimeout(t); };
  }, [settings.upi, dz.show.qr, qrAmount, d?.number]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!caps.money) return <Empty title="Invoices are for owners and admins" />;
  if (d === 'missing') return <Empty title="Invoice not found"><Link className="btn" href="/money">Back to Money</Link></Empty>;
  if (!d) return <div className="loading">Loading…</div>;

  const c = calc(d, settings, client?.state);
  const paid = paidOf(d), bal = Math.max(0, c.total - paid), state = invState(d, c.total);
  const locked = d.status !== 'draft';
  const gst = !!settings.gst;
  const sac = gst && dz.show.sac;
  const setLine = (i: number, k: string, v: any) => setD({ ...d, lines: d.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l) });
  const setDesign = (patch: any) => setD({ ...d, design: { ...(d.design || {}), ...patch } });
  const setShow = (k: string, v: boolean) => setDesign({ show: { ...(d.design?.show || {}), [k]: v } });
  const saveDefault = async () => {
    const inv = { ...(settings.invoice || {}), ...(d.design || {}), show: { ...(settings.invoice?.show || {}), ...(d.design?.show || {}) } };
    const { error } = await sb().from('agencies').update({ settings: { ...(agency.settings || {}), invoice: inv } }).eq('id', agency.id);
    if (error) return toast(error.message, true);
    toast('Saved as your default invoice design', false); reloadMe();
  };
  const duplicate = () => {
    const copy = { ...d, number: nextInvoiceNo(money.invoices, settings.inv_prefix), issue_date: today(), due_date: addDays(today(), +settings.pay_days || 7), period: thisMonth(), status: 'draft', payments: [], sent_at: null };
    delete copy.id; delete copy.created_at; delete copy.updated_at;
    sessionStorage.setItem('inv-copy', JSON.stringify(copy)); r.push('/money/invoice/new?copy=1');
  };
  const pickService = (i: number, sid: string) => { const s = services.find((x: any) => x.id === sid); if (!s) return; setD({ ...d, lines: d.lines.map((l: any, j: number) => j === i ? { ...l, svc: sid, desc: s.name + (s.description ? ' – ' + s.description : ''), rate: s.rate, gst: s.gst, sac: s.sac } : l) }); };

  const save = async (issue = false) => {
    if (!d.client_id) return toast('Choose the client', true);
    const lines = d.lines.filter((l: any) => l.desc || +l.rate);
    if (!lines.length) return toast('Add at least one line', true);
    if (!isNew && !locked && money.invoices.some((i: any) => i.number === d.number && i.id !== d.id)) return toast('That invoice number is already used', true);
    const row: any = { ...d, lines }; delete row.id; delete row.created_at; delete row.updated_at;
    if (issue) { row.status = 'sent'; row.sent_at = new Date().toISOString(); }
    let s: any = null;
    if (isNew) {
      // two people may create an invoice at the same moment: if the number was just taken, use the next free one
      for (let tries = 0; tries < 5 && !s; tries++) {
        const { data, error } = await sb().from('invoices').insert({ ...row, agency_id: agency.id }).select().single();
        if (!error) { s = data; break; }
        if (error.code !== '23505') return toast(error.message, true);
        const { data: all } = await sb().from('invoices').select('number').eq('agency_id', agency.id);
        const next = nextInvoiceNo(all || [], settings.inv_prefix, row.issue_date);
        if (tries === 0 && !sp.get('copy')) toast(`${row.number} was just used by someone else, saved as ${next}`, false);
        row.number = next;
      }
      if (!s) return toast('Could not get a free invoice number. Try again.', true);
    } else {
      if (row.number !== orig?.number) {
        const { data: taken } = await sb().from('invoices').select('id').eq('agency_id', agency.id).eq('number', row.number).neq('id', d.id).limit(1);
        if (taken?.length) return toast(`Invoice number ${row.number} is already used`, true);
      }
      s = await saveChanges(db, 'invoices', d.id, orig, row, true);
    }
    if (!s) return;
    setOrig(s);
    toast(issue ? 'Invoice issued' : 'Draft saved', false);
    db.log(issue ? 'issued' : 'saved', 'invoice', s.id, s.number);
    if (isNew) r.replace('/money/invoice/' + s.id); else setD(s);
  };
  const pdf = async () => { const [logo, sig] = await Promise.all([dz.show.logo ? imageData(settings.logo) : null, dz.show.signature ? imageData(dz.signature_url) : null]); return makePDF({
    design: { template: dz.template, color: dz.color, font: dz.font, logo, signature: sig, qr: qr || undefined, qrCaption: `${settings.upi} · ${rs(qrAmount)}`, footer: dz.footer, extra: (dz.fields || []).filter((f: string) => d.custom?.[f]).map((f: string) => [f, d.custom[f]] as [string, string]) },
    title: dz.title || (gst ? 'Tax invoice' : 'Invoice'), no: d.number, settings, agencyName: agency.name,
    to: { label: 'BILL TO', name: client?.legal_name || client?.name, address: client?.address, gstin: client?.gstin, state: gst ? client?.state : undefined },
    meta: [['Invoice date', fdateY(d.issue_date)], ['Due date', fdateY(d.due_date)], ...(d.period ? [['For', mLabel(d.period, true)] as [string, string]] : [])],
    table: { head: sac ? ['Description', 'SAC', 'Qty', 'Rate', 'Amount'] : ['Description', 'Qty', 'Rate', 'Amount'], align: sac ? ['l', 'l', 'r', 'r', 'r'] : ['l', 'r', 'r', 'r'], widths: sac ? [235, 60, 45, 85, 90] : [295, 50, 85, 85],
      rows: d.lines.filter((l: any) => l.desc || +l.rate).map((l: any) => sac ? [l.desc, l.sac || '', l.qty, rs(l.rate), rs(l.qty * l.rate)] : [l.desc, l.qty, rs(l.rate), rs(l.qty * l.rate)]) },
    totals: [['Subtotal', rs(c.sub)], ...(c.disc ? [[`Discount (${d.discount}%)`, '- ' + rs(c.disc)] as [string, string]] : []), ...(c.cg && dz.show.tax_lines ? [['CGST', rs(c.cg)], ['SGST', rs(c.sg)]] as [string, string][] : []), ...(c.ig && dz.show.tax_lines ? [['IGST', rs(c.ig)] as [string, string]] : []), ...(!dz.show.tax_lines && (c.cg || c.ig) ? [['GST', rs(c.cg + c.sg + c.ig)] as [string, string]] : []), ['Total', rs(c.total), true], ...(paid ? [['Received', rs(paid)], ['Balance due', rs(bal), true]] as any : [])],
    words: dz.show.words ? 'Amount in words: Rupees ' + words(c.total) + ' only' : undefined,
    sections: [['Notes', dz.show.notes ? d.notes : ''], ['Payment details', dz.show.bank ? [settings.bank, settings.upi ? 'UPI: ' + settings.upi : ''].filter(Boolean).join('\n') : ''], ['Terms', dz.terms]],
    file: `${d.number} ${client?.name || ''}`,
  }); };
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
      <div className="cols even">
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
            {(dz.fields || []).length > 0 && <div className="card pad"><div className="grid3">{dz.fields.map((f: string) => <div key={f} className="fld"><label htmlFor={'cf' + f}>{f}</label><input id={'cf' + f} value={d.custom?.[f] || ''} onChange={(e) => setD({ ...d, custom: { ...(d.custom || {}), [f]: e.target.value } })} /></div>)}</div></div>}
            <div className="card pad"><div className="fld"><label htmlFor="nt">Notes on the invoice</label><textarea id="nt" rows={3} value={d.notes || ''} onChange={(e) => setD({ ...d, notes: e.target.value })} /></div></div>
          </fieldset>
          <div className="card pad col">
            <button type="button" className="row" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'left' }} onClick={() => setShowDesign(!showDesign)} aria-expanded={showDesign}>
              <Paintbrush style={{ width: 18 }} /><h3 style={{ margin: 0, flex: 1 }}>Design</h3><span className="small muted">{TEMPLATES.find((t) => t[0] === dz.template)?.[1]} · {dz.font === 'serif' ? 'Serif' : 'Sans'}</span><span className="dot" style={{ background: dz.color, width: 14, height: 14 }} />
            </button>
            {showDesign && <>
              <div className="tpls">{TEMPLATES.map(([k, l, h]) => <button key={k} type="button" className={cx('tpl', dz.template === k && 'on')} onClick={() => setDesign({ template: k })}><span className={'tplmini t-' + k} style={{ ['--ic' as any]: dz.color }}><i /><b /><b /><b /></span><b>{l}</b><span className="tiny muted">{h}</span></button>)}</div>
              <div className="row"><span className="small bold" style={{ minWidth: 60 }}>Colour</span>{INV_COLORS.map((col) => <button key={col} type="button" aria-label={'Colour ' + col} className={cx('sw', dz.color.toLowerCase() === col.toLowerCase() && 'on')} style={{ background: col }} onClick={() => setDesign({ color: col })} />)}<input type="color" aria-label="Custom colour" value={dz.color} onChange={(e) => setDesign({ color: e.target.value })} style={{ width: 40, height: 32, padding: 2 }} /></div>
              <div className="row"><span className="small bold" style={{ minWidth: 60 }}>Font</span><div className="seg">{[['sans', 'Sans'], ['serif', 'Serif']].map(([k, l]) => <button key={k} type="button" className={dz.font === k ? 'on' : ''} onClick={() => setDesign({ font: k })}>{l}</button>)}</div></div>
              <div className="fld"><span className="small bold">Show on invoice</span><div className="checks">{SHOW.map(([k, l]) => <label key={k} className="chk small"><input type="checkbox" checked={!!dz.show[k]} onChange={(e) => setShow(k, e.target.checked)} />{l}{k === 'qr' && !settings.upi ? ' (add UPI ID in Settings)' : ''}{k === 'signature' && !dz.signature_url ? ' (upload in Settings)' : ''}</label>)}</div></div>
              <div className="grid2">
                <div className="fld"><label htmlFor="dt">Heading</label><input id="dt" placeholder={gst ? 'Tax invoice' : 'Invoice'} value={d.design?.title ?? dz.title} onChange={(e) => setDesign({ title: e.target.value })} /></div>
                <div className="fld"><label htmlFor="df">Footer line</label><input id="df" value={d.design?.footer ?? dz.footer} onChange={(e) => setDesign({ footer: e.target.value })} /></div>
              </div>
              <div className="fld"><label htmlFor="dtm">Terms</label><textarea id="dtm" rows={2} placeholder="Late payment terms, usage rights…" value={d.design?.terms ?? dz.terms} onChange={(e) => setDesign({ terms: e.target.value })} /></div>
              <div className="row">{caps.settings && <button type="button" className="btn sm" onClick={saveDefault}><Save />Make this my default</button>}{d.design && <button type="button" className="btn sm ghost" onClick={() => { const n = { ...d }; delete n.design; setD(n); }}><RotateCcw />Reset to default</button>}<span className="tiny muted grow">Changes here apply to this invoice. Save the draft to keep them.</span></div>
            </>}
          </div>
          {!isNew && locked && <div className="card pad col">
            <div className="row"><h3>Payments</h3>{bal > 0.5 && d.status !== 'cancelled' && <button className="btn sm pri grow" onClick={() => setPay({ amount: Math.round(bal), date: today(), mode: 'UPI', tds: 0, ref: '' })}><IndianRupee />Record payment</button>}</div>
            {(d.payments || []).map((p: any) => <div key={p.id} className="row"><b className="num">{inr(p.amount)}</b>{+p.tds ? <span className="small muted">+ TDS {inr(p.tds)}</span> : null}<span className="small muted">{fdateY(p.date)} · {p.mode}{p.ref ? ' · ' + p.ref : ''}</span></div>)}
            {!(d.payments || []).length && <span className="muted small">No payments yet.</span>}
          </div>}
          <div className="row">
            {!locked && <><button className="btn" onClick={() => save(false)}><Save />Save draft</button><button className="btn pri" onClick={() => save(true)}><Send />Issue invoice</button></>}
            {locked && showDesign && <button className="btn" onClick={async () => { const x = await db.update('invoices', d.id, { design: d.design || null }, true); if (x) { setOrig(x); toast('Design saved', false); } }}><Save />Save design</button>}
            <button className="btn" onClick={pdf}><Download />PDF</button>
            {!isNew && <button className="btn" onClick={duplicate}><Copy />Duplicate</button>}
            {ph && !isNew && <a className="btn" target="_blank" rel="noopener" href={wa(ph, bal > 0.5 && locked ? `Hi ${client?.contacts?.[0]?.name || ''}, invoice ${d.number} for ${inr(bal)} is due on ${fdateY(d.due_date)}.${settings.upi ? ' UPI: ' + settings.upi + '.' : ''} I've attached the PDF. Thank you! – ${agency.name}` : `Hi ${client?.contacts?.[0]?.name || ''}, sharing invoice ${d.number} for ${inr(c.total)}. Thank you! – ${agency.name}`)}><MessageCircle />WhatsApp</a>}
            {locked && d.status !== 'cancelled' && !paid && <button className="btn danger" onClick={async () => { if (await confirmBox(`Cancel invoice ${d.number}?`, 'Cancel invoice', 'It stays on record as cancelled.')) { const s = await db.update('invoices', d.id, { status: 'cancelled' }, true); if (s) setD(s); } }}><Ban />Cancel</button>}
            {!isNew && !locked && <button className="btn ghost danger grow" onClick={async () => { if (await confirmBox('Delete this draft?')) { await db.remove('invoices', d.id); r.replace('/money'); } }}><Trash2 />Delete draft</button>}
          </div>
        </div>

        <div className={cx('inv', 't-' + dz.template, dz.font === 'serif' && 'serif')} aria-label="Invoice preview" style={{ position: 'sticky', top: 74, ['--ic' as any]: dz.color }}>
          <div className="ih">
            <div>{settings.logo && dz.show.logo && <img src={settings.logo} alt="" style={{ height: 36, marginBottom: 8, display: 'block' }} />}<b>{settings.legal_name || agency.name}</b><div className="small" style={{ whiteSpace: 'pre-line', color: '#4A4743' }}>{settings.address}</div><div className="small" style={{ color: '#4A4743' }}>{[settings.phones, settings.email].filter(Boolean).join(' · ')}</div>{settings.gstin && <div className="small">GSTIN {settings.gstin}</div>}</div>
            <div><div className="ttlx">{(dz.title || (gst ? 'Tax invoice' : 'Invoice')).toUpperCase()}</div><div className="small r num">{d.number}</div>{(dz.fields || []).filter((f: string) => d.custom?.[f]).map((f: string) => <div key={f} className="small r">{f}: {d.custom[f]}</div>)}</div>
          </div>
          <div className="row" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div><div className="tiny muted">BILL TO</div><b>{client?.legal_name || client?.name || 'Choose a client'}</b><div className="small" style={{ whiteSpace: 'pre-line' }}>{client?.address}</div>{client?.gstin && <div className="small">GSTIN {client.gstin}</div>}{gst && client?.state && <div className="small">Place of supply: {client.state}</div>}</div>
            <div className="kv" style={{ gridTemplateColumns: '90px auto', fontSize: 12.5 }}><span>Date</span><span>{fdateY(d.issue_date)}</span><span>Due</span><span>{fdateY(d.due_date)}</span>{d.period && <><span>For</span><span>{mLabel(d.period, true)}</span></>}</div>
          </div>
          <table><thead><tr><th>Description</th>{sac && <th>SAC</th>}<th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
            <tbody>{d.lines.filter((l: any) => l.desc || +l.rate).map((l: any, i: number) => <tr key={i}><td>{l.desc}</td>{sac && <td>{l.sac}</td>}<td className="r">{l.qty}</td><td className="r">{r2(l.rate)}</td><td className="r">{r2((+l.qty || 0) * (+l.rate || 0))}</td></tr>)}</tbody></table>
          <div className="tot">
            <div><span>Subtotal</span><span>{r2(c.sub)}</span></div>
            {c.disc > 0 && <div><span>Discount ({d.discount}%)</span><span>− {r2(c.disc)}</span></div>}
            {dz.show.tax_lines ? <>{c.cg > 0 && <><div><span>CGST</span><span>{r2(c.cg)}</span></div><div><span>SGST</span><span>{r2(c.sg)}</span></div></>}
            {c.ig > 0 && <div><span>IGST</span><span>{r2(c.ig)}</span></div>}</> : (c.cg + c.ig > 0 && <div><span>GST</span><span>{r2(c.cg + c.sg + c.ig)}</span></div>)}
            <div className="g"><span>Total</span><span>{r2(c.total)}</span></div>
            {paid > 0 && <><div><span>Received</span><span>{r2(paid)}</span></div><div style={{ fontWeight: 700 }}><span>Balance due</span><span>{r2(bal)}</span></div></>}
          </div>
          {dz.show.words && <div className="small" style={{ fontStyle: 'italic', color: '#7A746B' }}>Rupees {words(c.total)} only</div>}
          {(dz.show.bank && (settings.bank || settings.upi)) || qr ? <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
            {dz.show.bank && (settings.bank || settings.upi) && <div className="small" style={{ flex: 1 }}><b>Payment details</b><div style={{ whiteSpace: 'pre-line' }}>{settings.bank}{settings.upi ? '\nUPI: ' + settings.upi : ''}</div></div>}
            {qr && <div className="small" style={{ textAlign: 'center' }}><img src={qr} alt="UPI QR code to pay this invoice" width={96} height={96} /><div className="tiny muted">Scan to pay {r2(qrAmount)}</div></div>}
          </div> : null}
          {dz.show.notes && d.notes && <div className="small" style={{ whiteSpace: 'pre-line', color: '#4A4743' }}>{d.notes}</div>}
          {dz.terms && <div className="small" style={{ whiteSpace: 'pre-line', color: '#4A4743' }}><b>Terms</b><div>{dz.terms}</div></div>}
          {dz.show.signature && dz.signature_url && <div style={{ textAlign: 'right' }}><img src={dz.signature_url} alt="Signature" style={{ height: 44 }} /><div className="tiny muted">Authorised signatory</div></div>}
          {dz.footer && <div className="small" style={{ textAlign: 'center', color: 'var(--ic)' }}>{dz.footer}</div>}
          {settings.gstin && !settings.gst && !locked && <div className="note warn small">Your GSTIN prints on this invoice but GST is off, so no tax is added. Turn on “GST registered” in <Link href="/settings">Settings</Link> if you charge GST.</div>}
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
