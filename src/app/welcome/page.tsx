'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { sb } from '@/lib/supabase';
import { useApp } from '@/lib/store';
import { AuthFrame } from '@/components/authframe';
import { ROLE_LABEL, STAFF } from '@/lib/utils';

export default function Welcome() {
  const { profile, role, agency, ready, session, reloadMe } = useApp();
  const r = useRouter();
  const [f, setF] = useState<any>({});
  useEffect(() => { if (ready && !session) r.replace('/login'); }, [ready, session, r]);
  useEffect(() => { if (profile) setF({ full_name: profile.full_name || '', phone: profile.phone || '', upi: profile.upi || '', skills: profile.skills || '', email_n: profile.notify?.email !== false }); }, [profile]);
  if (!profile) return <div className="loading">Loading…</div>;
  const freelancer = role && !STAFF.includes(role);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await sb().from('profiles').update({ full_name: f.full_name, phone: f.phone, upi: f.upi, skills: f.skills, onboarded: true, notify: { ...(profile.notify || {}), email: f.email_n, inapp: true } }).eq('id', profile.id);
    await reloadMe();
    r.replace('/');
  };
  return (
    <AuthFrame headline={`Welcome to ${agency?.name || 'your workspace'}.`} text={freelancer ? 'Your assigned work, deadlines, feedback and earnings live in My Work. Reminders arrive in your inbox and email.' : 'Start with Settings to add your letterhead, then add clients and invite your team.'}>
      <form onSubmit={save}>
        <div><h1>Quick setup</h1><p className="muted" style={{ marginTop: 4 }}>{ROLE_LABEL[role || ''] || ''} at {agency?.name}</p></div>
        <div className="fld"><label htmlFor="n">Name</label><input id="n" required value={f.full_name || ''} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
        <div className="fld"><label htmlFor="ph">Phone / WhatsApp</label><input id="ph" type="tel" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        {freelancer && <>
          <div className="fld"><label htmlFor="u">UPI ID (for payouts)</label><input id="u" value={f.upi || ''} onChange={(e) => setF({ ...f, upi: e.target.value })} /></div>
          <div className="fld"><label htmlFor="s">Skills and tools</label><input id="s" placeholder="Premiere Pro, After Effects, reels" value={f.skills || ''} onChange={(e) => setF({ ...f, skills: e.target.value })} /></div>
        </>}
        <label className="chk"><input type="checkbox" checked={!!f.email_n} onChange={(e) => setF({ ...f, email_n: e.target.checked })} /> Email me reminders and new work</label>
        <button className="btn pri full">Continue<ArrowRight /></button>
      </form>
    </AuthFrame>
  );
}
