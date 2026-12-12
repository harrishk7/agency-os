'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  House, ListChecks, Inbox, CalendarDays, Clapperboard, CheckSquare, Target, Building2, Users, Wallet, ChartColumn,
  FileText, Zap, Settings, Shield, Search, Bell, Plus, LogOut, Ellipsis, Receipt, AlarmClock, CalendarPlus, UserPlus,
} from 'lucide-react';
import { useApp, useRows } from '@/lib/store';
import { sb, onPending } from '@/lib/supabase';
import { ROLE_LABEL, cx } from '@/lib/utils';
import { Avatar, Modal } from './ui';
import { EditorProvider, useEditors } from './editors';

type NavItem = { href: string; label: string; icon: any; cap?: string; badge?: number };

export function Shell({ children, title, actions }: { children: React.ReactNode; title?: string; actions?: React.ReactNode }) {
  const app = useApp();
  const r = useRouter();
  useEffect(() => {
    if (!app.ready) return;
    if (!app.session) r.replace('/login');
  }, [app.ready, app.session, r]);
  if (!app.ready || !app.session || !app.profile) return <div className="loading">Loading…</div>;
  if (!app.agency) {
    if (app.profile.is_super_admin) { if (typeof window !== 'undefined' && !location.pathname.startsWith('/admin')) r.replace('/admin'); }
    else return <NoAccess />;
  }
  return <EditorProvider><Frame title={title} actions={actions}>{children}</Frame></EditorProvider>;
}

function NoAccess() {
  const { signOut, profile } = useApp();
  return (
    <div className="auth" style={{ gridTemplateColumns: '1fr' }}>
      <div className="formside"><div className="formbox">
        <h1>No workspace yet</h1>
        <p className="muted">{profile?.email} is not part of an active agency workspace. Ask your agency owner to invite you, or check whether the workspace is paused.</p>
        <button className="btn" onClick={signOut}><LogOut />Log out</button>
      </div></div>
    </div>
  );
}

function Frame({ children, title, actions }: { children: React.ReactNode; title?: string; actions?: React.ReactNode }) {
  const app = useApp();
  const { caps, agency, profile, role } = app;
  const path = usePathname();
  const ed = useEditors();
  const [cmd, setCmd] = useState(false);
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(0);
  useEffect(() => onPending(setSaving), []);
  const { rows: unread } = useRows('notifications', { filter: (q) => q.eq('user_id', profile?.id).is('read_at', null).eq('done', false), enabled: !!profile && !!agency, select: 'id' });

  useEffect(() => {
    if (!profile) return;
    try {
      if (sessionStorage.getItem('aos-login')) return;
      sessionStorage.setItem('aos-login', '1');
    } catch {}
    // the query only runs once it is awaited or .then() is called on it
    sb().from('login_events').insert({ user_id: profile.id, agency_id: agency?.id || null, user_agent: navigator.userAgent.slice(0, 200) })
      .then(({ error }) => { if (error) { console.error('login_events', error.message); try { sessionStorage.removeItem('aos-login'); } catch {} } });
  }, [profile, agency?.id]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd((v) => !v); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const nav: NavItem[] = useMemo(() => {
    const all: (NavItem & { show: boolean })[] = [
      { href: '/home', label: 'Home', icon: House, show: caps.staff },
      { href: '/my-work', label: 'My Work', icon: ListChecks, show: !!role },
      { href: '/inbox', label: 'Inbox', icon: Inbox, show: !!role, badge: unread.length },
      { href: '/calendar', label: 'Calendar', icon: CalendarDays, show: !!role },
      { href: '/work', label: 'Work', icon: Clapperboard, show: !!role },
      { href: '/tasks', label: 'Tasks', icon: CheckSquare, show: !!role },
      { href: '/leads', label: 'Leads', icon: Target, show: caps.leads },
      { href: '/clients', label: 'Clients', icon: Building2, show: caps.clients },
      { href: '/team', label: caps.staff ? 'Team' : 'Earnings', icon: Users, show: !!role },
      { href: '/money', label: 'Money', icon: Wallet, show: caps.money },
      { href: '/reports', label: 'Reports', icon: ChartColumn, show: caps.reports },
      { href: '/docs', label: 'Docs', icon: FileText, show: !!role },
      { href: '/automations', label: 'Automations', icon: Zap, show: caps.automations },
      { href: '/settings', label: 'Settings', icon: Settings, show: true },
      { href: '/admin', label: 'Super admin', icon: Shield, show: caps.superAdmin },
    ];
    return all.filter((n) => n.show);
  }, [caps, role, unread.length]);

  const current = nav.find((n) => path === n.href || path.startsWith(n.href + '/'));
  const pageTitle = title || current?.label || 'Agency OS';
  useEffect(() => { document.title = pageTitle + ' · ' + (agency?.name || 'Agency OS'); }, [pageTitle, agency?.name]);

  const quick = [
    caps.assign && { l: 'Content', i: Clapperboard, f: () => ed.open('content') },
    { l: 'Task', i: CheckSquare, f: () => ed.open('task') },
    { l: 'Reminder', i: AlarmClock, f: () => ed.open('reminder') },
    caps.staff && { l: 'Calendar event', i: CalendarPlus, f: () => ed.open('event') },
    caps.leads && { l: 'Lead', i: Target, f: () => ed.open('lead') },
    caps.clients && { l: 'Client', i: Building2, f: () => ed.open('client') },
    caps.money && { l: 'Invoice', i: Receipt, f: () => (location.href = '/money/invoice/new') },
    caps.money && { l: 'Expense', i: Wallet, f: () => ed.open('expense') },
    caps.users && { l: 'Invite person', i: UserPlus, f: () => (location.href = '/settings?tab=users&invite=1') },
  ].filter(Boolean) as any[];

  const mob = nav.filter((n) => ['/home', '/my-work', '/calendar', '/work', '/inbox'].includes(n.href)).slice(0, 4);

  return (
    <div className="app">
      <aside className="rail" aria-label="Main">
        <div className="brand">
          <div className="mk">{app.settings.logo ? <img src={app.settings.logo} alt="" /> : (agency?.name || 'A')[0]}</div>
          <div><b className="ell">{agency?.name || 'Agency OS'}</b><small>{role ? ROLE_LABEL[role] : 'Super admin'}</small></div>
        </div>
        {app.memberships.length > 1 && (
          <select className="agsel" aria-label="Switch agency" value={agency?.id || ''} onChange={(e) => { app.setAgency(e.target.value); location.href = '/'; }}>
            {app.memberships.map((m) => <option key={m.agency_id} value={m.agency_id}>{m.agency.name}</option>)}
          </select>
        )}
        <nav className="nav">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={current?.href === n.href ? 'on' : ''} aria-current={current?.href === n.href ? 'page' : undefined} title={n.label}>
              <n.icon /><span className="lbl2">{n.label}</span>{!!n.badge && <span className="badge">{n.badge}</span>}
            </Link>
          ))}
        </nav>
        <div className="me">
          <Avatar name={profile?.full_name} src={profile?.avatar_url} />
          <div className="ell"><b className="ell">{profile?.full_name}</b><small className="ell">{profile?.email}</small></div>
          <button onClick={app.signOut} aria-label="Log out" title="Log out"><LogOut /></button>
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <h1>{pageTitle}</h1>
          {saving > 0 && <span className="chip warn" role="status" aria-live="polite">Saving…</span>}
          {actions}
          <button className="searchbtn" onClick={() => setCmd(true)}><Search />Search or run a command<kbd>⌘K</kbd></button>
          <Link href="/inbox" className="btn icon ghost bell" aria-label={`Inbox, ${unread.length} unread`}><Bell />{unread.length > 0 && <span className="n">{unread.length}</span>}</Link>
          <div style={{ position: 'relative' }}>
            <button className="btn pri" onClick={() => setMenu((v) => !v)} aria-haspopup="true" aria-expanded={menu}><Plus />New</button>
            {menu && <QuickMenu items={quick} close={() => setMenu(false)} />}
          </div>
        </header>
        <header className="mtop">
          <div className="brand" style={{ padding: 0 }}><div className="mk">{(agency?.name || 'A')[0]}</div></div>
          <h1>{pageTitle}</h1>
          {saving > 0 && <span className="chip warn" role="status">Saving…</span>}
          <button className="btn icon" onClick={() => setCmd(true)} aria-label="Search"><Search /></button>
          <Link href="/inbox" className="btn icon bell" aria-label="Inbox"><Bell />{unread.length > 0 && <span className="n">{unread.length}</span>}</Link>
        </header>
        <main className="page">{children}</main>
      </div>

      <nav className="bnav" aria-label="Main">
        {mob.map((n) => <Link key={n.href} href={n.href} className={current?.href === n.href ? 'on' : ''}><n.icon />{n.label}</Link>)}
        <button onClick={() => setMore(true)}><Ellipsis />More</button>
      </nav>
      <button className="fab" aria-label="New" onClick={() => setMenu((v) => !v)}><Plus /></button>
      {menu && <div className="mobquick" />}
      <Modal open={more} onClose={() => setMore(false)}>
        <h2>More</h2>
        <div style={{ display: 'grid', gap: 6 }}>
          {nav.filter((n) => !mob.includes(n)).map((n) => <Link key={n.href} href={n.href} className="btn" style={{ justifyContent: 'flex-start', minHeight: 48 }} onClick={() => setMore(false)}><n.icon />{n.label}</Link>)}
          <button className="btn" style={{ justifyContent: 'flex-start', minHeight: 48 }} onClick={app.signOut}><LogOut />Log out</button>
        </div>
      </Modal>
      {cmd && <CommandBar close={() => setCmd(false)} nav={nav} quick={quick} />}
    </div>
  );
}

function QuickMenu({ items, close }: { items: any[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const t = setTimeout(() => document.addEventListener('click', h), 0);
    document.addEventListener('keydown', k);
    ref.current?.querySelector('button')?.focus();
    return () => { clearTimeout(t); document.removeEventListener('click', h); document.removeEventListener('keydown', k); };
  }, [close]);
  return (
    <div className="menu" ref={ref} role="menu" style={{ position: 'fixed', top: 60, right: 16 }}>
      {items.map((q) => <button key={q.l} role="menuitem" onClick={() => { close(); q.f(); }}><q.i />{q.l}</button>)}
    </div>
  );
}

function CommandBar({ close, nav, quick }: { close: () => void; nav: NavItem[]; quick: any[] }) {
  const { agency, caps } = useApp();
  const r = useRouter();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<any[]>([]);
  const [sel, setSel] = useState(0);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const term = q.trim();
      const base: any[] = [
        ...quick.filter((x) => !term || ('new ' + x.l).toLowerCase().includes(term.toLowerCase())).map((x) => ({ g: 'Create', l: 'New ' + x.l.toLowerCase(), i: x.i, run: x.f })),
        ...nav.filter((n) => !term || n.label.toLowerCase().includes(term.toLowerCase())).map((n) => ({ g: 'Go to', l: n.label, i: n.icon, run: () => r.push(n.href) })),
      ];
      if (term.length >= 2 && agency) {
        const c = sb(); const like = `%${term}%`;
        const qs: Promise<any>[] = [
          c.from('content').select('id,title,stage').eq('agency_id', agency.id).ilike('title', like).limit(6) as any,
          c.from('tasks').select('id,title,status').eq('agency_id', agency.id).ilike('title', like).limit(5) as any,
          c.from('docs').select('id,title').eq('agency_id', agency.id).ilike('title', like).limit(5) as any,
        ];
        if (caps.clients) qs.push(c.from('clients').select('id,name').eq('agency_id', agency.id).ilike('name', like).limit(5) as any);
        if (caps.leads) qs.push(c.from('leads').select('id,company,stage').eq('agency_id', agency.id).ilike('company', like).limit(5) as any);
        const out = await Promise.all(qs);
        out[0].data?.forEach((x: any) => base.push({ g: 'Content', l: x.title, i: Clapperboard, sub: x.stage, run: () => r.push('/work/' + x.id) }));
        out[1].data?.forEach((x: any) => base.push({ g: 'Tasks', l: x.title, i: CheckSquare, sub: x.status, run: () => r.push('/tasks?open=' + x.id) }));
        out[2].data?.forEach((x: any) => base.push({ g: 'Docs', l: x.title, i: FileText, run: () => r.push('/docs/' + x.id) }));
        out[3]?.data?.forEach((x: any) => base.push({ g: 'Clients', l: x.name, i: Building2, run: () => r.push('/clients/' + x.id) }));
        out[4]?.data?.forEach((x: any) => base.push({ g: 'Leads', l: x.company, i: Target, sub: x.stage, run: () => r.push('/leads?open=' + x.id) }));
      }
      if (live) { setRes(base); setSel(0); }
    }, 140);
    return () => { live = false; clearTimeout(t); };
  }, [q, agency, caps, nav, quick, r]);
  const go = (x: any) => { close(); x.run(); };
  let lastG = '';
  return (
    <div className="cmdk" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="box" role="dialog" aria-label="Command bar">
        <input autoFocus placeholder="Search clients, content, tasks, docs… or type a command" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(res.length - 1, s + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            if (e.key === 'Enter' && res[sel]) go(res[sel]);
          }} />
        <div className="res">
          {res.length === 0 && <div className="empty">Nothing matches “{q}”</div>}
          {res.map((x, i) => {
            const head = x.g !== lastG ? <div className="grp">{x.g}</div> : null; lastG = x.g;
            return <React.Fragment key={x.g + x.l + i}>{head}<button className={cx(i === sel && 'sel')} onMouseEnter={() => setSel(i)} onClick={() => go(x)}><x.i />{x.l}{x.sub && <small>{x.sub}</small>}</button></React.Fragment>;
          })}
        </div>
      </div>
    </div>
  );
}

/** show a page only to roles that may use it */
export function RoleGate({ cap, children }: { cap: string; children: React.ReactNode }) {
  const { caps } = useApp();
  if (!caps[cap]) return (
    <div className="card"><div className="empty"><Shield /><b>Not available for your role</b>
      <span>This page is for owners and managers. Your work is in My Work.</span>
      <Link className="btn pri" href="/my-work">Open My Work</Link></div></div>
  );
  return <>{children}</>;
}
