'use client';
/** invoice look & feel: agency default → client's template → this invoice's own changes */

export const TEMPLATES: [string, string, string][] = [
  ['classic', 'Classic', 'Dark letterhead band with a colour stripe'],
  ['minimal', 'Minimal', 'White page, thin colour rule, lots of space'],
  ['bold', 'Bold', 'Full-colour header block'],
];
export const INV_COLORS = ['#C8561F', '#262523', '#1F5E8C', '#2E7D5B', '#7A3E9D', '#B23A48', '#8A6D1F'];
export const SHOW: [string, string][] = [
  ['logo', 'Logo'], ['sac', 'SAC code column'], ['tax_lines', 'GST breakdown'], ['words', 'Amount in words'],
  ['bank', 'Bank details'], ['qr', 'UPI QR code'], ['notes', 'Notes'], ['signature', 'Signature'],
];

export const DEFAULT_DESIGN = {
  template: 'classic', color: '#C8561F', font: 'sans', title: '', footer: '', terms: '',
  signature_url: '', fields: [] as string[],
  show: { logo: true, sac: true, tax_lines: true, words: true, bank: true, qr: true, notes: true, signature: false } as Record<string, boolean>,
};
export type Design = typeof DEFAULT_DESIGN;

export function designOf(settings: any, client?: any, inv?: any): Design {
  const base = { ...DEFAULT_DESIGN, ...(settings?.invoice || {}) };
  base.show = { ...DEFAULT_DESIGN.show, ...(settings?.invoice?.show || {}) };
  if (client?.invoice_template) base.template = client.invoice_template;
  const o = inv?.design || {};
  return { ...base, ...o, show: { ...base.show, ...(o.show || {}) }, fields: base.fields || [] };
}

export function upiLink(upi: string, name: string, amount: number, note: string) {
  const p = new URLSearchParams({ pa: upi, pn: name.slice(0, 40), am: (Math.round(amount * 100) / 100).toFixed(2), cu: 'INR', tn: note.slice(0, 60) });
  return 'upi://pay?' + p.toString().replace(/\+/g, '%20');
}

export async function qrDataUrl(text: string) {
  const QR = (await import('qrcode')).default;
  return QR.toDataURL(text, { margin: 1, width: 360, errorCorrectionLevel: 'M', color: { dark: '#262523', light: '#ffffff' } });
}

/** load a remote image as a data URL (for the PDF); returns '' if it can't be fetched */
export async function imageData(url?: string): Promise<{ data: string; w: number; h: number } | null> {
  if (!url) return null;
  try {
    const blob = await (await fetch(url, { mode: 'cors' })).blob();
    const data: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob); });
    const dims: { w: number; h: number } = await new Promise((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 1, h: 1 }); i.src = data; });
    // jsPDF reads PNG/JPEG reliably; convert anything else via canvas
    if (!/^data:image\/(png|jpe?g)/.test(data)) {
      const img = new Image(); img.src = data; await new Promise((r) => { img.onload = r; img.onerror = r; });
      const c = document.createElement('canvas'); c.width = dims.w; c.height = dims.h; c.getContext('2d')!.drawImage(img, 0, 0);
      return { data: c.toDataURL('image/png'), ...dims };
    }
    return { data, ...dims };
  } catch { return null; }
}

export const hexRgb = (h: string): [number, number, number] => {
  const x = (h || '#C8561F').replace('#', ''); const f = x.length === 3 ? x.split('').map((c) => c + c).join('') : x.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};
