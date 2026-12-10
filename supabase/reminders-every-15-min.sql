-- Optional: run reminders every 15 minutes (Vercel's free plan only runs once a day).
-- 1) Supabase > Database > Extensions: enable "pg_cron" and "pg_net".
-- 2) Replace YOUR-APP-URL and YOUR-CRON-SECRET below, then run this in the SQL Editor.
select cron.schedule(
  'agency-os-reminders',
  '*/15 * * * *',
  $$ select net.http_get(
       url := 'https://YOUR-APP-URL/api/cron/reminders',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR-CRON-SECRET')
     ); $$
);
-- To stop it later: select cron.unschedule('agency-os-reminders');
