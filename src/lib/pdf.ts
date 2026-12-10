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
};

/** charcoal + burnt-orange letterhead PDF; returns a Blob and triggers a download */
export async function makePDF(o: Doc) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = 595, M = 40, st = o.settings || {};
  let y = 0;
  const ink = [42, 40, 38] as const, muted = [122, 116, 107] as const, accent = [200, 86, 31] as const;
  const head = () => {
    doc.setFillColor(...ink); doc.rect(0, 0, W, 92, 'F');
    doc.setFillColor(...accent); doc.rect(0, 92, W, 4, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.text(st.legal_name || o.agencyName || 'Agency', M, 40);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(214, 207, 197);
    doc.text(doc.splitTextToSize(st.address || '', 300), M, 56);
    doc.text([st.phones, st.email].filter(Boolean).join('   '), M, 80);
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(o.title.toUpperCase(), W - M, 40, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(214, 207, 197);
    if (o.no) doc.text(String(o.no), W - M, 56, { align: 'right' });
    if (st.gstin) doc.text('GSTIN ' + st.gstin, W - M, 70, { align: 'right' });
    y = 124; doc.setTextColor(...ink);
  };
  const need = (h: number) => { if (y + h > 800) { doc.addPage(); head(); } };
  head();
  if (o.to) {
    doc.setFontSize(8); doc.setTextColor(...muted); doc.text(o.to.label || 'BILL TO', M, y);
    doc.setTextColor(...ink); doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.text(o.to.name || '', M, y + 15);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    const ad = doc.splitTextToSize([o.to.address, o.to.gstin ? 'GSTIN ' + o.to.gstin : '', o.to.state ? 'Place of supply: ' + o.to.state : ''].filter(Boolean).join('\n'), 270);
    doc.text(ad, M, y + 29);
    let my = y;
    (o.meta || []).forEach(([k, v]) => { doc.setTextColor(...muted); doc.setFontSize(8.5); doc.text(k, W - M - 160, my + 4); doc.setTextColor(...ink); doc.setFontSize(9.5); doc.text(String(v), W - M, my + 4, { align: 'right' }); my += 15; });
    y = Math.max(y + 40 + ad.length * 11, my + 12);
  }
  if (o.table) {
    const t = o.table; const widths = t.widths || t.head.map(() => (W - 2 * M) / t.head.length);
    const xs: number[] = []; let acc = M; widths.forEach((w) => { xs.push(acc); acc += w; });
    need(50);
    doc.setFillColor(246, 241, 233); doc.rect(M, y, W - 2 * M, 22, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...ink);
    t.head.forEach((h, i) => { const r = t.align?.[i] === 'r'; doc.text(h.toUpperCase(), r ? xs[i] + widths[i] - 6 : xs[i] + 6, y + 14, { align: r ? 'right' : 'left' }); });
    y += 32; doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    t.rows.forEach((row) => {
      const cells = row.map((c, i) => doc.splitTextToSize(String(c ?? ''), widths[i] - 12));
      const h = Math.max(...cells.map((c) => c.length)) * 12 + 8; need(h);
      cells.forEach((c, i) => { const r = t.align?.[i] === 'r'; doc.text(c, r ? xs[i] + widths[i] - 6 : xs[i] + 6, y, { align: r ? 'right' : 'left' }); });
      y += h; doc.setDrawColor(230, 222, 209); doc.line(M, y - 6, W - M, y - 6);
    });
    y += 6;
  }
  (o.totals || []).forEach(([k, v, b]) => { need(18); doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(b ? 11.5 : 9.5); doc.text(k, W - M - 180, y); doc.text(v, W - M - 6, y, { align: 'right' }); y += b ? 20 : 15; });
  if (o.words) { need(16); doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(o.words, W - 2 * M), M, y + 4); y += 20; doc.setTextColor(...ink); }
  (o.sections || []).forEach(([h, txt]) => {
    if (!txt) return; need(40); y += 8;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...accent); doc.text(h, M, y); y += 15;
    doc.setTextColor(...ink); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.splitTextToSize(txt, W - 2 * M).forEach((ln: string) => { need(13); doc.text(ln, M, y); y += 13; }); y += 4;
  });
  need(30); doc.setFontSize(8); doc.setTextColor(...muted); doc.text('For ' + (st.legal_name || o.agencyName), M, y + 22);
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = o.file.replace(/[^\w.\- ]+/g, '_') + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return blob;
}
export { rs };
