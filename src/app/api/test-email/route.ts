import { caller, json, sendEmail, emailShell, emailMode } from '@/lib/server';
export const dynamic = 'force-dynamic';
// sends a test email to the signed-in person, so an owner can check email works
export async function POST(req: Request) {
  const me = await caller(req);
  if (!me) return json({ error: 'Log in again.' }, 401);
  const { data: m } = await me.a.from('memberships').select('role').eq('user_id', me.user.id).in('role', ['owner', 'admin']).limit(1);
  if (!m?.length && !me.profile?.is_super_admin) return json({ error: 'Only owners and admins can send a test email.' }, 403);
  if (!emailMode()) return json({ error: 'Email is not set up yet. Add SMTP or Resend settings in Vercel.' }, 400);
  const r = await sendEmail(me.user.email!, 'Agency OS test email', emailShell('Email works', 'If you can read this, Agency OS can send invites, reminders and weekly summaries.'));
  return r.ok ? json({ ok: true, to: me.user.email }) : json({ error: r.error || 'Sending failed' }, 500);
}
