'use client';
import React, { useEffect, useState } from 'react';
import { X, Sparkles , Eye, EyeOff } from 'lucide-react';
import { initials, cx } from '@/lib/utils';

export function Drawer({ open, title, onClose, children, foot, wide }: { open: boolean; title: React.ReactNode; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
  const [show, setShow] = useState(false);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); requestAnimationFrame(() => requestAnimationFrame(() => setShow(true))); }
    else { setShow(false); const t = setTimeout(() => setMounted(false), 300); return () => clearTimeout(t); }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!mounted) return null;
  return (
    <>
      <div className={cx('scrim', show && 'on')} onClick={onClose} />
      <aside className={cx('drawer', wide && 'wide', show && 'on')} role="dialog" aria-modal="true">
        <div className="dh2"><h2>{title}</h2><button className="btn icon ghost" onClick={onClose} aria-label="Close"><X /></button></div>
        <div className="dbody">{children}</div>
        {foot && <div className="dfoot">{foot}</div>}
      </aside>
    </>
  );
}

export function Modal({ open, onClose, children, wide }: { open: boolean; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className={cx('box', wide && 'wide')} role="dialog" aria-modal="true">{children}</div></div>;
}

// ---------- confirm (promise based) ----------
let setConfirm: any = null;
export function confirmBox(message: string, ok = 'Delete', detail = "This can't be undone."): Promise<boolean> {
  return new Promise((res) => setConfirm && setConfirm({ message, ok, detail, res }));
}
export function ConfirmHost() {
  const [c, setC] = useState<any>(null);
  useEffect(() => { setConfirm = setC; return () => { setConfirm = null; }; }, []);
  if (!c) return null;
  const done = (v: boolean) => { c.res(v); setC(null); };
  return (
    <Modal open onClose={() => done(false)}>
      <h2>{c.message}</h2>
      {c.detail && <p className="muted">{c.detail}</p>}
      <div className="acts"><button className="btn" onClick={() => done(false)}>Cancel</button><button className="btn pri" autoFocus onClick={() => done(true)}>{c.ok}</button></div>
    </Modal>
  );
}

// ---------- small pieces ----------
export const Chip = ({ tone, children }: { tone?: string; children: React.ReactNode }) => <span className={cx('chip', tone)}>{children}</span>;
export function Avatar({ name, src, lg, title }: { name?: string | null; src?: string | null; lg?: boolean; title?: string }) {
  return <span className={cx('av', lg && 'lg')} title={title || name || ''}>{src ? <img src={src} alt="" /> : initials(name)}</span>;
}
export function Empty({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return <div className="empty"><Sparkles /><b>{title}</b>{text && <span>{text}</span>}{children}</div>;
}
export function Tabs({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) {
  return <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export function Seg({ options, value, onChange }: { options: [string, React.ReactNode][]; value: string; onChange: (v: string) => void }) {
  return <div className="seg" role="group">{options.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export function Track({ pct, tone }: { pct: number; tone?: string }) {
  return <span className="track" style={{ display: 'block' }}><i className={tone} style={{ width: Math.max(0, Math.min(100, pct)) + '%' }} /></span>;
}

// ---------- form builder ----------
export type F = {
  k: string; l: string; t?: 'text' | 'number' | 'date' | 'datetime' | 'select' | 'textarea' | 'check' | 'color' | 'email' | 'tel' | 'time' | 'month';
  o?: (string | [string, string])[]; req?: boolean; ph?: string; h?: string; w?: 'full'; rows?: number; blank?: string; dis?: boolean;
};
export function Field({ f, v, set }: { f: F; v: any; set: (v: any) => void }) {
  const id = 'f-' + f.k;
  if (f.t === 'check') return <label className={cx('chk', f.w)}><input type="checkbox" checked={!!v} disabled={f.dis} onChange={(e) => set(e.target.checked)} /> {f.l}</label>;
  let inp: React.ReactNode;
  if (f.t === 'select') inp = (
    <select id={id} value={v ?? ''} disabled={f.dis} onChange={(e) => set(e.target.value)}>
      {f.blank !== undefined && <option value="">{f.blank}</option>}
      {(f.o || []).map((x) => { const [ov, ol] = Array.isArray(x) ? x : [x, x]; return <option key={ov} value={ov}>{ol}</option>; })}
    </select>);
  else if (f.t === 'textarea') inp = <textarea id={id} rows={f.rows || 3} placeholder={f.ph} disabled={f.dis} value={v ?? ''} onChange={(e) => set(e.target.value)} />;
  else if (f.t === 'datetime') inp = <input id={id} type="datetime-local" disabled={f.dis} value={v ? toLocalInput(v) : ''} onChange={(e) => set(e.target.value ? new Date(e.target.value).toISOString() : null)} />;
  else inp = <input id={id} type={f.t || 'text'} placeholder={f.ph} disabled={f.dis} inputMode={f.t === 'number' ? 'decimal' : undefined} step={f.t === 'number' ? 'any' : undefined}
    value={v ?? ''} onChange={(e) => set(f.t === 'number' ? (e.target.value === '' ? null : +e.target.value) : f.t === 'date' && !e.target.value ? null : e.target.value)} />;
  return <div className={cx('fld', f.w)}><label htmlFor={id}>{f.l}{f.req ? ' *' : ''}</label>{inp}{f.h && <small>{f.h}</small>}</div>;
}
export function Form({ fields, value, onChange, cols = 2 }: { fields: F[]; value: any; onChange: (v: any) => void; cols?: number }) {
  return <div className={cols === 3 ? 'grid3' : cols === 1 ? 'col' : 'grid2'}>{fields.map((f) => <Field key={f.k} f={f} v={value?.[f.k]} set={(x) => onChange({ ...value, [f.k]: x })} />)}</div>;
}
export function missing(fields: F[], value: any) {
  return fields.filter((f) => f.req && (value?.[f.k] === undefined || value?.[f.k] === null || String(value?.[f.k]).trim() === '')).map((f) => f.l);
}
function toLocalInput(ts: string) {
  const d = new Date(ts); const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** password box with an eye button to show or hide what you typed */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <span className="pwbox">
      <input {...props} type={show ? 'text' : 'password'} />
      <button type="button" className="pweye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
        {show ? <EyeOff /> : <Eye />}
      </button>
    </span>
  );
}
