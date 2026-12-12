'use client';
import { useMemo } from 'react';
import { useApp, useRows } from './store';
import { calc, invState, paidOf, sum, today } from './utils';

/** invoices + payments + expenses with totals worked out (money-permitted users only) */
export function useMoney() {
  const { caps, settings } = useApp();
  const inv = useRows('invoices', { enabled: caps.money });
  const exp = useRows('expenses', { order: 'date', enabled: caps.money });
  const cl = useRows('clients', { enabled: caps.clients });
  const out = useMemo(() => {
    const cmap: Record<string, any> = {}; cl.rows.forEach((c: any) => (cmap[c.id] = c));
    const invoices = inv.rows.map((i: any) => {
      const c = calc(i, settings, cmap[i.client_id]?.state);
      const total = c.total, paid = paidOf(i), state = invState(i, total);
      const balance = i.status === 'cancelled' || i.status === 'draft' ? 0 : Math.max(0, total - paid);
      return { ...i, ...c, total, paid, state, balance, client: cmap[i.client_id] };
    });
    // each payment (plus any TDS the client kept back) settles part of the invoice; split that part into
    // the agency's own income and the GST it collected for the government, so profit never counts GST
    const payments = invoices.flatMap((i: any) => (i.payments || []).map((p: any) => {
      const settled = (+p.amount || 0) + (+p.tds || 0);
      const share = i.total > 0 ? settled / i.total : 0;
      const gst = share * ((i.cg || 0) + (i.sg || 0) + (i.ig || 0));
      return { ...p, inv: i, gst, net: settled - gst };
    }));
    const inMonth = (ym: string) => payments.filter((p: any) => (p.date || '').startsWith(ym));
    const collectedIn = (ym: string) => sum(inMonth(ym), (p: any) => p.amount);
    /** income for the month without GST (TDS counts: it is the agency's money, held as tax credit) */
    const earnedIn = (ym: string) => sum(inMonth(ym), (p: any) => p.net);
    const gstIn = (ym: string) => sum(inMonth(ym), (p: any) => p.gst);
    const spentIn = (ym: string) => sum(exp.rows.filter((e: any) => (e.date || '').startsWith(ym) && e.paid !== false), (e: any) => e.amount);
    const open = invoices.filter((i: any) => i.balance > 0.5);
    const overdue = open.filter((i: any) => i.state === 'Overdue');
    const owed = sum(open, (i: any) => i.balance);
    const clientOwes = (cid: string) => sum(open.filter((i: any) => i.client_id === cid), (i: any) => i.balance);
    const clientPaid = (cid: string) => sum(payments.filter((p: any) => p.inv.client_id === cid), (p: any) => p.amount);
    return { invoices, payments, expenses: exp.rows, collectedIn, earnedIn, gstIn, spentIn, open, overdue, owed, clientOwes, clientPaid, cmap, loading: inv.loading };
  }, [inv.rows, exp.rows, cl.rows, settings, inv.loading]);
  return out;
}

export function nextInvoiceNo(invoices: any[], prefix: string, date = today()) {
  const [y, m] = date.split('-').map(Number); const s = m >= 4 ? y : y - 1;
  const pre = `${prefix || 'INV'}/${String(s).slice(2)}-${String(s + 1).slice(2)}/`;
  const max = Math.max(0, ...invoices.filter((i) => String(i.number || '').startsWith(pre)).map((i) => +String(i.number).split('/').pop()! || 0));
  return pre + String(max + 1).padStart(3, '0');
}
