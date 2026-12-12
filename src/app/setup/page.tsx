'use client';
import { PasswordInput } from '@/components/ui';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield } from 'lucide-react';
import { sb } from '@/lib/supabase';
import { AuthFrame } from '@/components/authframe';

export default function Setup() {
  const r = useRouter();
  const [state, setState] = useState<'check' | 'form' | 'done' | 'error'>('check');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch('/api/setup').then((x) => x.json()).then((d) => { if (d.error) { setErr(d.error); setState('error'); } else setState(d.needed ? 'form' : 'done'); });
  }, []);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const res = await fetch('/api/setup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) });
    const d = await res.json();
    if (!res.ok) { setErr(d.error); setBusy(false); return; }
    await sb().auth.signInWithPassword({ email: f.email, password: f.password });
    r.replace('/admin');
  };
  return (
    <AuthFrame headline="Set up your Agency OS platform." text="You become the super admin. From your console you create agency workspaces and invite each agency's owner.">
      <div className="formbox">
        {state === 'check' && <p className="muted">Checking…</p>}
        {state === 'error' && <><h1>Setup needs one more step</h1><div className="note bad">{err}</div><p className="small muted">Add SUPABASE_SERVICE_ROLE_KEY in Vercel → Settings → Environment Variables, redeploy, then open this page again.</p></>}
        {state === 'done' && <><h1>Already set up</h1><p className="muted">The super admin account exists.</p><button className="btn pri" onClick={() => r.replace('/login')}>Go to log in</button></>}
        {state === 'form' && (
          <form onSubmit={go}>
            <div><h1>Create the super admin</h1><p className="muted" style={{ marginTop: 4 }}>This page works once. After this, people join only by invite.</p></div>
            <div className="fld"><label htmlFor="n">Your name</label><input id="n" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="fld"><label htmlFor="e">Email</label><input id="e" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="fld"><label htmlFor="p">Password</label><PasswordInput id="p" minLength={8} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><small>At least 8 characters.</small></div>
            {err && <div className="note bad">{err}</div>}
            <button className="btn pri full" disabled={busy}><Shield />{busy ? 'Creating…' : 'Create super admin'}</button>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}
