'use client';
import { LogOut } from 'lucide-react';
import { useApp } from '@/lib/store';
import { AuthFrame } from '@/components/authframe';

export default function NoAccess() {
  const { profile, signOut } = useApp();
  return (
    <AuthFrame>
      <div className="formbox">
        <h1>No workspace yet</h1>
        <p className="muted">{profile?.email || 'This account'} isn't part of an active agency workspace. Ask your agency owner for an invite link, or check whether your workspace is paused.</p>
        <button className="btn" onClick={signOut}><LogOut />Log out</button>
      </div>
    </AuthFrame>
  );
}
