'use client';
import { useEffect, useState } from 'react';
import { Zap, Mail, Bell, MessageCircle, Play, CircleCheck, CircleAlert } from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty, Chip } from '@/components/ui';
import { useApp } from '@/lib/store';
import { sb, api } from '@/lib/supabase';

export default function Automations() { return <Shell title="Automations"><A /></Shell>; }

const RULES: { k: string; when: string; then: string; ch: string[] }[] = [
  { k: 'assign_notify', when: 'Content is assigned to someone', then: 'Notify them with the brief and deadline', ch: ['inapp', 'email'] },
  { k: 'deadline_24h', when: '24 hours before a soft or hard deadline', then: 'Remind the person assigned', ch: ['inapp', 'email'] },
  { k: 'deadline_missed', when: 'A hard deadline is missed', then: 'Alert the person and the managers', ch: ['inapp', 'email'] },
  { k: 'client_review_notify', when: 'Content moves to client review', then: 'Prompt you to send the client a review link', ch: ['inapp'] },
  { k: 'approved_notify', when: 'Content is approved', then: 'Lock it and tell the person who made it', ch: ['inapp', 'email'] },
  { k: 'deal_won', when: 'A lead is marked won', then: 'Create the client and celebrate with the whole team', ch: ['inapp', 'email'] },
  { k: 'invoice_paid', when: 'An invoice is fully paid', then: 'Tell the owners and admins', ch: ['inapp', 'email'] },
  { k: 'invoice_due', when: 'An invoice is due in 3 days or overdue', then: 'Remind the owners, with a one-tap WhatsApp reminder for the client', ch: ['inapp', 'email', 'wa'] },
  { k: 'renewal_30', when: 'A client renewal is 30 days away', then: 'Remind the account owner', ch: ['inapp', 'email'] },
  { k: 'monthly_retainers', when: 'The 1st of every month', then: 'Remind owners to create retainer invoice drafts', ch: ['inapp', 'email'] },
  { k: 'weekly_report', when: 'Every Monday morning', then: 'Email owners a summary of last week', ch: ['email'] },
];
const CH: Record<string, any> = { inapp: [Bell, 'In-app'], email: [Mail, 'Email'], wa: [MessageCircle, 'WhatsApp tap'] };

function A() {
  const { caps, agency, settings, toast, reloadMe } = useApp();
  const [auto, setAuto] = useState<Record<string, boolean>>(settings.automations);
  const [st, setSt] = useState<any>(null);
  useEffect(() => { setAuto(settings.automations); }, [settings.automations]);
  useEffect(() => { fetch('/api/status').then((r) => r.json()).then(setSt).catch(() => {}); }, []);
  if (!caps.automations) return <Empty title="Automations are for owners and admins" />;
  const toggle = async (k: string) => {
    const next = { ...auto, [k]: !auto[k] }; setAuto(next);
    const { error } = await sb().from('agencies').update({ settings: { ...(agency.settings || {}), automations: next } }).eq('id', agency.id);
    if (error) toast(error.message, true); else { toast(next[k] ? 'Turned on' : 'Turned off', false); reloadMe(); }
  };
  const runNow = async () => { try { const d = await api('/api/cron/reminders'); toast(`Checked: ${d.created} notification(s), ${d.emailed} email(s)`, false); } catch (e: any) { toast(e.message, true); } };
  return (
    <>
      <div className="pagehead"><div><h1>When this happens, do that</h1><p>Reminders run on a schedule and arrive in each person's inbox and email.</p></div><button className="btn grow" onClick={runNow}><Play />Run reminder check now</button></div>
      {st && <div className="row">
        <Chip tone={st.service ? 'good' : 'bad'}>{st.service ? <CircleCheck style={{ width: 13 }} /> : <CircleAlert style={{ width: 13 }} />}Server key {st.service ? 'set' : 'missing'}</Chip>
        <Chip tone={st.email ? 'good' : 'warn'}>{st.email ? <CircleCheck style={{ width: 13 }} /> : <CircleAlert style={{ width: 13 }} />}Email {st.email ? 'on' : 'not set up (add RESEND_API_KEY)'}</Chip>
        <Chip tone={st.cron ? 'good' : 'warn'}>{st.cron ? <CircleCheck style={{ width: 13 }} /> : <CircleAlert style={{ width: 13 }} />}Schedule {st.cron ? 'on' : 'not set up (add CRON_SECRET)'}</Chip>
      </div>}
      <div className="card"><div className="bd" style={{ paddingTop: 8 }}><div className="list">
        {RULES.map((r) => (
          <div key={r.k} className="li" style={{ cursor: 'default', flexWrap: 'wrap' }}>
            <span className={auto[r.k] ? 'ib acc' : 'ib'}><Zap /></span>
            <span style={{ flex: 1, minWidth: 240 }}><div className="t">{r.when}</div><div className="m">→ {r.then}</div></span>
            <span className="row">{r.ch.map((c) => { const [I, l] = CH[c]; return <span key={c} className="chip mute"><I style={{ width: 12, height: 12 }} />{l}</span>; })}</span>
            <label className="chk" style={{ minHeight: 0 }}><input type="checkbox" checked={auto[r.k] !== false && !!auto[r.k]} onChange={() => toggle(r.k)} aria-label={'Turn on: ' + r.when} /> {auto[r.k] ? 'On' : 'Off'}</label>
          </div>))}
      </div></div></div>
      <p className="small muted">Each person can switch email off or set quiet hours in Settings → Notifications. WhatsApp messages are prepared for you to send with one tap; automatic WhatsApp needs the WhatsApp Business API and can be added later.</p>
    </>
  );
}
