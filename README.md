# Agency OS

Run a digital marketing agency in one place: content calendar, production board with video review, clients, leads, tasks, team and payouts, GST invoices, reports, docs, reminders, and a super admin console that hosts several agencies.

Built with Next.js, Supabase (database, login, live updates) and Vercel (hosting).

---

## Set it up (about 20 minutes)

### 1. Create the database
1. Open your Supabase project → **SQL Editor** → **New query**.
2. Paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. It is safe to run again later.
   Already running Agency OS? Run [`supabase/migrations/004_private_notes_and_pay.sql`](supabase/migrations/004_private_notes_and_pay.sql) once instead. It moves your private agency notes and team pay rates into tables only the right people can read. Deploy the new code at the same time: the old code still reads those columns.
   Then run [`supabase/migrations/005_private_money_fields.sql`](supabase/migrations/005_private_money_fields.sql) once. It moves retainers, lead and project values and freelancer fees into tables only money roles can read (people still see their own fees). Deploy the matching code first.
3. **Authentication → Sign In / Providers → Email**: keep Email on. Turn **off** “Allow new users to sign up” (people join only by invite).
4. **Authentication → URL Configuration**: set **Site URL** to your Vercel address (for example `https://agency-os.vercel.app`) and add `https://agency-os.vercel.app/reset` under Redirect URLs.

### 2. Deploy on Vercel
1. Vercel → **Add New → Project** → import `harrishk7/agency-os`.
2. Before deploying, add these **Environment Variables**:

| Name | Value | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://wuqdwbctskhgkyowyazp.supabase.co` | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your publishable key (`sb_publishable_…`) | no |
| `NEXT_PUBLIC_APP_URL` | your Vercel address, e.g. `https://agency-os.vercel.app` | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API keys → **secret** key | **yes** |
| `CRON_SECRET` | any long random text, e.g. from a password generator | **yes** |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` | any SMTP mailbox (see *Email* below) — turns on emails | `SMTP_PASS` **yes** |
| `RESEND_API_KEY` | alternative to SMTP: from resend.com | **yes** |
| `EMAIL_FROM` | e.g. `Agency OS <you@gmail.com>` | no |
| `NEXT_PUBLIC_PHONE_OTP` | `0` (set `1` after connecting an SMS provider in Supabase) | no |

3. Press **Deploy**.

### 3. Become the super admin
Open `https://YOUR-APP/setup`, enter your name, email and password. This page works only once.

### 4. Create agencies
In **Super admin** → **New agency**: enter the agency name and its owner's email. The owner gets an invite link (by email if Resend is set, otherwise copy it or send it on WhatsApp). Create your own agency with your own email as owner.

### 5. Inside each agency
- **Settings → Agency & letterhead**: legal name, address, GSTIN, bank, UPI, invoice prefix.
- **Settings → Services**: your rates (used by the invoice builder).
- **Settings → Users & permissions → Invite person**: editors, designers, writers, managers.
- **Docs → Add starter templates**.

---

## Email and login codes

Agency OS sends two kinds of email:

1. **App emails** (invites, reminders, weekly summary) — sent by the app using the `SMTP_*` or `RESEND_API_KEY` variables in Vercel.
2. **Login emails** (6-digit login code, password reset) — sent by Supabase. In Supabase → Authentication → Emails → SMTP Settings, turn on custom SMTP and enter the same mailbox details. Without this, Supabase's built-in sender only reaches people on your Supabase team and is limited to a few emails an hour.

**No domain yet? Use Gmail.** Turn on 2-Step Verification for the Gmail account, create an *App password* (Google Account → Security → App passwords), then use host `smtp.gmail.com`, port `465`, user = the Gmail address, password = the 16-letter app password. Gmail allows about 500 emails a day.

**Own a domain?** Use Resend: add the domain in Resend, add its DNS records, then either set `RESEND_API_KEY` or use Resend's SMTP (host `smtp.resend.com`, port `465`, user `resend`, password = API key).

Check it from Settings → Agency & letterhead → *Send me a test email*.

## Reminders
Vercel's free plan runs the reminder check once a day (8 AM India time, see `vercel.json`).
For checks every 15 minutes, enable `pg_cron` and `pg_net` in Supabase and run [`supabase/reminders-every-15-min.sql`](supabase/reminders-every-15-min.sql) with your app URL and `CRON_SECRET`.
Owners can also press **Automations → Run reminder check now**.

## Roles
| Role | Sees |
|---|---|
| Super admin | Every agency's stats; creates, pauses and deletes agencies |
| Owner / Admin | Everything in their agency |
| Manager | Clients, leads, calendar, work, team, reports. Money only if allowed in Settings |
| Editor / Designer / Writer | Only work assigned to them, the calendar for it, team docs, their own earnings |

Clients don't log in. They approve content through review links (Calendar → Share, or a content item → Client review link).

## Local development
```bash
cp .env.example .env.local   # fill in values
npm install
npm run dev
```
