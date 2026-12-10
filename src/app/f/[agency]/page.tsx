'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Send, Check } from 'lucide-react';

export default function LeadForm() {
  const { agency } = useParams<{ agency: string }>();
  const [ag, setAg] = useState<any>(null);
  const [f, setF] = useState<any>({ company: '', contact: '', phone: '', email: '', need: '', website: '' });
  const [state, setState] = useState<'form' | 'sent'>('form');
  const [err, setErr] = useState('');
  useEffect(() => { fetch('/api/lead?agency=' + agency).then(async (r) => { const d = await r.json(); if (!r.ok) setErr(d.error); else setAg(d); }); }, [agency]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    const r = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, agency }) });
    const d = await r.json(); if (!r.ok) setErr(d.error); else setState('sent');
  };
  return (
    <div className="pub" style={{ maxWidth: 520 }}>
      <div className="brand" style={{ padding: 0 }}><div className="mk">{ag?.logo ? <img src={ag.logo} alt="" /> : (ag?.name || 'A')[0]}</div><div><b style={{ color: 'var(--ink)' }}>{ag?.name || ''}</b></div></div>
      {state === 'sent' ? <div className="card pad col"><h1><Check style={{ verticalAlign: -4, color: 'var(--good)' }} /> Thanks, we got it</h1><p className="muted">Someone from {ag?.name} will reach out soon.</p></div>
        : <form className="card pad col" onSubmit={send}>
          <div><h1>Tell us about your brand</h1><p className="muted" style={{ marginTop: 4 }}>Takes a minute. We reply within a working day.</p></div>
          <div className="fld"><label htmlFor="c">Business name *</label><input id="c" required value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></div>
          <div className="fld"><label htmlFor="n">Your name</label><input id="n" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
          <div className="grid2"><div className="fld"><label htmlFor="p">Phone / WhatsApp</label><input id="p" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div className="fld"><label htmlFor="e">Email</label><input id="e" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div></div>
          <div className="fld"><label htmlFor="w">What do you need?</label><textarea id="w" rows={4} placeholder="Instagram management, reels, a new website…" value={f.need} onChange={(e) => setF({ ...f, need: e.target.value })} /></div>
          <input aria-hidden="true" tabIndex={-1} autoComplete="off" style={{ position: 'absolute', left: -9999 }} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          {err && <div className="note bad">{err}</div>}
          <button className="btn pri"><Send />Send</button>
        </form>}
    </div>
  );
}
