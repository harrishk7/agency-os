'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, LayoutGrid, List } from 'lucide-react';
import { Shell, RoleGate } from '@/components/shell';
import { Empty, Chip, Track, Seg } from '@/components/ui';
import { useEditors } from '@/components/editors';
import { useMemberMap } from '@/components/bits';
import { useApp, useRows } from '@/lib/store';
import { useMoney } from '@/lib/money';
import { inr, sum, thisMonth, fdate, localDate, today, addDays } from '@/lib/utils';

export default function Clients() { return <Shell title="Clients"><RoleGate cap="clients"><C /></RoleGate></Shell>; }

function C() {
  const { caps } = useApp();
  const r = useRouter();
  const ed = useEditors();
  const mm = useMemberMap();
  const m = useMoney();
  const { rows: clients } = useRows('clients', { order: 'name', asc: true });
  const { rows: content } = useRows('content');
  const [q, setQ] = useState('');
  const [view, setView] = useState('table');
  const [status, setStatus] = useState('active');
  const ym = thisMonth(), t = today();
  const health = useMemo(() => {
    const h: Record<string, { done: number; target: number }> = {};
    clients.forEach((c: any) => {
      const items = content.filter((x: any) => x.client_id === c.id && (localDate(x.publish_at) || '').startsWith(ym));
      h[c.id] = { done: items.filter((x: any) => x.stage === 'published').length, target: sum(Object.values(c.monthly_target || {}), (v: any) => v) || items.length };
    });
    return h;
  }, [clients, content, ym]);
  const list = clients.filter((c: any) => (!status || c.status === status) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  const active = clients.filter((c: any) => c.status === 'active');
  return (
    <>
      <div className="bar">
        <input className="q" type="search" placeholder="Filter clients" aria-label="Filter clients" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">Active</option><option value="paused">Paused</option><option value="churned">Churned</option><option value="">All</option></select>
        <Seg value={view} onChange={setView} options={[['table', <><List />Table</>], ['cards', <><LayoutGrid />Cards</>]]} />
        <span className="muted small">{active.length} active{caps.money ? ` · ${inr(sum(active.filter((c: any) => c.contract === 'retainer'), (c: any) => c.retainer))}/mo in retainers` : ''}</span>
        <button className="btn pri grow" onClick={() => ed.open('client')}><Plus />Add client</button>
      </div>
      {!clients.length ? <div className="card"><Empty title="No clients yet" text="Add a client directly, or win a lead to create one automatically."><button className="btn pri" onClick={() => ed.open('client')}><Plus />Add client</button></Empty></div>
        : view === 'table' ? (
          <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Client</th><th>This month</th><th>Contract</th>{caps.money && <><th className="r">Retainer</th><th className="r">Owes you</th></>}<th>Renewal</th><th>Owner</th></tr></thead><tbody>
            {list.map((c: any) => { const h = health[c.id]; const pct = h.target ? (h.done / h.target) * 100 : 0; const ow = m.clientOwes(c.id);
              return <tr key={c.id} className="link" onClick={() => r.push('/clients/' + c.id)}>
                <td data-l="Client"><span className="row nw"><span className="dot" style={{ background: c.color }} /><b>{c.name}</b></span><div className="small muted">{c.industry || c.ig_handle || ''}</div></td>
                <td data-l="This month" style={{ minWidth: 150 }}><div className="row nw"><Track pct={pct} tone={pct >= 60 ? 'good' : pct >= 30 ? 'warn' : 'bad'} /><span className="small num">{h.done}/{h.target}</span></div></td>
                <td data-l="Contract">{c.contract}</td>
                {caps.money && <><td className="r" data-l="Retainer">{c.retainer ? inr(c.retainer) : ''}</td><td className="r" data-l="Owes" style={ow ? { color: 'var(--bad)', fontWeight: 600 } : undefined}>{ow ? inr(ow) : '—'}</td></>}
                <td data-l="Renewal">{c.renewal_date ? <Chip tone={c.renewal_date <= addDays(t, 30) ? 'warn' : 'mute'}>{fdate(c.renewal_date)}</Chip> : ''}</td>
                <td data-l="Owner">{mm[c.owner_id]?.name || ''}</td></tr>; })}
          </tbody></table></div></div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 14 }}>
            {list.map((c: any) => { const h = health[c.id]; const pct = h.target ? (h.done / h.target) * 100 : 0;
              return <button key={c.id} className="card pad col" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }} onClick={() => r.push('/clients/' + c.id)}>
                <span className="row nw"><span className="ib" style={{ background: c.color, color: '#fff' }}><b>{c.name[0]}</b></span><span><b>{c.name}</b><div className="small muted">{c.industry || c.contract}</div></span></span>
                <Track pct={pct} tone={pct >= 60 ? 'good' : pct >= 30 ? 'warn' : 'bad'} /><span className="small muted">{h.done} of {h.target} delivered this month{caps.money && c.retainer ? ` · ${inr(c.retainer)}/mo` : ''}</span>
              </button>; })}
          </div>
        )}
    </>
  );
}
