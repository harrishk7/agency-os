'use client';
import { PasswordInput } from '@/components/ui';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, UserPlus, Copy, MessageCircle, Trash2, Plus, Ban, RotateCcw, LogOut, KeyRound, Download, ImagePlus, X, Mail } from 'lucide-react';
import { uploadImage } from '@/components/moodboard';
import { designOf, TEMPLATES, INV_COLORS, SHOW } from '@/lib/invoice';
import { Shell } from '@/components/shell';
import { Tabs, Form, Modal, Chip, Avatar, Empty, confirmBox, F } from '@/components/ui';
import { useClientList } from '@/components/editors';
import { useApp, useDb, useRows } from '@/lib/store';
import { sb, api } from '@/lib/supabase';
import { STATES, ROLES, ROLE_LABEL, UNITS, ago, fdateY, specialDays, inr, today } from '@/lib/utils';

export default function Settings() { return <Shell title="Settings"><Suspense><S /></Suspense></Shell>; }

function S() {
  const { caps } = useApp();
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') || (caps.settings ? 'agency' : 'profile'));
  const tabs: [string, string][] = [
    ...(caps.settings ? [['agency', 'Agency & letterhead'], ['users', 'Users & permissions'], ['services', 'Services'], ['festivals', 'Festivals'], ['data', 'Data']] as [string, string][] : []),
    ['profile', 'My profile'], ['notifications', 'Notifications'],
  ];
  return (
    <>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'agency' && caps.settings && <Agency />}
      {tab === 'users' && caps.users && <Users openInvite={sp.get('invite') === '1'} />}
      {tab === 'services' && caps.settings && <Services />}
      {tab === 'festivals' && caps.settings && <Festivals />}
      {tab === 'data' && caps.settings && <Data />}
      {tab === 'profile' && <Profile />}
      {tab === 'notifications' && <Notifications />}
    </>
  );
}

function Agency() {
  const { agency, settings, toast, reloadMe } = useApp();
  const [s, setS] = useState<any>({ ...settings, name: agency.name });
  const fs: F[] = [
    { k: 'name', l: 'Agency name', req: true }, { k: 'legal_name', l: 'Legal name (on invoices)' },
    { k: 'address', l: 'Address', t: 'textarea', w: 'full', rows: 2 }, { k: 'phones', l: 'Phone numbers' }, { k: 'email', l: 'Email', t: 'email' },
    { k: 'logo', l: 'Logo image link', w: 'full', ph: 'https://… (PNG or JPG)', h: 'Shown in the sidebar, invoices and the lead form.' },
    { k: 'state', l: 'Your state (for GST)', t: 'select', o: STATES }, { k: 'gstin', l: 'GSTIN' },
    { k: 'gst', l: 'GST registered: add tax lines to invoices', t: 'check', w: 'full' },
    { k: 'bank', l: 'Bank details for invoices', t: 'textarea', w: 'full', rows: 2, ph: 'Account name, number, IFSC, branch' }, { k: 'upi', l: 'UPI ID' },
    { k: 'inv_prefix', l: 'Invoice prefix', h: 'Numbers read PREFIX/26-27/001 and restart each April.' }, { k: 'pay_days', l: 'Payment terms (days)', t: 'number' },
    { k: 'rev_limit', l: 'Revision rounds included', t: 'number' },
    { k: 'inv_notes', l: 'Default note on invoices', t: 'textarea', w: 'full', rows: 2 },
    { k: 'manager_money', l: 'Managers can see money (invoices, expenses, profit)', t: 'check', w: 'full' },
  ];
  const save = async () => {
    if (!s.name?.trim()) return toast('Agency name is required', true);
    const { name, ...rest } = s;
    const { error } = await sb().from('agencies').update({ name, settings: { ...(agency.settings || {}), ...rest, automations: agency.settings?.automations || rest.automations } }).eq('id', agency.id);
    if (error) toast(error.message, true); else { toast('Settings saved', false); reloadMe(); }
  };
  return <div className="col" style={{ maxWidth: 860 }}>
    <div className="card pad col"><Form fields={fs} value={s} onChange={(v: any) => setS(!s.gstin?.trim() && v.gstin?.trim() && !v.gst ? { ...v, gst: true } : v)} />
      {s.gstin?.trim() && !s.gst && <div className="note warn small">You've entered a GSTIN but GST is off, so invoices will print your GSTIN without charging GST. Tick “GST registered” if you charge GST.</div>}
      {s.gstin?.trim() && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(s.gstin.trim()) && <div className="note warn small">That GSTIN doesn't look right: it should be 15 characters, like 33ABCDE1234F1Z5.</div>}
      <div className="row"><UploadBtn label="Upload logo" folder="brand" onDone={(url) => setS({ ...s, logo: url })} />{s.logo && <img src={s.logo} alt="Logo" style={{ height: 36, borderRadius: 6 }} />}</div>
      <div className="row"><button className="btn pri" onClick={save}><Check />Save settings</button></div></div>
    <InvoiceDesign />
    <EmailCheck />
  </div>;
}

function EmailCheck() {
  const { toast } = useApp();
  const [st, setSt] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/status').then((r) => r.json()).then(setSt).catch(() => {}); }, []);
  const test = async () => { setBusy(true); try { const d = await api('/api/test-email', {}); toast('Test email sent to ' + d.to, false); } catch (e: any) { toast(e.message, true); } setBusy(false); };
  return <div className="card pad col">
    <h3>Email</h3>
    {st && (st.email ? <p className="small">Sending from <b>{st.from}</b> via {st.email_mode === 'smtp' ? 'SMTP' : 'Resend'}. Invites, reminders, weekly summaries and login codes go out by email.</p> : <div className="note warn small">Email isn't set up yet, so invites and reminders only show inside the app. Add SMTP or Resend settings in Vercel (see the README).</div>)}
    <div className="row"><button className="btn" disabled={busy || !st?.email} onClick={test}><Mail />{busy ? 'Sending…' : 'Send me a test email'}</button></div>
  </div>;
}

function UploadBtn({ label, folder, onDone }: { label: string; folder: string; onDone: (url: string) => void }) {
  const { agency, toast } = useApp();
  const [busy, setBusy] = useState(false);
  return <label className="btn sm" style={{ cursor: 'pointer' }}><ImagePlus />{busy ? 'Uploading…' : label}
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { const { url } = await uploadImage(agency.id, f, folder); onDone(url); toast('Uploaded. Remember to save.', false); } catch (er: any) { toast(er.message, true); } setBusy(false); }} /></label>;
}

function InvoiceDesign() {
  const { agency, settings, toast, reloadMe } = useApp();
  const [v, setV] = useState<any>(() => designOf(settings));
  const [field, setField] = useState('');
  const set = (patch: any) => setV({ ...v, ...patch });
  const save = async () => {
    const { error } = await sb().from('agencies').update({ settings: { ...(agency.settings || {}), invoice: v } }).eq('id', agency.id);
    if (error) toast(error.message, true); else { toast('Invoice design saved', false); reloadMe(); }
  };
  return <div className="card pad col">
    <h3>Invoice design</h3>
    <p className="small muted">The default look for every invoice. You can still change any single invoice from its Design panel, and give a client its own template on the client form.</p>
    <div className="tpls">{TEMPLATES.map(([k, l, h]) => <button key={k} type="button" className={'tpl' + (v.template === k ? ' on' : '')} onClick={() => set({ template: k })}><span className={'tplmini t-' + k} style={{ ['--ic' as any]: v.color }}><i /><b /><b /><b /></span><b>{l}</b><span className="tiny muted">{h}</span></button>)}</div>
    <div className="row"><span className="small bold" style={{ minWidth: 60 }}>Colour</span>{INV_COLORS.map((col) => <button key={col} type="button" aria-label={'Colour ' + col} className={'sw' + (v.color.toLowerCase() === col.toLowerCase() ? ' on' : '')} style={{ background: col }} onClick={() => set({ color: col })} />)}<input type="color" aria-label="Custom colour" value={v.color} onChange={(e) => set({ color: e.target.value })} style={{ width: 40, height: 32, padding: 2 }} /></div>
    <div className="row"><span className="small bold" style={{ minWidth: 60 }}>Font</span><div className="seg">{[['sans', 'Sans'], ['serif', 'Serif']].map(([k, l]) => <button key={k} type="button" className={v.font === k ? 'on' : ''} onClick={() => set({ font: k })}>{l}</button>)}</div></div>
    <div className="fld"><span className="small bold">Show on invoice</span><div className="checks">{SHOW.map(([k, l]) => <label key={k} className="chk small"><input type="checkbox" checked={!!v.show[k]} onChange={(e) => set({ show: { ...v.show, [k]: e.target.checked } })} />{l}</label>)}</div></div>
    <div className="grid2">
      <div className="fld"><label htmlFor="ivt">Heading</label><input id="ivt" placeholder={settings.gst ? 'Tax invoice' : 'Invoice'} value={v.title} onChange={(e) => set({ title: e.target.value })} /></div>
      <div className="fld"><label htmlFor="ivf">Footer line</label><input id="ivf" value={v.footer} onChange={(e) => set({ footer: e.target.value })} /></div>
    </div>
    <div className="fld"><label htmlFor="ivtm">Terms</label><textarea id="ivtm" rows={2} placeholder="e.g. 2% monthly interest after the due date. Usage rights transfer on full payment." value={v.terms} onChange={(e) => set({ terms: e.target.value })} /></div>
    <div className="fld"><span className="small bold">Signature</span><div className="row"><UploadBtn label={v.signature_url ? 'Replace signature' : 'Upload signature'} folder="brand" onDone={(url) => set({ signature_url: url, show: { ...v.show, signature: true } })} />{v.signature_url && <><img src={v.signature_url} alt="Signature" style={{ height: 40, background: '#fff', borderRadius: 6, padding: 2 }} /><button className="btn sm ghost" onClick={() => set({ signature_url: '', show: { ...v.show, signature: false } })}>Remove</button></>}</div><span className="tiny muted">A PNG with a transparent background looks best.</span></div>
    <div className="fld"><span className="small bold">Extra fields</span><span className="tiny muted">Boxes you fill per invoice, like PO number or campaign name. They print under the invoice number.</span>
      <div className="row">{(v.fields || []).map((f: string) => <span key={f} className="chip">{f}<button className="btn icon ghost sm" style={{ width: 22, minHeight: 22 }} aria-label={'Remove ' + f} onClick={() => set({ fields: v.fields.filter((x: string) => x !== f) })}><X /></button></span>)}
        <input aria-label="New field name" placeholder="PO number" value={field} onChange={(e) => setField(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && field.trim()) { set({ fields: [...new Set([...(v.fields || []), field.trim()])] }); setField(''); } }} style={{ width: 180 }} />
        <button className="btn sm" disabled={!field.trim()} onClick={() => { set({ fields: [...new Set([...(v.fields || []), field.trim()])] }); setField(''); }}><Plus />Add</button></div></div>
    <div className="row"><button className="btn pri" onClick={save}><Check />Save invoice design</button></div>
  </div>;
}

function Users({ openInvite }: { openInvite: boolean }) {
  const { agency, members, reloadMembers, toast, profile, role: myRole, caps } = useApp();
  const clients = useClientList();
  const { rows: invites, reload } = useRows('invites', { filter: (q) => q.is('accepted_at', null) });
  const { rows: logins } = useRows('login_events', { order: 'created_at' });
  const { rows: audit } = useRows('activity');
  const [inv, setInv] = useState<any>(openInvite ? { role: 'editor', client_ids: [] } : null);
  const [made, setMade] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const [sub, setSub] = useState('people');
  const lastSeen = (uid: string) => logins.find((l: any) => l.user_id === uid)?.created_at;

  const [invErr, setInvErr] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    setInvErr('');
    if (!inv.email?.trim()) return setInvErr('Add their email address.');
    setSending(true);
    try {
      const d = await api('/api/invite', { ...inv, email: inv.email.trim(), agency_id: agency.id });
      if (d.added) { toast(`${d.name} added to ${agency.name}`, false); setInv(null); reloadMembers(); }
      else { setMade({ ...d, name: inv.name, phone: inv.phone, role: inv.role }); setInv(null); reload(); }
    } catch (e: any) { setInvErr(e.message || 'Something went wrong. Try again.'); }
    setSending(false);
  };
  const saveMember = async (ov?: any) => {
    const edit2 = ov || edit;
    const owners = members.filter((m) => m.role === 'owner' && m.status === 'active');
    if (edit2.role !== 'owner' && owners.length === 1 && owners[0].id === edit2.id) return toast('Keep at least one owner', true);
    if (edit2.role === 'owner' && myRole !== 'owner' && !caps.superAdmin) return toast('Only an owner can make someone an owner', true);
    const { error } = await sb().from('memberships').update({ role: edit2.role, client_ids: edit2.client_ids?.length ? edit2.client_ids : null, status: edit2.status }).eq('id', edit2.id);
    if (error) return toast(error.message, true);
    await sb().from('activity').insert({ agency_id: agency.id, action: 'changed access for', entity: 'member', entity_id: edit2.user_id, summary: `${edit2.name} → ${ROLE_LABEL[edit2.role]}${edit2.status === 'deactivated' ? ' (deactivated)' : ''}`, actor_name: profile?.full_name });
    toast('Access updated', false); setEdit(null); reloadMembers();
  };
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('Link copied', false); } catch { toast('Select and copy the link', true); } };
  const PERMS: [string, string[]][] = [
    ['See money (invoices, profit)', ['owner', 'admin', 'manager*']], ['Leads & clients', ['owner', 'admin', 'manager']], ['Assign & approve content', ['owner', 'admin', 'manager']],
    ['Team, payouts & reports', ['owner', 'admin', 'manager']], ['Settings, users, automations', ['owner', 'admin']], ['Own assigned work, versions, comments', ['owner', 'admin', 'manager', 'editor', 'designer', 'writer']],
    ['Calendar', ['owner', 'admin', 'manager', 'editor', 'designer', 'writer']], ['Docs (read team docs, write own)', ['owner', 'admin', 'manager', 'editor', 'designer', 'writer']],
  ];
  return (
    <>
      <div className="bar"><div className="seg">{[['people', 'People'], ['matrix', 'What each role can do'], ['logins', 'Login history'], ['audit', 'Audit log']].map(([k, l]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div>
        <button className="btn pri grow" onClick={() => setInv({ role: 'editor', client_ids: [] })}><UserPlus />Invite person</button></div>
      {sub === 'people' && <>
        <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Name</th><th>Role</th><th>Clients</th><th>Last seen</th><th>Status</th><th /></tr></thead><tbody>
          {members.map((m) => <tr key={m.id}><td data-l="Name"><span className="row nw"><Avatar name={m.name} src={m.profile?.avatar_url} /><span><b>{m.name}</b><div className="small muted">{m.profile?.email}</div></span></span></td>
            <td data-l="Role">{ROLE_LABEL[m.role]}{m.title ? <div className="small muted">{m.title}</div> : null}</td>
            <td data-l="Clients">{m.client_ids?.length ? m.client_ids.map((id: string) => clients.find((c: any) => c.id === id)?.name).filter(Boolean).join(', ') : 'All'}</td>
            <td data-l="Last seen">{lastSeen(m.user_id) ? ago(lastSeen(m.user_id)) : <span className="muted">—</span>}</td>
            <td data-l="Status"><Chip tone={m.status === 'active' ? 'good' : 'mute'}>{m.status}</Chip></td>
            <td className="r">{m.user_id !== profile?.id ? <button className="btn sm" onClick={() => setEdit({ ...m, client_ids: m.client_ids || [] })}>Edit access</button> : m.title === 'Platform support' ? <button className="btn sm" onClick={async () => { await api('/api/admin/agencies', { id: agency.id, action: 'leave' }, 'PATCH'); location.href = '/admin'; }}><LogOut />Leave</button> : <span className="small muted">You</span>}</td></tr>)}
        </tbody></table></div></div>
        {invites.length > 0 && <div className="card"><div className="hd"><h2>Pending invites</h2></div><div className="bd"><div className="list">
          {invites.map((i: any) => { const link = `${location.origin}/invite/${i.token}`; const expired = new Date(i.expires_at) < new Date();
            return <div key={i.id} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}><div className="t">{i.name || i.email}</div><div className="m">{i.email} · {ROLE_LABEL[i.role]} · {expired ? 'expired' : 'expires ' + fdateY(i.expires_at.slice(0, 10))}</div></span>
              {!expired && <button className="btn sm" onClick={() => copy(link)}><Copy />Copy link</button>}
              {!expired && i.phone && <a className="btn sm" target="_blank" rel="noopener" href={`https://wa.me/${String(i.phone).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(`Hi ${i.name || ''}! You're invited to join ${agency.name} on Agency OS as ${ROLE_LABEL[i.role]}. Set up your login here: ${link}`)}`}><MessageCircle />WhatsApp</a>}
              <button className="btn sm ghost danger" aria-label="Cancel invite" onClick={async () => { await sb().from('invites').delete().eq('id', i.id); reload(); }}><Trash2 /></button></div>; })}
        </div></div></div>}
      </>}
      {sub === 'matrix' && <div className="card"><div className="tw"><table><thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r} style={{ textAlign: 'center' }}>{ROLE_LABEL[r]}</th>)}</tr></thead><tbody>
        {PERMS.map(([p, rs]) => <tr key={p}><td>{p}</td>{ROLES.map((r) => <td key={r} style={{ textAlign: 'center' }}>{rs.includes(r) ? <Check style={{ color: 'var(--good)' }} /> : rs.includes(r + '*') ? <span className="small muted">optional</span> : <span className="muted">—</span>}</td>)}</tr>)}
      </tbody></table></div><p className="small muted pad">Editors, designers and writers only ever see content assigned to them, and never see client rates, agency money or other people's pay. You can also limit anyone to specific clients. Managers' money access is switched in Agency & letterhead.</p></div>}
      {sub === 'logins' && <div className="card"><div className="tw"><table className="stack"><thead><tr><th>Who</th><th>When</th><th>Device</th></tr></thead><tbody>
        {logins.slice(0, 100).map((l: any) => <tr key={l.id}><td data-l="Who">{members.find((m) => m.user_id === l.user_id)?.name || '—'}</td><td data-l="When">{new Date(l.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td data-l="Device" className="small muted ell" style={{ maxWidth: 380 }}>{/Mobile|Android|iPhone/.test(l.user_agent) ? 'Phone' : 'Computer'} · {(l.user_agent || '').match(/(Chrome|Safari|Firefox|Edg)\/[\d.]+/)?.[0] || ''}</td></tr>)}
        {!logins.length && <tr><td colSpan={3} className="muted">No logins recorded yet.</td></tr>}</tbody></table></div></div>}
      {sub === 'audit' && <div className="card"><div className="bd"><div className="list">{audit.slice(0, 150).map((a: any) => <div key={a.id} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}><div className="t" style={{ fontWeight: 500 }}><b>{a.actor_name || 'Someone'}</b> {a.action} {a.summary}</div><div className="m">{new Date(a.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></span></div>)}
        {!audit.length && <span className="muted small">Changes like approvals, uploads, invoices and access changes are recorded here.</span>}</div></div></div>}

      <Modal open={!!inv} onClose={() => { setInv(null); setInvErr(''); }}>
        <h2>Invite to {agency.name}</h2>
        {inv && <><Form value={inv} onChange={setInv} fields={[{ k: 'name', l: 'Name' }, { k: 'email', l: 'Email', t: 'email', req: true }, { k: 'phone', l: 'Phone / WhatsApp', t: 'tel' }, { k: 'role', l: 'Role', t: 'select', o: ROLES.filter((r) => r !== 'owner' || myRole === 'owner' || caps.superAdmin).map((r) => [r, ROLE_LABEL[r]]) }]} />
          <div className="fld"><label>Limit to clients (optional)</label><div className="row">{clients.map((c: any) => { const on = inv.client_ids.includes(c.id); return <button key={c.id} type="button" className={'layer' + (on ? ' on' : '')} onClick={() => setInv({ ...inv, client_ids: on ? inv.client_ids.filter((x: string) => x !== c.id) : [...inv.client_ids, c.id] })}>{c.name}</button>; })}{!clients.length && <span className="small muted">No clients yet. Leave empty for all.</span>}</div></div></>}
        <p className="small muted">If this email already has an Agency OS account, they're added right away. Otherwise they get an invite link.</p>
        {invErr && <div className="note bad" role="alert">{invErr}</div>}
        <div className="acts"><button className="btn" onClick={() => { setInv(null); setInvErr(''); }}>Cancel</button><button className="btn pri" disabled={sending} onClick={send}><UserPlus />{sending ? 'Sending…' : 'Send invite'}</button></div>
      </Modal>
      <Modal open={!!made} onClose={() => setMade(null)}>
        <h2>Invite ready</h2>
        <p className="muted">{made?.emailed ? 'We emailed the invite. You can also send the link on WhatsApp:' : 'Email is not set up yet, so send this link yourself:'}</p>
        <input readOnly value={made?.link || ''} onFocus={(e) => e.target.select()} />
        <div className="acts"><button className="btn" onClick={() => copy(made.link)}><Copy />Copy</button>
          <a className="btn pri" target="_blank" rel="noopener" href={`https://wa.me/${String(made?.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(`Hi ${made?.name || ''}! You're invited to join ${agency.name} on Agency OS as ${ROLE_LABEL[made?.role] || ''}. Set up your login here: ${made?.link}`)}`}><MessageCircle />Send on WhatsApp</a></div>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)}>
        <h2>{edit?.name}</h2>
        {edit && <><Form value={edit} onChange={setEdit} fields={[{ k: 'role', l: 'Role', t: 'select', o: ROLES.map((r) => [r, ROLE_LABEL[r]]) }]} />
          <div className="fld"><label>Limit to clients</label><div className="row">{clients.map((c: any) => { const on = edit.client_ids.includes(c.id); return <button key={c.id} type="button" className={'layer' + (on ? ' on' : '')} onClick={() => setEdit({ ...edit, client_ids: on ? edit.client_ids.filter((x: string) => x !== c.id) : [...edit.client_ids, c.id] })}>{c.name}</button>; })}</div><small>None selected = all clients.</small></div></>}
        <div className="acts">
          {edit?.status === 'active' ? <button className="btn danger" onClick={async () => { if (await confirmBox(`Deactivate ${edit.name}?`, 'Deactivate', 'They lose access right away. Their past work stays.')) { saveMember({ ...edit, status: 'deactivated' }); } }}><Ban />Deactivate</button>
            : <button className="btn" onClick={() => setEdit({ ...edit, status: 'active' })}><RotateCcw />Reactivate</button>}
          <button className="btn pri" onClick={() => saveMember()}><Check />Save</button>
        </div>
      </Modal>
    </>
  );
}

function Services() {
  const db = useDb();
  const { rows } = useRows('services', { order: 'name', asc: true });
  const [s, setS] = useState<any>(null);
  return (
    <>
      <div className="bar"><span className="muted small">Your standard services and rates. Invoice lines fill in from here.</span><button className="btn pri grow" onClick={() => setS({ unit: 'per month', gst: 18, sac: '998361', rate: 0 })}><Plus />Add service</button></div>
      <div className="card"><div className="bd"><div className="list">
        {rows.map((v: any) => <button key={v.id} className="li" onClick={() => setS(v)}><span style={{ flex: 1 }}><div className="t">{v.name}</div><div className="m">{v.unit} · GST {v.gst}% · SAC {v.sac}</div></span><b className="num">{inr(v.rate)}</b></button>)}
        {!rows.length && <Empty title="No services yet" text="For example: Instagram management ₹25,000 per month, Reel editing ₹3,000 per video." />}
      </div></div></div>
      <Modal open={!!s} onClose={() => setS(null)}>
        <h2>{s?.id ? s.name : 'New service'}</h2>
        {s && <Form value={s} onChange={setS} fields={[{ k: 'name', l: 'Service', req: true, w: 'full' }, { k: 'description', l: 'Description on invoices', w: 'full' }, { k: 'unit', l: 'Unit', t: 'select', o: UNITS }, { k: 'rate', l: 'Rate (₹)', t: 'number', req: true }, { k: 'sac', l: 'SAC code' }, { k: 'gst', l: 'GST %', t: 'number' }]} />}
        <div className="acts">{s?.id && <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this service?')) { await db.remove('services', s.id); setS(null); } }}><Trash2 /></button>}
          <button className="btn" onClick={() => setS(null)}>Cancel</button><button className="btn pri" onClick={async () => { if (!s.name) return; const row = { ...s }; delete row.id; delete row.created_at; delete row.updated_at; const r = s.id ? await db.update('services', s.id, row) : await db.insert('services', row); if (r) setS(null); }}>Save</button></div>
      </Modal>
    </>
  );
}

function Festivals() {
  const { agency, settings, toast, reloadMe } = useApp();
  const [list, setList] = useState<any[]>(settings.festivals || []);
  const [n, setN] = useState({ date: '', name: '' });
  const yr = new Date().getFullYear();
  const save = async (next: any[]) => { setList(next); const { error } = await sb().from('agencies').update({ settings: { ...(agency.settings || {}), festivals: next } }).eq('id', agency.id); if (error) toast(error.message, true); else reloadMe(); };
  return (
    <div className="cols">
      <div className="card pad col"><h3>Your festivals and special days</h3>
        <p className="small muted">Add festivals whose dates change every year (Diwali, Holi, Eid, Ganesh Chaturthi, Onam, Navratri) and your clients' own days. They show on the calendar with a reminder two weeks before.</p>
        <div className="row nw"><input type="date" aria-label="Date" value={n.date} onChange={(e) => setN({ ...n, date: e.target.value })} style={{ maxWidth: 170 }} /><input aria-label="Name" placeholder="Diwali" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
          <button className="btn pri" onClick={() => { if (!n.date || !n.name) return; save([...list, n].sort((a, b) => a.date.localeCompare(b.date))); setN({ date: '', name: '' }); }}><Plus />Add</button></div>
        <div className="list">{list.map((f, i) => <div key={i} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}><div className="t">{f.name}</div><div className="m">{fdateY(f.date)}</div></span><button className="btn sm icon ghost" aria-label="Remove" onClick={() => save(list.filter((_, j) => j !== i))}><Trash2 /></button></div>)}
          {!list.length && <span className="small muted">None added yet.</span>}</div>
      </div>
      <div className="card pad col"><h3>Built in (same date every year)</h3><div className="list">{specialDays(yr).map((f) => <div key={f.date} className="li" style={{ cursor: 'default' }}><span style={{ flex: 1 }}>{f.name}</span><span className="small muted">{fdateY(f.date)}</span></div>)}</div></div>
    </div>
  );
}

function Data() {
  const { agency, toast } = useApp();
  const exportAll = async () => {
    const out: any = { agency: agency.name, exported_at: new Date().toISOString() };
    for (const t of ['clients', 'leads', 'projects', 'content', 'events', 'tasks', 'invoices', 'expenses', 'services', 'docs']) { const { data } = await sb().from(t).select('*').eq('agency_id', agency.id); out[t] = data || []; }
    const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `agency-os-backup-${today()}.json`; a.click(); toast('Backup downloaded', false);
  };
  return <div className="card pad col" style={{ maxWidth: 640 }}><h3>Backup</h3><p className="muted small">Download everything in your workspace as one JSON file. Keep a copy monthly.</p><div><button className="btn" onClick={exportAll}><Download />Download backup</button></div></div>;
}

function Profile() {
  const { profile, toast, reloadMe, caps } = useApp();
  const [p, setP] = useState<any>(profile);
  const [pw, setPw] = useState('');
  useEffect(() => setP(profile), [profile]);
  if (!p) return null;
  const save = async () => { const { error } = await sb().from('profiles').update({ full_name: p.full_name, phone: p.phone, upi: p.upi, skills: p.skills, avatar_url: p.avatar_url }).eq('id', p.id); if (error) toast(error.message, true); else { toast('Profile saved', false); reloadMe(); } };
  return (
    <div className="cols">
      <div className="card pad col"><div className="row"><Avatar lg name={p.full_name} src={p.avatar_url} /><div><b>{p.full_name}</b><div className="small muted">{p.email}</div></div></div>
        <Form value={p} onChange={setP} fields={[{ k: 'full_name', l: 'Name', req: true }, { k: 'phone', l: 'Phone / WhatsApp', t: 'tel', h: 'Used for WhatsApp nudges and phone login.' }, ...(!caps.staff ? [{ k: 'upi', l: 'UPI ID (for payouts)' } as F] : [{ k: 'upi', l: 'UPI ID' } as F]), { k: 'skills', l: 'Skills and tools' }, { k: 'avatar_url', l: 'Photo link', w: 'full', ph: 'https://…' }]} />
        <div><button className="btn pri" onClick={save}><Check />Save profile</button></div></div>
      <div className="card pad col"><h3>Password</h3><div className="fld"><label htmlFor="np">New password</label><PasswordInput id="np" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /><small>At least 8 characters.</small></div>
        <div className="row"><button className="btn" onClick={async () => { if (pw.length < 8) return toast('Use at least 8 characters', true); const { error } = await sb().auth.updateUser({ password: pw }); if (error) toast(error.message, true); else { setPw(''); toast('Password changed', false); } }}><KeyRound />Change password</button>
          <button className="btn ghost" onClick={async () => { await sb().auth.signOut({ scope: 'global' }); location.href = '/login'; }}><LogOut />Log out on all devices</button></div></div>
    </div>
  );
}

function Notifications() {
  const { profile, toast, reloadMe } = useApp();
  const [n, setN] = useState<any>({ inapp: true, email: true, quiet_from: '21:00', quiet_to: '08:00', ...(profile?.notify || {}) });
  const save = async () => { const { error } = await sb().from('profiles').update({ notify: n }).eq('id', profile.id); if (error) toast(error.message, true); else { toast('Saved', false); reloadMe(); } };
  return (
    <div className="card pad col" style={{ maxWidth: 640 }}>
      <h3>How you get reminders</h3>
      <label className="chk"><input type="checkbox" checked disabled /> In-app inbox (always on)</label>
      <label className="chk"><input type="checkbox" checked={!!n.email} onChange={(e) => setN({ ...n, email: e.target.checked })} /> Email me new work, reminders and alerts</label>
      <div className="grid2"><div className="fld"><label htmlFor="qf">Quiet hours from</label><input id="qf" type="time" value={n.quiet_from} onChange={(e) => setN({ ...n, quiet_from: e.target.value })} /></div>
        <div className="fld"><label htmlFor="qt">to</label><input id="qt" type="time" value={n.quiet_to} onChange={(e) => setN({ ...n, quiet_to: e.target.value })} /></div></div>
      <p className="small muted">No emails go out during quiet hours; they wait until the morning. Times are India time.</p>
      <div><button className="btn pri" onClick={save}><Check />Save</button></div>
    </div>
  );
}
