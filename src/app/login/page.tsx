'use client';
import { PasswordInput } from '@/components/ui';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, Smartphone, Mail, KeyRound } from 'lucide-react';
import { sb } from '@/lib/supabase';
import { useApp } from '@/lib/store';
import { AuthFrame } from '@/components/authframe';

export default function Login() {
  const r = useRouter();
  const { session, ready } = useApp();
  const [mode, setMode] = useState<'pw' | 'otp' | 'eotp' | 'forgot'>('pw');
  const [wait, setWait] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const otpOn = process.env.NEXT_PUBLIC_PHONE_OTP === '1';
  const emailOtpOn = process.env.NEXT_PUBLIC_EMAIL_OTP === '1'; // switch on once email (SMTP) is set up

  useEffect(() => { if (ready && session) r.replace('/'); }, [ready, session, r]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { fetch('/api/setup').then((x) => x.json()).then((d) => { if (d.needed) r.replace('/setup'); }).catch(() => {}); }, [r]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(error.message === 'Invalid login credentials' ? 'That email and password do not match. Try again or reset your password.' : error.message);
    else r.replace('/');
  };
  const [rcode, setRcode] = useState('');
  const [npw, setNpw] = useState('');
  const forgot = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg(''); setBusy(true);
    try {
      const r2 = await fetch('/api/reset-password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, code: rcode, password: npw }) });
      const j = await r2.json();
      if (!r2.ok) setErr(j.error || 'Could not reset the password.');
      else { setMsg('Password changed. Log in with your new password.'); setPassword(''); setRcode(''); setNpw(''); setTimeout(() => setMode('pw'), 1500); }
    } catch { setErr('Could not reach the server. Try again.'); }
    setBusy(false);
  };
  const sendCode = async () => {
    setErr(''); setBusy(true);
    const { error } = await sb().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) {
      const m = error.message || '';
      setErr(/not found|signups not allowed|Signups not allowed/i.test(m) ? 'No account uses that email. Ask your agency owner to invite you.' : /rate|seconds/i.test(m) ? 'Please wait a minute before asking for another code.' : m);
      return;
    }
    setSent(true); setCode(''); setWait(60);
  };
  const emailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sent) return sendCode();
    setErr(''); setBusy(true);
    const { error } = await sb().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.replace(/\s/g, ''), type: 'email' });
    setBusy(false);
    if (error) setErr(/expired/i.test(error.message) ? 'That code has expired. Send a new one.' : 'That code did not work. Check it and try again.');
    else r.replace('/');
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
          <div className="fld"><label htmlFor="pw">Password</label><PasswordInput id="pw" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {err && <div className="note bad">{err}</div>}
          <button className="btn pri full" disabled={busy}><LogIn />{busy ? 'Logging in…' : 'Log in'}</button>
          <button type="button" className="btn ghost" onClick={() => { setMode('forgot'); setErr(''); }}>Forgot password?</button>
          {emailOtpOn && <><div className="or">or</div>
          <button type="button" className="btn full" onClick={() => { setMode('eotp'); setSent(false); setErr(''); }}><KeyRound />Email me a login code</button></>}
          {otpOn && <><button type="button" className="btn full" onClick={() => { setMode('otp'); setErr(''); }}><Smartphone />Log in with phone OTP</button></>}
          <p className="small muted">New here? Your agency owner sends you an invite link by email or WhatsApp.</p>
        </form>
      )}
      {mode === 'forgot' && (
        <form onSubmit={forgot}>
          <div><h1>Reset password</h1><p className="muted" style={{ marginTop: 4 }}>Ask your super admin for a reset code, then choose a new password.</p></div>
          <div className="fld"><label htmlFor="em2">Email</label><input id="em2" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="fld"><label htmlFor="rc">Reset code</label><input id="rc" required autoComplete="off" placeholder="ABCD-2345" value={rcode} onChange={(e) => setRcode(e.target.value)} style={{ letterSpacing: '.12em' }} /></div>
          <div className="fld"><label htmlFor="np2">New password</label><PasswordInput id="np2" minLength={8} required autoComplete="new-password" value={npw} onChange={(e) => setNpw(e.target.value)} /><small>At least 8 characters.</small></div>
          {err && <div className="note bad">{err}</div>}{msg && <div className="note good">{msg}</div>}
          <button className="btn pri full" disabled={busy}>{busy ? 'Saving…' : 'Set new password'}</button>
          <button type="button" className="btn ghost" onClick={() => setMode('pw')}>Back to log in</button>
        </form>
      )}
      {mode === 'eotp' && (
        <form onSubmit={emailOtp}>
          <div><h1>Log in with a code</h1><p className="muted" style={{ marginTop: 4 }}>{sent ? <>We sent a code to <b>{email.trim()}</b>. It works for 1 hour.</> : 'No password needed. We\'ll email you a one-time code.'}</p></div>
          {!sent ? <div className="fld"><label htmlFor="em3">Email</label><input id="em3" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            : <div className="fld"><label htmlFor="cd2">Code from the email</label><input id="cd2" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,10}" maxLength={10} required autoFocus value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: '.3em', fontSize: 20, textAlign: 'center' }} /></div>}
          {err && <div className="note bad">{err}</div>}
          <button className="btn pri full" disabled={busy}>{busy ? (sent ? 'Checking…' : 'Sending…') : sent ? 'Verify and log in' : 'Send code'}</button>
          {sent && <button type="button" className="btn ghost" disabled={wait > 0 || busy} onClick={sendCode}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</button>}
          <button type="button" className="btn ghost" onClick={() => { setMode('pw'); setSent(false); setErr(''); }}>Use my password instead</button>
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
