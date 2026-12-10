'use client';
import React from 'react';

export function AuthFrame({ children, headline, text }: { children: React.ReactNode; headline?: string; text?: string }) {
  // a quiet picture of the product itself: a month of planned content
  const cells = Array.from({ length: 35 }, (_, i) => (i % 9 === 2 || i % 11 === 5 ? 'a' : i % 7 === 3 || i % 5 === 1 ? 'b' : i % 13 === 0 ? 'c' : ''));
  return (
    <div className="auth">
      <div className="art">
        <div className="brand" style={{ padding: 0 }}><div className="mk">A</div><div><b>Agency OS</b><small>Clients, content, team and money</small></div></div>
        <div>
          <div className="mockcal" aria-hidden="true">{cells.map((c, i) => <i key={i} className={c} />)}</div>
          <h2 style={{ marginTop: 36 }}>{headline || 'Every post, shoot and deadline on one calendar.'}</h2>
          <p>{text || 'Assign work to editors and designers, collect approvals, send GST invoices and get reminded before anything slips.'}</p>
        </div>
        <small style={{ color: 'var(--rail-muted)' }}>Made for agencies in India</small>
      </div>
      <div className="formside">{children}</div>
    </div>
  );
}
