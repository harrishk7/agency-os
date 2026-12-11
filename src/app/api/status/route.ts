import { json, emailMode } from '@/lib/server';
export const dynamic = 'force-dynamic';
export async function GET() {
  const mode = emailMode();
  return json({ service: !!process.env.SUPABASE_SERVICE_ROLE_KEY, email: !!mode, email_mode: mode, cron: !!process.env.CRON_SECRET, from: process.env.EMAIL_FROM || process.env.SMTP_USER || 'onboarding@resend.dev' });
}
