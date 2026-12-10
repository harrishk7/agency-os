import { json } from '@/lib/server';
export const dynamic = 'force-dynamic';
export async function GET() {
  return json({ service: !!process.env.SUPABASE_SERVICE_ROLE_KEY, email: !!process.env.RESEND_API_KEY, cron: !!process.env.CRON_SECRET, from: process.env.EMAIL_FROM || 'onboarding@resend.dev' });
}
