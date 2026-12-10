'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, Smartphone, Mail } from 'lucide-react';
import { sb } from '@/lib/supabase';
import { useApp } from '@/lib/store';
import { AuthFrame } from '@/components/authframe';

export default function Login() {
  const r = useRouter();
  const { session, ready } = useApp();
  const [mode, setMode] = useState<'pw' | 'otp' | 'forgot'>('pw');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const otpOn = process.env.NEXT_PUBLIC_PHONE_OTP === '1';

  useEffect(() => { if (ready && session) r.replace('/'); }, [ready, session, r]);
  useEffect(() => { fetch('/api/setup').then((x) => x.json()).then((d) => { if (d.needed) r.replace('/setup'); }).catch(() => {}); }, [r]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(error.message === 'Invalid login credentials' ? 'That email and password do not match. Try again or reset your password.' : error.message);
    else r.replace('/');
  };
  const forgot = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + '/reset' });
    setBusy(false);
    if (error) setErr(error.message); else setMsg('Check your email for a link to set a new password.');
  };
  const otp = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const ph = phone.replace(/\D/g, '').length === 10 ? '+91' + phone.replace(/\D/g, '') : phone.trim();
    if (!sent) {
      const { error } = await sb().auth.signInWithOtp({ phone: ph, options: { shouldCreateUser: false } });
      setBusy(false); if (error) setErr(error.message); else setSent(true);
    } else {
      const { error } = await sb().auth.verifyOtp({ phone: ph, token: code, type: 'sms' });
      setBusy(false); if (error) setErr('That code did not work. Check it and try again.'); else r.replace('/');
    }
  };

  return (
    <AuthFrame>
      {mode === 'pw' && (
        <form onSubmit={login}>
          <div><h1>Log in</h1><p className="muted" style={{ marginTop: 4 }}>Welcome back to your agency workspace.</p></div>
          <div className="fld"><label htmlFor="em">Email</label><input id="em" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="fld"><label htmlFor="pw">Password</label><input id="pw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {err && <div className="note bad">{err}</div>}
          <button className="btn pri full" disabled={busy}><LogIn />{busy ? 'Logging in…' : 'Log in'}</button>
          <button type="button" className="btn ghost" onClick={() => { setMode('forgot'); setErr(''); }}>Forgot password?</button>
          {otpOn && <><div className="or">or</div><button type="button" className="btn full" onClick={() => { setMode('otp'); setErr(''); }}><Smartphone />Log in with phone OTP</button></>}
          <p className="small muted">New here? Your agency owner sends you an invite link by email or WhatsApp.</p>
        </form>
      )}
      {mode === 'forgot' && (
        <form onSubmit={forgot}>
          <div><h1>Reset password</h1><p className="muted" style={{ marginTop: 4 }}>We'll email you a link to choose a new one.</p></div>
          <div className="fld"><label htmlFor="em2">Email</label><input id="em2" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          {err && <div className="note bad">{err}</div>}{msg && <div className="note good">{msg}</div>}
          <button className="btn pri full" disabled={busy}><Mail />Send reset link</button>
          <button type="button" className="btn ghost" onClick={() => setMode('pw')}>Back to log in</button>
        </form>
      )}
      {mode === 'otp' && (
        <form onSubmit={otp}>
          <div><h1>Phone login</h1><p className="muted" style={{ marginTop: 4 }}>{sent ? 'Enter the 6-digit code we sent.' : 'Use the phone number saved on your profile.'}</p></div>
          {!sent ? <div className="fld"><label htmlFor="ph">Phone</label><input id="ph" type="tel" inputMode="tel" placeholder="98xxx xxxxx" required value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            : <div className="fld"><label htmlFor="cd">Code</label><input id="cd" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></div>}
          {err && <div className="note bad">{err}</div>}
          <button className="btn pri full" disabled={busy}>{sent ? 'Verify and log in' : 'Send code'}</button>
          <button type="button" className="btn ghost" onClick={() => { setMode('pw'); setSent(false); }}>Use email instead</button>
        </form>
      )}
      <Link href="/setup" style={{ display: 'none' }}>setup</Link>
    </AuthFrame>
  );
}
