'use client';
import { PasswordInput } from '@/components/ui';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { AuthFrame } from '@/components/authframe';

export default function Reset() {
  const r = useRouter();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setErr(error.message + '. Open the newest reset link from your email.'); else r.replace('/');
  };
  return (
    <AuthFrame>
      <form onSubmit={go}>
        <div><h1>Choose a new password</h1></div>
        <div className="fld"><label htmlFor="p">New password</label><PasswordInput id="p" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /><small>At least 8 characters.</small></div>
        {err && <div className="note bad">{err}</div>}
        <button className="btn pri full" disabled={busy}>Save password</button>
      </form>
    </AuthFrame>
  );
}
