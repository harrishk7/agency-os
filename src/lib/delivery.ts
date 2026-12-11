import { fmtLabel, localDate, sum } from './utils';

export type Deliverable = { id: string; name: string; qty: number; freq: 'month' | 'week' | 'once'; platform?: string; format?: string; service_id?: string; note?: string };
export const FREQS: [string, string][] = [['month', 'per month'], ['week', 'per week'], ['once', 'one-time']];

/** the client's promised deliverables (falls back to the old fixed Reels/Posts numbers) */
export function deliverablesOf(c: any): Deliverable[] {
  if (Array.isArray(c?.deliverables) && c.deliverables.length) return c.deliverables;
  return Object.entries(c?.monthly_target || {}).filter(([, n]) => +(n as any) > 0)
    .map(([k, n]) => ({ id: 'd_' + k, name: fmtLabel(k) + 's', qty: +(n as any), freq: 'month' as const, format: k, platform: 'instagram' }));
}

/** how much of each deliverable is done for a month (monthly & weekly lines) and overall (one-time lines) */
export function delivery(c: any, content: any[], ym: string) {
  const ds = deliverablesOf(c);
  const mine = content.filter((x) => x.client_id === c.id);
  const whenOf = (x: any) => localDate(x.publish_at) || localDate(x.done_at) || '';
  const weeksInMonth = (() => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate() / 7; })();
  const lines = ds.map((d) => {
    const counts = (x: any) => x.deliverable_id ? x.deliverable_id === d.id : (!!d.format && x.format === d.format && ds.find((o) => o.format === x.format)?.id === d.id);
    const items = mine.filter((x) => counts(x) && (d.freq === 'once' || whenOf(x).startsWith(ym)));
    const published = items.filter((x) => x.stage === 'published').length;
    const manual = d.freq === 'once'
      ? sum(Object.values(c.delivered || {}), (mo: any) => +(mo?.[d.id] || 0))
      : +(c.delivered?.[ym]?.[d.id] || 0);
    const target = d.freq === 'week' ? Math.round(d.qty * weeksInMonth) : +d.qty || 0;
    return { d, target, done: published + manual, planned: items.length, manual, contentBased: !!d.format };
  });
  const monthly = lines.filter((l) => l.d.freq !== 'once');
  const target = sum(monthly, (l) => l.target);
  const done = sum(monthly, (l) => Math.min(l.done, l.target));
  return { lines, monthly, target, done, pct: target ? (done / target) * 100 : 0 };
}
