'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';

export default function Index() {
  const { ready, session, role, profile, agency } = useApp();
  const r = useRouter();
  useEffect(() => {
    if (!ready) return;
    if (!session) { r.replace('/login'); return; }
    if (!profile) return;
    if (!agency && profile.is_super_admin) { r.replace('/admin'); return; }
    if (!agency) { r.replace('/no-access'); return; }
    r.replace(['owner', 'admin', 'manager'].includes(role || '') ? '/home' : '/my-work');
  }, [ready, session, role, profile, agency, r]);
  return <div className="loading">Loading Agency OS…</div>;
}
