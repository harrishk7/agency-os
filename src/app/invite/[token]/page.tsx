'use client';
import { PasswordInput } from '@/components/ui';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { sb, api } from '@/lib/supabase';
import { AuthFrame } from '@/components/authframe';
import { ROLE_LABEL } from '@/lib/utils';

export default function Invite() {
  const { token } = useParams<{ token: string }>();
  const r = useRouter();
  const [info, setInfo] = useState<any>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', password: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [pw, setPw] = useState('');

  useEffect(() => {
    fetch('/api/invite/info?token=' + token).then(async (x) => { const d = await x.json(); if (!x.ok) setErr(d.error); else { setInfo(d); setF((v) => ({ ...v, name: d.name || '' })); } });
  }, [token]);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (info.exists) {
        const { data } = await sb().auth.getSession();
        if (!data.session || data.session.user.email !== info.email) {
          const { error } = await sb().auth.signInWithPassword({ email: info.email, password: pw });
          if (error) { setErr('Wrong password for ' + info.email); setBusy(false); return; }
        }
        const d = await api('/api/invite/accept', { token });
        try { localStorage.setItem('aos-agency', d.agency_id); } catch {}
        location.href = '/';
        return;
      }
      const d = await api('/api/invite/accept', { token, ...f });
      await sb().auth.signInWithPassword({ email: d.email, password: f.password });
      try { localStorage.setItem('aos-agency', d.agency_id); } catch {}
      location.href = '/welcome';
    } catch (x: any) { setErr(x.message); setBusy(false); if (/already have an account/.test(x.message)) setNeedLogin(true); }
  };

  return (
    <AuthFrame headline={info ? `Join ${info.agency} on Agency OS.` : undefined} text={info ? `You've been invited as ${ROLE_LABEL[info.role] || info.role}. Your work, deadlines and reminders will all be here.` : undefined}>
      <div className="formbox">
        {!info && !err && <p className="muted">Opening your invite…</p>}
        {err && !info && <><h1>Invite problem</h1><div className="note bad">{err}</div><button className="btn" onClick={() => r.replace('/login')}>Go to log in</button></>}
        {info && (
          <form onSubmit={accept}>
            <div><h1>Join {info.agency}</h1><p className="muted" style={{ marginTop: 4 }}>{info.email} · {ROLE_LABEL[info.role]}</p></div>
            {info.exists || needLogin ? (
              <div className="fld"><label htmlFor="pw0">Your existing password</label><PasswordInput id="pw0" required value={pw} onChange={(e) => setPw(e.target.value)} /><small>You already have an Agency OS account, so this adds the new workspace to it.</small></div>
            ) : (<>
              <div className="fld"><label htmlFor="n">Your name</label><input id="n" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div className="fld"><label htmlFor="ph">Phone / WhatsApp</label><input id="ph" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
              <div className="fld"><label htmlFor="p">Choose a password</label><PasswordInput id="p" minLength={8} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><small>At least 8 characters.</small></div>
            </>)}
            {err && <div className="note bad">{err}</div>}
            <button className="btn pri full" disabled={busy}><Check />{busy ? 'Joining…' : 'Accept and continue'}</button>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}
