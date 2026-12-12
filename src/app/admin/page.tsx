'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Copy, MessageCircle, Pause, Play, LogIn, Trash2, RefreshCw, Building2 } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Drawer, Modal, Empty, Chip, confirmBox } from '@/components/ui';
import { useApp } from '@/lib/store';
import { api } from '@/lib/supabase';
import { ago, fdateY } from '@/lib/utils';

export default function Admin() {
  return <Shell title="Super admin"><Console /></Shell>;
}

function Console() {
  const { caps, toast, reloadMe, setAgency } = useApp();
  const [list, setList] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ name: '', owner_name: '', owner_email: '', note: '' });
  const [made, setMade] = useState<any>(null);
  const [open, setOpen] = useState<any>(null);

  const load = useCallback(async () => {
    try { const d = await api('/api/admin/agencies', undefined, 'GET'); setList(d.agencies); setErr(''); }
    catch (e: any) { setErr(e.message); setList([]); }
  }, []);
  useEffect(() => { if (caps.superAdmin) load(); }, [caps.superAdmin, load]);
  if (!caps.superAdmin) return <Empty title="Super admin only" text="This console is only for the platform owner." />;

  const create = async () => {
    if (!f.name || !f.owner_email) return toast('Agency name and owner email are needed', true);
    try { const d = await api('/api/admin/agencies', f); setMade(d); setCreating(false); setF({ name: '', owner_name: '', owner_email: '', note: '' }); load(); if (d.added) reloadMe(); }
    catch (e: any) { toast(e.message, true); }
  };
  const act = async (id: string, action: string, msg: string) => {
    try { await api('/api/admin/agencies', { id, action }, 'PATCH'); toast(msg, false); await load(); if (action === 'join' || action === 'leave') await reloadMe(); }
    catch (e: any) { toast(e.message, true); }
  };
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('Link copied', false); } catch { toast('Copy failed: select the link and copy it', true); } };
  const ags = list || [];
  const active = ags.filter((a) => a.status === 'active');
  const totals = { agencies: ags.length, active: active.length, users: ags.reduce((s, a) => s + a.stats.members, 0), content: ags.reduce((s, a) => s + a.stats.contentMonth, 0), logins: ags.reduce((s, a) => s + a.stats.logins7, 0) };

  return (
    <>
      <div className="pagehead">
        <div><h1>Agencies on your platform</h1><p>Create a workspace, invite its owner, and watch how each pilot is going.</p></div>
        <div className="row grow"><button className="btn" onClick={load}><RefreshCw />Refresh</button><button className="btn pri" onClick={() => setCreating(true)}><Plus />New agency</button></div>
      </div>
      {err && <div className="note bad">{err}</div>}
      <div className="figs">
        <div className="fig hero"><div className="l">Agencies</div><div className="v">{totals.agencies}</div><div className="s">{totals.active} active</div></div>
        <div className="fig"><div className="l">People</div><div className="v">{totals.users}</div><div className="s">across all workspaces</div></div>
        <div className="fig"><div className="l">Content this month</div><div className="v">{totals.content}</div><div className="s">items created</div></div>
        <div className="fig"><div className="l">Logins, last 7 days</div><div className="v">{totals.logins}</div><div className="s">all agencies</div></div>
        <div className="fig"><div className="l">Paused</div><div className="v">{ags.length - active.length}</div><div className="s">workspaces</div></div>
      </div>
      {list === null ? <div className="loading">Loading agencies…</div> : !ags.length ? (
        <div className="card"><Empty title="No agencies yet" text="Create your own agency first, then the three pilot agencies."><button className="btn pri" onClick={() => setCreating(true)}><Plus />New agency</button></Empty></div>
      ) : (
        <div className="card"><div className="tw"><table className="stack">
          <thead><tr><th>Agency</th><th>Owner</th><th className="r">People</th><th className="r">Clients</th><th className="r">Content (month)</th><th className="r">Invoices</th><th className="r">Logins 7d</th><th>Last active</th><th>Status</th></tr></thead>
          <tbody>{ags.map((a) => (
            <tr key={a.id} className="link" onClick={() => setOpen(a)}>
              <td data-l="Agency"><b>{a.name}</b><div className="small muted">since {fdateY(a.created_at.slice(0, 10))}</div></td>
              <td data-l="Owner">{a.owners[0]?.profile?.full_name || (a.pending.find((p: any) => p.role === 'owner') ? <Chip tone="warn">Invite pending</Chip> : '—')}</td>
              <td className="r" data-l="People">{a.stats.members}</td><td className="r" data-l="Clients">{a.stats.clients}</td>
              <td className="r" data-l="Content">{a.stats.contentMonth}</td><td className="r" data-l="Invoices">{a.stats.invoices}</td><td className="r" data-l="Logins 7d">{a.stats.logins7}</td>
              <td data-l="Last active">{a.last_activity || a.last_login ? ago(a.last_activity || a.last_login) : <span className="muted">Never</span>}</td>
              <td data-l="Status"><Chip tone={a.status === 'active' ? 'good' : 'warn'}>{a.status === 'active' ? 'Active' : 'Paused'}</Chip></td>
            </tr>))}</tbody>
        </table></div></div>
      )}

      <ResetCodes />

      <Modal open={creating} onClose={() => setCreating(false)}>
        <h2>New agency workspace</h2>
        <div className="fld"><label htmlFor="an">Agency name *</label><input id="an" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="grid2">
          <div className="fld"><label htmlFor="on">Owner name</label><input id="on" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })} /></div>
          <div className="fld"><label htmlFor="oe">Owner email *</label><input id="oe" type="email" value={f.owner_email} onChange={(e) => setF({ ...f, owner_email: e.target.value })} /></div>
        </div>
        <div className="fld"><label htmlFor="nt">Note (only you see this)</label><input id="nt" placeholder="Pilot, Dec–Jan" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <p className="small muted">To run your own agency here too, create it with your own email as owner.</p>
        <div className="acts"><button className="btn" onClick={() => setCreating(false)}>Cancel</button><button className="btn pri" onClick={create}><Building2 />Create and invite owner</button></div>
      </Modal>

      <Modal open={!!made} onClose={() => setMade(null)}>
        <h2>{made?.agency?.name} is ready</h2>
        <p className="muted">{made?.added ? 'The owner already had an Agency OS account, so the workspace was added to it. They log in as usual and pick it from the workspace menu. Login link:' : made?.emailed ? 'The owner invite was emailed. You can also send the link yourself:' : 'Email is not set up yet, so send this invite link to the owner yourself:'}</p>
        <input readOnly value={made?.link || ''} onFocus={(e) => e.target.select()} />
        <div className="acts">
          <button className="btn" onClick={() => copy(made.link)}><Copy />Copy link</button>
          <a className="btn" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`Your Agency OS workspace for ${made?.agency?.name} is ready. Set your password here: ${made?.link}`)}`}><MessageCircle />Send on WhatsApp</a>
          <button className="btn pri" onClick={() => setMade(null)}>Done</button>
        </div>
      </Modal>

      <Drawer open={!!open} title={open?.name} onClose={() => setOpen(null)} foot={open && <>
        <button className="btn ghost danger" onClick={async () => { if (await confirmBox(`Delete ${open.name} and all its data?`, 'Delete agency')) { await act(open.id, 'delete', 'Agency deleted'); setOpen(null); } }}><Trash2 />Delete</button>
        {open.status === 'active' ? <button className="btn" onClick={() => act(open.id, 'pause', 'Workspace paused').then(() => setOpen(null))}><Pause />Pause</button>
          : <button className="btn" onClick={() => act(open.id, 'activate', 'Workspace active').then(() => setOpen(null))}><Play />Activate</button>}
        <button className="btn pri grow" onClick={async () => { await act(open.id, 'join', 'You joined as support admin'); setAgency(open.id); location.href = '/home'; }}><LogIn />Open workspace</button>
      </>}>
        {open && <>
          {open.note && <div className="note">{open.note}</div>}
          <div className="stats">
            {[['People', open.stats.members], ['Clients', open.stats.clients], ['Leads', open.stats.leads], ['Content (all)', open.stats.content], ['Content (month)', open.stats.contentMonth], ['Tasks', open.stats.tasks], ['Invoices', open.stats.invoices], ['Docs', open.stats.docs], ['Logins 7d', open.stats.logins7]].map(([l, v]) => <div key={l as string} className="stat"><div className="l">{l}</div><div className="v">{v}</div></div>)}
          </div>
          <div className="sec"><h3>Owners</h3>{open.owners.length ? open.owners.map((o: any, i: number) => <div key={i}>{o.profile?.full_name} <span className="muted small">{o.profile?.email}</span></div>) : <span className="muted small">No owner has joined yet.</span>}</div>
          <div className="sec"><h3>Pending invites</h3>
            {open.pending.length ? open.pending.map((p: any) => {
              const link = `${location.origin}/invite/${p.token}`;
              return <div key={p.token} className="row"><span>{p.email} <span className="chip mute">{p.role}</span></span><button className="btn sm grow" onClick={() => copy(link)}><Copy />Copy link</button></div>;
            }) : <span className="muted small">None.</span>}
          </div>
          <p className="small muted">“Open workspace” adds you to this agency as a support admin so you can help them. You can leave from Settings → Users afterwards.</p>
        </>}
      </Drawer>
    </>
  );
}

function ResetCodes() {
  const { toast } = useApp();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<any>(null);
  const make = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setOut(null);
    try { setOut(await api('/api/admin/reset-code', { email })); } catch (er: any) { toast(er.message, true); }
    setBusy(false);
  };
  const msg = out ? `Your Agency OS password reset code is ${out.code}. Open ${location.origin}/login, tap "Forgot password?", enter your email (${out.email}), this code and a new password. The code works once and expires within a day.` : '';
  return (
    <div className="card pad col" style={{ maxWidth: 720 }}>
      <h3>Reset someone's password</h3>
      <p className="small muted">Make a one-time reset code and send it to the person. They enter it on the login page under "Forgot password?". A code works once and expires within a day. To reset your own password, use your passkey there.</p>
      <form className="row" onSubmit={make}>
        <input type="email" required placeholder="person@agency.com" aria-label="Their email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        <button className="btn pri" disabled={busy}>{busy ? 'Making…' : 'Make reset code'}</button>
      </form>
      {out && <div className="note good col">
        <span>Reset code for <b>{out.name}</b>:</span>
        <b className="num" style={{ fontSize: 26, letterSpacing: '.15em' }}>{out.code}</b>
        <div className="row">
          <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(msg); toast('Message copied', false); }}><Copy />Copy message</button>
          <a className="btn sm" href={'https://wa.me/?text=' + encodeURIComponent(msg)} target="_blank" rel="noopener"><MessageCircle />Send on WhatsApp</a>
        </div>
      </div>}
    </div>
  );
}
