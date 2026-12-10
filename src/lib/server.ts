import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from './config';

export function admin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set in Vercel environment variables');
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function caller(req: Request) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  if (!token) return null;
  const a = admin();
  const { data } = await a.auth.getUser(token);
  if (!data.user) return null;
  const { data: profile } = await a.from('profiles').select('*').eq('id', data.user.id).single();
  return { user: data.user, profile, a };
}

export async function roleIn(a: any, agencyId: string, userId: string) {
  const { data } = await a.from('memberships').select('role,status').eq('agency_id', agencyId).eq('user_id', userId).single();
  return data && data.status === 'active' ? data.role : null;
}

export function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}

export function token() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { skipped: true };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Agency OS <onboarding@resend.dev>', to, subject, html }),
  });
  return { ok: r.ok };
}

export function emailShell(title: string, body: string, cta?: { label: string; url: string }) {
  return `<div style="background:#F6F1E9;padding:32px 16px;font-family:Inter,Arial,sans-serif;color:#2A2826">
  <div style="max-width:520px;margin:0 auto;background:#FFFDF8;border:1px solid #E6DED1;border-radius:14px;padding:28px">
    <div style="font-weight:700;font-size:15px;color:#C8561F;margin-bottom:18px">Agency OS</div>
    <h1 style="font-size:20px;margin:0 0 10px">${title}</h1>
    <div style="font-size:15px;line-height:1.55;color:#4A4743">${body}</div>
    ${cta ? `<a href="${cta.url}" style="display:inline-block;margin-top:20px;background:#C8561F;color:#fff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:600">${cta.label}</a>` : ''}
  </div></div>`;
}
