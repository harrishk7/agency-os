'use client';
import { useMemo, useRef, useState } from 'react';
import { ImagePlus, Link2, Palette, Type, StickyNote, Trash2, Share2, Copy, ExternalLink, GripVertical, X } from 'lucide-react';
import { useApp, useDb, useRows, toastNow } from '@/lib/store';
import { sb } from '@/lib/supabase';
import { embedOf } from '@/lib/embed';
import { Modal as UiModal, Empty, confirmBox } from './ui';

function Modal({ title, close, foot, wide, children }: { title: string; close: () => void; foot?: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return <UiModal open onClose={close} wide={wide}><div className="row"><h3 style={{ margin: 0, flex: 1 }}>{title}</h3><button className="btn icon ghost" aria-label="Close" onClick={close}><X /></button></div>{children}{foot && <div className="acts">{foot}</div>}</UiModal>;
}
import { uid } from '@/lib/utils';

export const MOOD_KINDS: [string, string][] = [['image', 'Images'], ['link', 'Links'], ['video', 'Videos'], ['color', 'Colours'], ['font', 'Fonts'], ['note', 'Notes']];

/** upload an image to the agency's folder in the uploads bucket; returns public url + path */
export async function uploadImage(agencyId: string, file: File, folder = 'mood') {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image`);
  if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} is over 8 MB`);
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${agencyId}/${folder}/${uid()}.${ext}`;
  const { error } = await sb().storage.from('uploads').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message.includes('Bucket not found') ? 'File uploads are not set up yet. Run the latest database update.' : error.message);
  return { url: sb().storage.from('uploads').getPublicUrl(path).data.publicUrl, path };
}

const isImageUrl = (u: string) => /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(u) || /images\.unsplash|pinimg\.com|googleusercontent/.test(u);
const kindOfUrl = (u: string) => (isImageUrl(u) ? 'image' : /youtu|vimeo|instagram\.com\/(reel|p)\/|\.mp4/.test(u) ? 'video' : 'link');

export function MoodBoard({ clientId, contentId, compact }: { clientId: string; contentId?: string; compact?: boolean }) {
  const { agency, caps, profile } = useApp();
  const db = useDb();
  const { rows } = useRows('mood_items', { filter: (q) => (contentId ? q.eq('content_id', contentId) : q.eq('client_id', clientId)), order: 'position', asc: true, deps: [clientId, contentId] });
  const [tag, setTag] = useState('');
  const [kind, setKind] = useState('');
  const [busy, setBusy] = useState(0);
  const [add, setAdd] = useState<any>(null);
  const [view, setView] = useState<any>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [share, setShare] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const tags = useMemo(() => [...new Set(rows.flatMap((r: any) => r.tags || []))].sort(), [rows]);
  const list = rows.filter((r: any) => (!tag || (r.tags || []).includes(tag)) && (!kind || r.kind === kind));
  const nextPos = () => (rows.length ? Math.max(...rows.map((r: any) => +r.position || 0)) + 1 : 1);
  const base = { agency_id: agency.id, client_id: clientId, content_id: contentId || null };
  const canEdit = (r: any) => caps.staff || r.created_by === profile?.id;

  const upload = async (files: FileList | File[]) => {
    const arr = [...files].filter((f) => f.type.startsWith('image/'));
    if (!arr.length) return toastNow('Drop image files (PNG, JPG, WebP, GIF)');
    setBusy(arr.length);
    let pos = nextPos(), ok = 0;
    for (const f of arr) {
      try {
        const { url, path } = await uploadImage(agency.id, f);
        if (await db.insert('mood_items', { ...base, kind: 'image', url, storage_path: path, title: f.name.replace(/\.[^.]+$/, ''), position: pos++, tags: tag ? [tag] : [] })) ok++;
      } catch (e: any) { toastNow(e.message); }
      setBusy((n) => n - 1);
    }
    if (ok) toastNow(`${ok} image${ok > 1 ? 's' : ''} added`, false);
  };

  const saveAdd = async () => {
    const a = add; if (!a) return;
    if (['link', 'image', 'video'].includes(a.kind) && !/^https?:\/\//.test(a.url || '')) return toastNow('Paste a full link starting with https://');
    if (a.kind === 'color' && !/^#?[0-9a-f]{3,8}$/i.test(a.color || '')) return toastNow('Enter a colour like #E8622C');
    if (['font', 'note'].includes(a.kind) && !a.title?.trim()) return toastNow(a.kind === 'font' ? 'Enter the font name' : 'Write the note');
    const k = a.kind === 'link' ? kindOfUrl(a.url) : a.kind;
    const row = { ...base, kind: k, url: a.url || null, title: a.title?.trim() || null, note: a.note?.trim() || null, color: a.color ? (a.color.startsWith('#') ? a.color : '#' + a.color) : null, tags: (a.tags || '').split(',').map((t: string) => t.trim()).filter(Boolean), position: a.id ? a.position : nextPos() };
    const saved = a.id ? await db.update('mood_items', a.id, row) : await db.insert('mood_items', row);
    if (saved) setAdd(null);
  };

  const remove = async (r: any) => {
    if (!(await confirmBox('Remove this from the mood board?', 'Remove', r.title || 'Uploaded images are deleted too.'))) return;
    if (r.storage_path) await sb().storage.from('uploads').remove([r.storage_path]);
    await db.remove('mood_items', r.id); setView(null);
  };

  const drop = async (targetId: string) => {
    if (!drag || drag === targetId) return setDrag(null);
    const ordered = rows.filter((r: any) => r.id !== drag);
    const ti = ordered.findIndex((r: any) => r.id === targetId);
    const before = ordered[ti - 1], target = ordered[ti];
    const pos = before ? (+before.position + +target.position) / 2 : +target.position - 1;
    setDrag(null);
    await db.update('mood_items', drag, { position: pos });
  };

  const makeShare = async () => {
    const token = (crypto as any).randomUUID().replace(/-/g, '') + uid();
    const { error } = await sb().from('share_links').insert({ agency_id: agency.id, kind: 'mood', client_id: clientId, content_id: contentId || null, token });
    if (error) return toastNow(error.message);
    setShare(`${location.origin}/m/${token}`);
  };

  return (
    <div className="col" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); } }}>
      <div className="bar">
        <div className="row">
          <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: 'auto' }}><option value="">Everything ({rows.length})</option>{MOOD_KINDS.map(([k, l]) => <option key={k} value={k}>{l} ({rows.filter((r: any) => r.kind === k).length})</option>)}</select>
          {tags.length > 0 && <div className="chips">{tags.map((t) => <button key={t} className={'chipbtn' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}</div>}
        </div>
        <div className="row grow">
          {caps.staff && !compact && <button className="btn" onClick={makeShare}><Share2 />Share with client</button>}
          <button className="btn" onClick={() => setAdd({ kind: 'link' })}><Link2 />Link</button>
          <button className="btn" onClick={() => setAdd({ kind: 'color', color: '#' })}><Palette />Colour</button>
          {!compact && <button className="btn" onClick={() => setAdd({ kind: 'font' })}><Type />Font</button>}
          <button className="btn" onClick={() => setAdd({ kind: 'note' })}><StickyNote />Note</button>
          <button className="btn pri" disabled={busy > 0} onClick={() => fileRef.current?.click()}><ImagePlus />{busy ? `Uploading ${busy}…` : 'Upload images'}</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }} />
        </div>
      </div>

      <div className={'moodwrap' + (over ? ' over' : '')}>
        {list.length ? <div className={'mood' + (compact ? ' compact' : '')}>
          {list.map((r: any) => (
            <div key={r.id} className={'mi mi-' + r.kind + (drag === r.id ? ' dragging' : '')} draggable={canEdit(r)} onDragStart={(e) => { e.dataTransfer.setData('text/plain', r.id); setDrag(r.id); }} onDragOver={(e) => drag && e.preventDefault()} onDrop={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); drop(r.id); } }} onDragEnd={() => setDrag(null)}>
              <button className="mibody" onClick={() => setView(r)} aria-label={'Open ' + (r.title || r.kind)}><MoodTile r={r} /></button>
              {canEdit(r) && <span className="mitools"><span className="grip" aria-hidden><GripVertical /></span></span>}
            </div>
          ))}
        </div> : <Empty title={rows.length ? 'Nothing matches this filter' : 'Start the mood board'} text={rows.length ? undefined : 'Drop images here, or add links, colours, fonts and notes. Everyone on the team sees the same board.'} />}
        {over && <div className="dropzone"><ImagePlus />Drop images to add them</div>}
      </div>

      {add && <Modal title={add.id ? 'Edit item' : ({ link: 'Add a link', color: 'Add a colour', font: 'Add a font', note: 'Add a note', image: 'Image', video: 'Video' } as any)[add.kind]} close={() => setAdd(null)}
        foot={<><button className="btn" onClick={() => setAdd(null)}>Cancel</button><button className="btn pri" onClick={saveAdd}>Save</button></>}>
        <div className="col">
          {['link', 'image', 'video'].includes(add.kind) && <div className="fld"><label htmlFor="mu">Link</label><input id="mu" autoFocus placeholder="https://… (Pinterest, Instagram, YouTube, Behance, image link)" value={add.url || ''} onChange={(e) => setAdd({ ...add, url: e.target.value })} /><span className="tiny muted">Image links show as pictures, YouTube and Vimeo play inline, anything else opens in a new tab.</span></div>}
          {add.kind === 'color' && <div className="fld"><label htmlFor="mc">Colour</label><div className="row nw"><input type="color" aria-label="Pick colour" value={/^#[0-9a-f]{6}$/i.test(add.color) ? add.color : '#e8622c'} onChange={(e) => setAdd({ ...add, color: e.target.value })} style={{ width: 52, padding: 2 }} /><input id="mc" autoFocus placeholder="#E8622C" value={add.color || ''} onChange={(e) => setAdd({ ...add, color: e.target.value })} /></div></div>}
          <div className="fld"><label htmlFor="mt">{add.kind === 'font' ? 'Font name' : add.kind === 'note' ? 'Note' : 'Title'}</label>
            {add.kind === 'note' ? <textarea id="mt" autoFocus rows={4} value={add.title || ''} onChange={(e) => setAdd({ ...add, title: e.target.value })} /> : <input id="mt" placeholder={add.kind === 'font' ? 'Playfair Display' : add.kind === 'color' ? 'Brand orange' : 'Optional'} value={add.title || ''} onChange={(e) => setAdd({ ...add, title: e.target.value })} />}</div>
          {add.kind !== 'note' && <div className="fld"><label htmlFor="mn">Why it's here</label><input id="mn" placeholder="Optional, e.g. lighting reference for the shoot" value={add.note || ''} onChange={(e) => setAdd({ ...add, note: e.target.value })} /></div>}
          <div className="fld"><label htmlFor="mg">Tags</label><input id="mg" placeholder="shoot, diwali, typography (comma separated)" value={add.tags ?? tag} onChange={(e) => setAdd({ ...add, tags: e.target.value })} /></div>
        </div>
      </Modal>}

      {view && <Modal title={view.title || MOOD_KINDS.find((k) => k[0] === view.kind)?.[1].replace(/s$/, '') || 'Item'} close={() => setView(null)} wide
        foot={<>{canEdit(view) && <button className="btn danger" onClick={() => remove(view)}><Trash2 />Remove</button>}<span style={{ flex: 1 }} />{view.url && <a className="btn" href={view.url} target="_blank" rel="noopener"><ExternalLink />Open original</a>}{canEdit(view) && <button className="btn pri" onClick={() => { setAdd({ ...view, tags: (view.tags || []).join(', ') }); setView(null); }}>Edit</button>}</>}>
        <div className="col">
          <MoodTile r={view} big />
          {view.note && <p>{view.note}</p>}
          {(view.tags || []).length > 0 && <div className="chips">{view.tags.map((t: string) => <span key={t} className="chip">#{t}</span>)}</div>}
        </div>
      </Modal>}

      {share && <Modal title="Mood board link" close={() => setShare('')} foot={<><a className="btn" href={share} target="_blank" rel="noopener"><ExternalLink />Preview</a><button className="btn pri" onClick={() => { navigator.clipboard?.writeText(share); toastNow('Link copied', false); }}><Copy />Copy link</button></>}>
        <p className="small">Anyone with this link can view the board without logging in, for 60 days. They can't edit it.</p>
        <input readOnly value={share} onFocus={(e) => e.target.select()} aria-label="Share link" />
      </Modal>}
    </div>
  );
}

export function MoodTile({ r, big }: { r: any; big?: boolean }) {
  if (r.kind === 'image') return <img src={r.url} alt={r.title || 'Mood image'} loading="lazy" className={big ? 'mbig' : undefined} />;
  if (r.kind === 'color') return <div className="msw"><div style={{ background: r.color, height: big ? 220 : 96, borderRadius: 10 }} /><div className="mcap"><b>{r.title || r.color}</b><span className="num">{(r.color || '').toUpperCase()}</span></div></div>;
  if (r.kind === 'font') return <div className="mfont"><div style={{ fontFamily: `'${r.title}', var(--display)`, fontSize: big ? 44 : 30, lineHeight: 1.1 }}>Aa Bb 123</div><div className="mcap"><b>{r.title}</b></div><link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(r.title || '')}&display=swap`} /></div>;
  if (r.kind === 'note') return <div className="mnote">{r.title}</div>;
  const em = embedOf(r.url || '');
  if (big && em?.kind === 'frame') return <iframe src={em.src} className="mframe" allow="autoplay; encrypted-media; fullscreen" title={r.title || 'Video'} />;
  if (big && em?.kind === 'video') return <video src={em.src} controls className="mbig" />;
  let host = ''; try { host = new URL(r.url).hostname.replace(/^www\./, ''); } catch {}
  const yt = (r.url || '').match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  if (yt) return <div><div className="mthumb"><img src={`https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`} alt={r.title || 'YouTube video'} loading="lazy" /><span className="mplay">▶</span></div>{(r.title || r.note) && <div className="mlink" style={{ paddingTop: 8 }}>{r.title && <b>{r.title}</b>}{r.note && <span className="small">{r.note}</span>}</div>}</div>;
  return <div className="mlink">{r.kind === 'video' ? '▶ ' : ''}<b>{r.title || host}</b><span className="small muted ell">{host}</span>{r.note && <span className="small">{r.note}</span>}</div>;
}
