'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Check, Kanban, List } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Seg, Empty, Chip } from '@/components/ui';
import { useEditors, useClientList } from '@/components/editors';
import { useMemberMap, Person } from '@/components/bits';
import { useApp, useDb, useRows } from '@/lib/store';
import { today, addDays, fdate, cx } from '@/lib/utils';
import { Suspense } from 'react';

export default function Tasks() { return <Shell title="Tasks"><Suspense><T /></Suspense></Shell>; }

const ST = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];
const PT: Record<string, string> = { urgent: 'bad', high: 'acc', normal: 'mute', low: 'mute' };

function T() {
  const { caps, profile } = useApp();
  const ed = useEditors();
  const db = useDb();
  const mm = useMemberMap();
  const clients = useClientList();
  const sp = useSearchParams();
  const { rows } = useRows('tasks', { order: 'due_date', asc: true });
  const [view, setView] = useState('list');
  const [who, setWho] = useState(caps.staff ? 'all' : 'me');
  const [cl, setCl] = useState('');
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => { const o = sp.get('open'); if (o) ed.open('task', { id: o }); /* eslint-disable-next-line */ }, [sp]);
  const t = today();
  const list = rows.filter((x: any) => (who === 'all' || x.assignee_id === profile?.id || (who === 'mine-created' && x.created_by === profile?.id)) && (!cl || x.client_id === cl));
  const open = list.filter((x: any) => x.status !== 'done');
  const groups: [string, any[]][] = [
    ['Overdue', open.filter((x: any) => x.due_date && x.due_date < t)],
    ['Today', open.filter((x: any) => x.due_date === t)],
    ['Next 7 days', open.filter((x: any) => x.due_date && x.due_date > t && x.due_date <= addDays(t, 7))],
    ['Later', open.filter((x: any) => x.due_date && x.due_date > addDays(t, 7))],
    ['No date', open.filter((x: any) => !x.due_date)],
    ['Done recently', list.filter((x: any) => x.status === 'done').slice(0, 15)],
  ];
  const done = (x: any) => db.update('tasks', x.id, { status: x.status === 'done' ? 'todo' : 'done', done_at: x.status === 'done' ? null : new Date().toISOString() }, true);
  const Row = ({ x }: { x: any }) => {
    const cls = x.checklist || []; const cd = cls.filter((c: any) => c.done).length;
    return (
      <div className="li" style={{ cursor: 'default' }}>
        <button className={cx('btn sm icon', x.status === 'done' && 'dark')} aria-label={x.status === 'done' ? 'Mark not done' : 'Mark done'} onClick={() => done(x)}><Check /></button>
        <button style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0 }} onClick={() => ed.open('task', { id: x.id })}>
          <div className="t ell" style={{ textDecoration: x.status === 'done' ? 'line-through' : 'none' }}>{x.title}</div>
          <div className="m ell">{[clients.find((c: any) => c.id === x.client_id)?.name, cls.length ? `${cd}/${cls.length} checklist` : '', x.repeat ? 'Repeats ' + x.repeat : ''].filter(Boolean).join(' · ')}</div>
        </button>
        <span className="row nw">{x.priority !== 'normal' && <Chip tone={PT[x.priority]}>{x.priority}</Chip>}{x.due_date && <Chip tone={x.due_date < t && x.status !== 'done' ? 'bad' : 'mute'}>{fdate(x.due_date)}</Chip>}<Person id={x.assignee_id} map={mm} /></span>
      </div>
    );
  };
  return (
    <>
      <div className="bar">
        <Seg value={view} onChange={setView} options={[['list', <><List />List</>], ['board', <><Kanban />Board</>]]} />
        <select aria-label="Whose tasks" value={who} onChange={(e) => setWho(e.target.value)}>{caps.staff && <option value="all">Everyone</option>}<option value="me">Assigned to me</option><option value="mine-created">Created by me</option></select>
        <select aria-label="Client" value={cl} onChange={(e) => setCl(e.target.value)}><option value="">All clients</option>{clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="btn pri grow" onClick={() => ed.open('task')}><Plus />Task</button>
      </div>
      {!rows.length ? <div className="card"><Empty title="No tasks yet" text="For work that isn't content: collect brand assets, renew Canva, call the CA. Assign them and set reminders."><button className="btn pri" onClick={() => ed.open('task')}><Plus />Add a task</button></Empty></div>
        : view === 'list' ? groups.filter(([, xs]) => xs.length).map(([g, xs]) => (
          <div key={g} className="card"><div className="hd"><h2>{g}</h2><span className="muted small">{xs.length}</span></div><div className="bd"><div className="list">{xs.map((x: any) => <Row key={x.id} x={x} />)}</div></div></div>
        )) : (
          <div className="board" style={{ gridAutoColumns: 'minmax(260px,1fr)' }}>{ST.map(([k, l]) => (
            <section key={k} className={cx('colm', over === k && 'over')} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); db.update('tasks', id, { status: k, done_at: k === 'done' ? new Date().toISOString() : null }, true); }}>
              <h3>{l}<span className="n">{list.filter((x: any) => x.status === k).length}</span></h3>
              {list.filter((x: any) => x.status === k).map((x: any) => (
                <button key={x.id} className="kc" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', x.id)} onClick={() => ed.open('task', { id: x.id })}>
                  <span className="t">{x.title}</span><span className="f">{x.due_date && <Chip tone={x.due_date < t && k !== 'done' ? 'bad' : 'mute'}>{fdate(x.due_date)}</Chip>}{x.priority !== 'normal' && <Chip tone={PT[x.priority]}>{x.priority}</Chip>}<Person id={x.assignee_id} map={mm} /></span>
                </button>))}
            </section>))}</div>
        )}
    </>
  );
}
