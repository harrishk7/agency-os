import { createHmac, timingSafeEqual } from 'crypto';
// One-time reset codes with no table: a code is a signature over the person, their account's last-change time and the day it was made.
// Changing the password changes the account's last-change time, so a used code stops working; it also expires after 1–2 days.
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const key = () => process.env.RESET_CODE_SECRET || process.env.SUPABASE_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const day = (offset = 0) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
export function makeCode(uid: string, changedAt: string, d = day()) {
  const h = createHmac('sha256', key()).update(`aos-reset|${uid}|${changedAt}|${d}`).digest();
  let s = ''; for (let i = 0; i < 8; i++) s += ABC[h[i] % ABC.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}
const norm = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
export function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function codeOk(code: string, uid: string, changedAt: string) {
  if (!key()) return false;
  return [0, 1].some((o) => same(norm(code), norm(makeCode(uid, changedAt, day(o)))));
}
