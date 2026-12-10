// ---------- formatting ----------
export const inr = (n: any) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
export const rs = (n: any) => 'Rs. ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const pd = (s?: string | null) => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (s: string, n: number) => { const d = pd(s)!; d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((pd(b)!.getTime() - pd(a)!.getTime()) / 864e5);
export const thisMonth = () => today().slice(0, 7);
export const shiftMonth = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const mLabel = (ym: string, long = false) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', long ? { month: 'long', year: 'numeric' } : { month: 'short' }); };
export const fdate = (s?: string | null) => (s ? pd(s)!.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—');
export const fdateY = (s?: string | null) => (s ? pd(s)!.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const ftime = (ts?: string | null) => (ts ? new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');
export const localDate = (ts?: string | null) => (ts ? iso(new Date(ts)) : null);
export const ago = (ts: string) => {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago'; if (s < 604800) return Math.floor(s / 86400) + 'd ago';
  return fdate(iso(new Date(ts)));
};
export const initials = (s?: string | null) => String(s || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
export const sum = <T,>(a: T[], f: (x: T) => any) => a.reduce((s, x) => s + (+f(x) || 0), 0);
export const phoneWA = (p?: string | null) => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return d; };
export const wa = (p: string | null | undefined, t: string) => `https://wa.me/${phoneWA(p)}?text=${encodeURIComponent(t)}`;
export const cx = (...a: any[]) => a.filter(Boolean).join(' ');
export const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- constants ----------
export const ROLES = ['owner', 'admin', 'manager', 'editor', 'designer', 'writer'] as const;
export type Role = typeof ROLES[number];
export const ROLE_LABEL: Record<string, string> = { owner: 'Owner', admin: 'Admin', manager: 'Manager', editor: 'Editor', designer: 'Designer', writer: 'Writer / Social' };
export const STAFF = ['owner', 'admin', 'manager'];

export const STAGES = [
  { k: 'idea', l: 'Idea' }, { k: 'script', l: 'Script' }, { k: 'shoot', l: 'Shoot' }, { k: 'editing', l: 'Editing' },
  { k: 'review', l: 'Internal review' }, { k: 'client_review', l: 'Client review' }, { k: 'revisions', l: 'Revisions' },
  { k: 'approved', l: 'Approved' }, { k: 'published', l: 'Published' },
];
export const stageLabel = (k: string) => STAGES.find((s) => s.k === k)?.l || k;
export const stageTone = (k: string) => (({ idea: 'mute', script: 'mute', shoot: 'info', editing: 'info', review: 'warn', client_review: 'warn', revisions: 'bad', approved: 'good', published: 'good' } as any)[k] || 'mute');

export const FORMATS = [
  { k: 'reel', l: 'Reel' }, { k: 'post', l: 'Post' }, { k: 'carousel', l: 'Carousel' }, { k: 'story', l: 'Story' },
  { k: 'video', l: 'Video' }, { k: 'blog', l: 'Blog' }, { k: 'ad', l: 'Ad creative' }, { k: 'website', l: 'Website page' }, { k: 'photo', l: 'Photography' },
];
export const fmtLabel = (k: string) => FORMATS.find((f) => f.k === k)?.l || k;
export const PLATFORMS = [
  { k: 'instagram', l: 'Instagram' }, { k: 'youtube', l: 'YouTube' }, { k: 'linkedin', l: 'LinkedIn' }, { k: 'facebook', l: 'Facebook' },
  { k: 'x', l: 'X' }, { k: 'website', l: 'Website' }, { k: 'other', l: 'Other' },
];
export const platLabel = (k: string) => PLATFORMS.find((f) => f.k === k)?.l || k;

export const L_STAGES = [
  { k: 'new', l: 'New' }, { k: 'contacted', l: 'Contacted' }, { k: 'meeting', l: 'Meeting' }, { k: 'proposal', l: 'Proposal sent' },
  { k: 'negotiation', l: 'Negotiation' }, { k: 'won', l: 'Won' }, { k: 'lost', l: 'Lost' },
];
export const SOURCES = ['Instagram', 'Referral', 'Website', 'Event', 'Cold outreach', 'LinkedIn', 'Ads', 'Other'];
export const LOST = ['Price', 'Timing', 'Chose another agency', 'No response', 'Not a fit'];
export const ECATS = ['Freelancer', 'Vendor', 'Tools & subscriptions', 'Ad spend (client)', 'Travel', 'Office', 'Salaries & drawings', 'Other'];
export const MODES = ['UPI', 'Bank transfer', 'Cash', 'Cheque'];
export const ITYPES = ['Retainer', 'Project', 'Advance', 'Milestone', 'Per deliverable', 'Other'];
export const STATES = ['Tamil Nadu', 'Karnataka', 'Kerala', 'Andhra Pradesh', 'Telangana', 'Puducherry', 'Maharashtra', 'Delhi', 'Gujarat', 'West Bengal', 'Uttar Pradesh', 'Rajasthan', 'Other state', 'Outside India'];
export const UNITS = ['per video', 'per post', 'per design', 'per month', 'per day', 'per project', 'fixed'];
export const EVENT_KINDS = [
  { k: 'shoot', l: 'Shoot' }, { k: 'meeting', l: 'Meeting / call' }, { k: 'event', l: 'Client event / launch' },
  { k: 'campaign', l: 'Campaign' }, { k: 'festival', l: 'Festival / special day' }, { k: 'other', l: 'Other' },
];
export const PRIORITIES = [{ k: 'low', l: 'Low' }, { k: 'normal', l: 'Normal' }, { k: 'high', l: 'High' }, { k: 'urgent', l: 'Urgent' }];
export const CLIENT_COLORS = ['#C8561F', '#3E6B58', '#4C6A92', '#8A5A9E', '#B7862C', '#A8473D', '#2F7C83', '#6B6257'];

// fixed-date days, computed for any year; lunar festivals are added per agency in Settings
export function specialDays(year: number) {
  const nthSunday = (m: number, n: number) => { const d = new Date(year, m, 1); const off = (7 - d.getDay()) % 7; return iso(new Date(year, m, 1 + off + 7 * (n - 1))); };
  return [
    [`${year}-01-01`, "New Year's Day"], [`${year}-01-14`, 'Pongal / Makar Sankranti'], [`${year}-01-26`, 'Republic Day'],
    [`${year}-02-14`, "Valentine's Day"], [`${year}-03-08`, "Women's Day"], [`${year}-04-07`, 'World Health Day'],
    [`${year}-04-14`, 'Tamil New Year'], [`${year}-04-22`, 'Earth Day'], [`${year}-05-01`, 'Labour Day'],
    [nthSunday(4, 2), "Mother's Day"], [nthSunday(5, 3), "Father's Day"], [`${year}-06-21`, 'Yoga Day'],
    [`${year}-07-01`, "Doctors' Day"], [nthSunday(7, 1), 'Friendship Day'], [`${year}-08-15`, 'Independence Day'],
    [`${year}-09-05`, "Teachers' Day"], [`${year}-10-02`, 'Gandhi Jayanti'], [`${year}-11-14`, "Children's Day"],
    [`${year}-12-25`, 'Christmas'], [`${year}-12-31`, "New Year's Eve"],
  ].map(([date, name]) => ({ date, name }));
}

export const DEFAULT_SETTINGS = {
  legal_name: '', address: '', phones: '', email: '', gstin: '', state: 'Tamil Nadu', gst: false,
  bank: '', upi: '', inv_prefix: 'INV', pay_days: 7, rev_limit: 3, manager_money: false, logo: '',
  inv_notes: 'Thank you for your business.',
  festivals: [] as { date: string; name: string }[],
  automations: {
    assign_notify: true, deadline_24h: true, deadline_missed: true, client_review_notify: true,
    approved_notify: true, deal_won: true, invoice_paid: true, invoice_due: true, renewal_30: true, monthly_retainers: true, weekly_report: true,
  } as Record<string, boolean>,
};

// ---------- invoice maths ----------
export function calc(inv: any, settings: any, clientState?: string) {
  const ls = inv.lines || [];
  const sub = sum(ls, (l: any) => (+l.qty || 0) * (+l.rate || 0));
  const dp = (+inv.discount || 0) / 100;
  const taxable = sub * (1 - dp);
  let cg = 0, sg = 0, ig = 0;
  if (settings?.gst) {
    const st = clientState || settings.state;
    if (st !== 'Outside India') {
      const inter = st !== settings.state;
      ls.forEach((l: any) => {
        const t = (+l.qty || 0) * (+l.rate || 0) * (1 - dp) * (l.gst === '' || l.gst == null ? 18 : +l.gst) / 100;
        if (inter) ig += t; else { cg += t / 2; sg += t / 2; }
      });
    }
  }
  return { sub, disc: sub * dp, taxable, cg, sg, ig, total: taxable + cg + sg + ig };
}
export const paidOf = (i: any) => sum(i.payments || [], (p: any) => (+p.amount || 0) + (+p.tds || 0));
export function invState(i: any, total: number) {
  if (i.status === 'cancelled') return 'Cancelled';
  if (i.status === 'draft') return 'Draft';
  const p = paidOf(i);
  if (total > 0 && p >= total - 0.5) return 'Paid';
  if (i.due_date && i.due_date < today()) return 'Overdue';
  if (p > 0) return 'Part paid';
  return 'Sent';
}
export const fy = (d = today()) => { const [y, m] = d.split('-').map(Number); const s = m >= 4 ? y : y - 1; return String(s).slice(2) + '-' + String(s + 1).slice(2); };
export function words(n: number) {
  n = Math.round(n); if (!n) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x: number) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  let s = ''; const cr = Math.floor(n / 1e7), lk = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1e3) % 100, rest = n % 1000;
  if (cr) s += three(cr) + ' Crore '; if (lk) s += two(lk) + ' Lakh '; if (th) s += two(th) + ' Thousand '; if (rest) s += three(rest);
  return s.trim();
}
