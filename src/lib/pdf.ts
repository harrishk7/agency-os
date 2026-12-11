'use client';
import { rs } from './utils';

type Doc = {
  title: string; no?: string; settings: any; agencyName: string;
  to?: { label?: string; name?: string; address?: string; gstin?: string; state?: string };
  meta?: [string, string][];
  table?: { head: string[]; rows: (string | number)[][]; align?: ('l' | 'r')[]; widths?: number[] };
  totals?: [string, string, boolean?][];
  words?: string;
  sections?: [string, string | undefined][];
  file: string;
  design?: { template?: string; color?: string; font?: string; logo?: { data: string; w: number; h: number } | null; qr?: string; qrCaption?: string; signature?: { data: string; w: number; h: number } | null; footer?: string; extra?: [string, string][] };
};

/** charcoal + burnt-orange letterhead PDF; returns a Blob and triggers a download */
export async function makePDF(o: Doc) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = 595, M = 40, st = o.settings || {};
  let y = 0;
  const ink: [number, number, number] = [42, 40, 38], muted: [number, number, number] = [122, 116, 107];
  const white: [number, number, number] = [255, 255, 255], soft: [number, number, number] = [236, 230, 222];
  const ds = o.design || {};
  const accent = (ds.color ? hexOf(ds.color) : [200, 86, 31]) as [number, number, number];
  const tpl = ds.template || 'classic';
  const FONT = ds.font === 'serif' ? 'times' : 'helvetica';
  const font = (w: 'normal' | 'bold' | 'italic') => doc.setFont(FONT, w);
  const logoBox = (x: number, yy: number, maxH: number, right = false) => {
    if (!ds.logo) return 0;
    const h = maxH, w = Math.min(140, (ds.logo.w / Math.max(1, ds.logo.h)) * h);
    try { doc.addImage(ds.logo.data, x - (right ? w : 0), yy, w, h); return w + 10; } catch { return 0; }
  };
  const head = () => {
    const dark = tpl !== 'minimal';
    if (tpl === 'classic') { doc.setFillColor(...ink); doc.rect(0, 0, W, 92, 'F'); doc.setFillColor(...accent); doc.rect(0, 92, W, 4, 'F'); }
    if (tpl === 'bold') { doc.setFillColor(...accent); doc.rect(0, 0, W, 96, 'F'); }
    const lx = M + logoBox(M, 22, 34);
    doc.setTextColor(...(dark ? white : ink)); font('bold'); doc.setFontSize(19); doc.text(st.legal_name || o.agencyName || 'Agency', lx, 40);
    font('normal'); doc.setFontSize(8.5); doc.setTextColor(...(dark ? soft : muted));
    doc.text(doc.splitTextToSize(st.address || '', 290), lx, 56);
    doc.text([st.phones, st.email].filter(Boolean).join('   '), lx, 80);
    doc.setTextColor(...(dark ? white : accent)); font('bold'); doc.setFontSize(16); doc.text(o.title.toUpperCase(), W - M, 40, { align: 'right' });
    font('normal'); doc.setFontSize(9); doc.setTextColor(...(dark ? soft : muted));
    if (o.no) doc.text(String(o.no), W - M, 56, { align: 'right' });
    if (st.gstin) doc.text('GSTIN ' + st.gstin, W - M, 70, { align: 'right' });
    if (tpl === 'minimal') { doc.setDrawColor(...accent); doc.setLineWidth(1.5); doc.line(M, 96, W - M, 96); doc.setLineWidth(0.5); }
    y = 124; doc.setTextColor(...ink);
  };
  const need = (h: number) => { if (y + h > 800) { doc.addPage(); head(); } };
  head();
  if (o.to) {
    doc.setFontSize(8); doc.setTextColor(...muted); doc.text(o.to.label || 'BILL TO', M, y);
    doc.setTextColor(...ink); font('bold'); doc.setFontSize(11.5); doc.text(o.to.name || '', M, y + 15);
    font('normal'); doc.setFontSize(9);
    const ad = doc.splitTextToSize([o.to.address, o.to.gstin ? 'GSTIN ' + o.to.gstin : '', o.to.state ? 'Place of supply: ' + o.to.state : ''].filter(Boolean).join('\n'), 270);
    doc.text(ad, M, y + 29);
    let my = y;
    [...(o.meta || []), ...(ds.extra || [])].forEach(([k, v]) => { doc.setTextColor(...muted); doc.setFontSize(8.5); doc.text(k, W - M - 160, my + 4); doc.setTextColor(...ink); doc.setFontSize(9.5); doc.text(String(v), W - M, my + 4, { align: 'right' }); my += 15; });
    y = Math.max(y + 40 + ad.length * 11, my + 12);
  }
  if (o.table) {
    const t = o.table; const widths = t.widths || t.head.map(() => (W - 2 * M) / t.head.length);
    const xs: number[] = []; let acc = M; widths.forEach((w) => { xs.push(acc); acc += w; });
    need(50);
    doc.setFillColor(...tint(accent)); doc.rect(M, y, W - 2 * M, 22, 'F');
    font('bold'); doc.setFontSize(8.5); doc.setTextColor(...ink);
    t.head.forEach((h, i) => { const r = t.align?.[i] === 'r'; doc.text(h.toUpperCase(), r ? xs[i] + widths[i] - 6 : xs[i] + 6, y + 14, { align: r ? 'right' : 'left' }); });
    y += 32; font('normal'); doc.setFontSize(9.5);
    t.rows.forEach((row) => {
      const cells = row.map((c, i) => doc.splitTextToSize(String(c ?? ''), widths[i] - 12));
      const h = Math.max(...cells.map((c) => c.length)) * 12 + 8; need(h);
      cells.forEach((c, i) => { const r = t.align?.[i] === 'r'; doc.text(c, r ? xs[i] + widths[i] - 6 : xs[i] + 6, y, { align: r ? 'right' : 'left' }); });
      y += h; doc.setDrawColor(230, 222, 209); doc.line(M, y - 6, W - M, y - 6);
    });
    y += 6;
  }
  (o.totals || []).forEach(([k, v, b]) => { need(18); font(b ? 'bold' : 'normal'); doc.setFontSize(b ? 11.5 : 9.5); doc.text(k, W - M - 180, y); doc.text(v, W - M - 6, y, { align: 'right' }); y += b ? 20 : 15; });
  if (o.words) { need(16); font('italic'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(o.words, W - 2 * M), M, y + 4); y += 20; doc.setTextColor(...ink); }
  (o.sections || []).forEach(([h, txt]) => {
    if (!txt) return; need(40); y += 8;
    font('bold'); doc.setFontSize(11); doc.setTextColor(...accent); doc.text(h, M, y); y += 15;
    doc.setTextColor(...ink); font('normal'); doc.setFontSize(9.5);
    doc.splitTextToSize(txt, W - 2 * M).forEach((ln: string) => { need(13); doc.text(ln, M, y); y += 13; }); y += 4;
  });
  if (ds.qr) {
    need(130); y += 6;
    try { doc.addImage(ds.qr, 'PNG', M, y, 96, 96); } catch {}
    font('bold'); doc.setFontSize(9.5); doc.setTextColor(...ink); doc.text('Scan to pay with any UPI app', M + 108, y + 30);
    font('normal'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(ds.qrCaption || '', 260), M + 108, y + 45);
    y += 106;
  }
  need(ds.signature ? 90 : 34);
  if (ds.signature) {
    const h = 40, w = Math.min(150, (ds.signature.w / Math.max(1, ds.signature.h)) * h);
    try { doc.addImage(ds.signature.data, W - M - w, y + 6, w, h); } catch {}
    y += 50;
    doc.setDrawColor(200, 192, 180); doc.line(W - M - 160, y + 4, W - M, y + 4);
    font('normal'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text('Authorised signatory, ' + (st.legal_name || o.agencyName), W - M, y + 16, { align: 'right' });
    y += 24;
  } else { doc.setFontSize(8); doc.setTextColor(...muted); doc.text('For ' + (st.legal_name || o.agencyName), M, y + 22); y += 26; }
  if (ds.footer) { const pages = doc.getNumberOfPages(); for (let p = 1; p <= pages; p++) { doc.setPage(p); font('normal'); doc.setFontSize(8.5); doc.setTextColor(...accent); doc.text(ds.footer, W / 2, 822, { align: 'center' }); } }
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = o.file.replace(/[^\w.\- ]+/g, '_') + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return blob;
}
export { rs };
function hexOf(h: string) { const x = h.replace('#', ''); const f = x.length === 3 ? x.split('').map((c) => c + c).join('') : x.padEnd(6, '0'); return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)]; }
function tint(c: number[]): [number, number, number] { return c.map((v) => Math.round(v + (255 - v) * 0.88)) as [number, number, number]; }
