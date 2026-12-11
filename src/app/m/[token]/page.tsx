'use client';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { MoodTile } from '@/components/moodboard';

export default function SharedMood() {
  const { token } = useParams<{ token: string }>();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [tag, setTag] = useState('');
  const [view, setView] = useState<any>(null);
  useEffect(() => { fetch('/api/share?token=' + encodeURIComponent(token)).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setD(j))).catch(() => setErr('Could not load this board.')); }, [token]);
  const tags = useMemo(() => [...new Set((d?.items || []).flatMap((r: any) => r.tags || []))].sort() as string[], [d]);
  if (err) return <main className="pub"><div className="pubbox"><h1>Link not available</h1><p className="muted">{err}</p></div></main>;
  if (!d) return <main className="pub"><p className="muted">Loading…</p></main>;
  const list = d.items.filter((r: any) => !tag || (r.tags || []).includes(tag));
  return (
    <main className="pub wide">
      <header className="row" style={{ marginBottom: 18 }}>
        {d.logo && <img src={d.logo} alt="" style={{ height: 36, borderRadius: 8 }} />}
        <div style={{ flex: 1 }}><div className="small muted">{d.agency}</div><h1 style={{ margin: 0 }}>{d.client?.name} · Mood board</h1></div>
      </header>
      {tags.length > 0 && <div className="chips" style={{ marginBottom: 14 }}>{tags.map((t) => <button key={t} className={'chipbtn' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}</div>}
      {list.length ? <div className="mood">{list.map((r: any) => <div key={r.id} className={'mi mi-' + r.kind}><button className="mibody" onClick={() => setView(r)} aria-label={'Open ' + (r.title || r.kind)}><MoodTile r={r} /></button></div>)}</div> : <p className="muted">Nothing on this board yet.</p>}
      {view && <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setView(null); }}><div className="box wide" role="dialog" aria-modal="true">
        <div className="row"><h3 style={{ margin: 0, flex: 1 }}>{view.title || ''}</h3><button className="btn sm" onClick={() => setView(null)}>Close</button></div>
        <MoodTile r={view} big />{view.note && <p>{view.note}</p>}{view.url && <a className="btn" href={view.url} target="_blank" rel="noopener">Open original</a>}
      </div></div>}
    </main>
  );
}
