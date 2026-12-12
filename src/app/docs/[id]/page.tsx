'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import LinkExt from '@tiptap/extension-link';
import {
  Heading1, Heading2, Heading3, Bold, Italic, List, ListOrdered, ListChecks, Quote, Code, Minus, Link2, Trash2, FilePlus2, Copy, LayoutTemplate, Settings2, Type,
} from 'lucide-react';
import { Shell } from '@/components/shell';
import { Empty, Modal, Form, confirmBox } from '@/components/ui';
import { DocsTree } from '@/components/docs';
import { useClientList } from '@/components/editors';
import { useApp, useDb } from '@/lib/store';
import { sb } from '@/lib/supabase';
import { ago, cx } from '@/lib/utils';

export default function DocPage() { const { id } = useParams<{ id: string }>(); return <Shell title="Docs"><Doc key={id} /></Shell>; }

const SLASH = [
  { k: 'text', l: 'Text', i: Type, run: (e: any) => e.chain().focus().setParagraph().run() },
  { k: 'h1', l: 'Heading 1', i: Heading1, run: (e: any) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { k: 'h2', l: 'Heading 2', i: Heading2, run: (e: any) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { k: 'h3', l: 'Heading 3', i: Heading3, run: (e: any) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { k: 'bullet', l: 'Bulleted list', i: List, run: (e: any) => e.chain().focus().toggleBulletList().run() },
  { k: 'number', l: 'Numbered list', i: ListOrdered, run: (e: any) => e.chain().focus().toggleOrderedList().run() },
  { k: 'todo', l: 'Checklist', i: ListChecks, run: (e: any) => e.chain().focus().toggleTaskList().run() },
  { k: 'quote', l: 'Quote / callout', i: Quote, run: (e: any) => e.chain().focus().toggleBlockquote().run() },
  { k: 'code', l: 'Code block', i: Code, run: (e: any) => e.chain().focus().toggleCodeBlock().run() },
  { k: 'divider', l: 'Divider', i: Minus, run: (e: any) => e.chain().focus().setHorizontalRule().run() },
];

function Doc() {
  const { id } = useParams<{ id: string }>();
  const r = useRouter();
  const { caps, profile, toast } = useApp();
  const db = useDb();
  const clients = useClientList();
  const [doc, setDoc] = useState<any>(null);
  const [missing, setMissing] = useState(false);
  const [saved, setSaved] = useState<string>('');
  const [slash, setSlash] = useState<{ x: number; y: number; q: string; from: number } | null>(null);
  const [sel, setSel] = useState(0);
  const [opts, setOpts] = useState(false);
  const timer = useRef<any>(null);
  const docRef = useRef<any>(null);
  const canEdit = !!doc && (caps.staff || doc.created_by === profile?.id);

  // Changes waiting to be saved. Title and body edits are merged so one never
  // cancels the other (they used to share one timer and the last edit won).
  const pending = useRef<any>({});
  const loaded = useRef(false);
  const persist = useCallback((patch: any) => {
    pending.current = { ...pending.current, ...patch };
    clearTimeout(timer.current);
    setSaved('Saving…');
    timer.current = setTimeout(async () => {
      const toSave = pending.current;
      pending.current = {};
      const { error } = await sb().from('docs').update(toSave).eq('id', id);
      if (error) pending.current = { ...toSave, ...pending.current };
      setSaved(error ? 'Not saved: ' + error.message : 'Saved');
    }, 700);
  }, [id]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder: "Type '/' for headings, lists, checklists…" }), LinkExt.configure({ openOnClick: true, autolink: true })],
    content: '',
    editable: false,
    onUpdate: ({ editor: e }) => {
      persist({ content: e.getJSON() });
      const { from } = e.state.selection;
      const before = e.state.doc.textBetween(Math.max(0, from - 20), from, '\n', '\n');
      const m = before.match(/(?:^|\s)\/(\w*)$/);
      if (m) { const c = e.view.coordsAtPos(from); setSlash({ x: c.left, y: c.bottom + 6, q: m[1], from: from - m[1].length - 1 }); setSel(0); }
      else setSlash(null);
    },
  });

  useEffect(() => {
    sb().from('docs').select('*').eq('id', id).single().then(({ data }) => {
      if (!data) { setMissing(true); return; }
      setDoc(data); docRef.current = data;
    });
  }, [id]);
  useEffect(() => {
    if (!editor || !doc) return;
    // Load the saved body once. Re-running this on every title keystroke reset the
    // body and fired a content save that wiped out the pending title save.
    if (!loaded.current && docRef.current?.id === doc.id) { loaded.current = true; editor.commands.setContent(doc.content || '', false); }
    editor.setEditable(canEdit);
  }, [editor, doc, canEdit]);

  const items = SLASH.filter((s) => !slash || s.l.toLowerCase().includes(slash.q.toLowerCase()) || s.k.includes(slash.q.toLowerCase()));
  const runSlash = (it: any) => {
    if (!editor || !slash) return;
    editor.chain().focus().deleteRange({ from: slash.from, to: editor.state.selection.from }).run();
    it.run(editor); setSlash(null);
  };
  useEffect(() => {
    if (!slash) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
      else if (e.key === 'Enter') { if (items[sel]) { e.preventDefault(); e.stopPropagation(); runSlash(items[sel]); } }
      else if (e.key === 'Escape') setSlash(null);
    };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  });

  if (missing) return <Empty title="Doc not found" text="It was deleted, or it's private to someone else."><Link className="btn" href="/docs">All docs</Link></Empty>;
  const T = ({ on, act, label, children }: any) => <button type="button" className={cx(on && 'on')} onClick={act} aria-label={label} title={label}>{children}</button>;
  const e = editor;

  return (
    <div className="docs">
      <DocsTree current={id} />
      <div className="paper">
        {!doc ? <div className="loading">Loading…</div> : <>
          <div className="row" style={{ marginBottom: 6 }}>
            <span className="small muted" style={{ marginRight: 'auto' }}>{doc.is_template ? 'Template · ' : ''}{saved || 'Edited ' + ago(doc.updated_at)}</span>
            {doc.is_template && <button className="btn sm" onClick={async () => { const d = await db.insert('docs', { title: doc.title, content: e?.getJSON(), visibility: 'team' }, true); if (d) r.push('/docs/' + d.id); }}><Copy />Use template</button>}
            {canEdit && <button className="btn sm" onClick={async () => { const d = await db.insert('docs', { title: 'Untitled', parent_id: doc.id, client_id: doc.client_id, visibility: doc.visibility }, true); if (d) r.push('/docs/' + d.id); }}><FilePlus2 />Sub-page</button>}
            {canEdit && <button className="btn sm icon" aria-label="Doc settings" onClick={() => setOpts(true)}><Settings2 /></button>}
          </div>
          <input className="ttl" aria-label="Title" value={doc.title} readOnly={!canEdit} onChange={(ev) => { setDoc({ ...doc, title: ev.target.value }); persist({ title: ev.target.value }); }} placeholder="Untitled" />
          {canEdit && e && <div className="etool" role="toolbar" aria-label="Formatting">
            <T label="Heading 1" on={e.isActive('heading', { level: 1 })} act={() => e.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 /></T>
            <T label="Heading 2" on={e.isActive('heading', { level: 2 })} act={() => e.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 /></T>
            <T label="Heading 3" on={e.isActive('heading', { level: 3 })} act={() => e.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 /></T>
            <T label="Bold" on={e.isActive('bold')} act={() => e.chain().focus().toggleBold().run()}><Bold /></T>
            <T label="Italic" on={e.isActive('italic')} act={() => e.chain().focus().toggleItalic().run()}><Italic /></T>
            <T label="Bulleted list" on={e.isActive('bulletList')} act={() => e.chain().focus().toggleBulletList().run()}><List /></T>
            <T label="Numbered list" on={e.isActive('orderedList')} act={() => e.chain().focus().toggleOrderedList().run()}><ListOrdered /></T>
            <T label="Checklist" on={e.isActive('taskList')} act={() => e.chain().focus().toggleTaskList().run()}><ListChecks /></T>
            <T label="Quote" on={e.isActive('blockquote')} act={() => e.chain().focus().toggleBlockquote().run()}><Quote /></T>
            <T label="Code" on={e.isActive('codeBlock')} act={() => e.chain().focus().toggleCodeBlock().run()}><Code /></T>
            <T label="Divider" act={() => e.chain().focus().setHorizontalRule().run()}><Minus /></T>
            <T label="Link (paste a URL in the box first)" on={e.isActive('link')} act={() => { if (e.isActive('link')) { e.chain().focus().unsetLink().run(); return; } const url = (document.getElementById('linkurl') as HTMLInputElement)?.value?.trim(); if (url) e.chain().focus().setLink({ href: url }).run(); else toast('Paste a URL in the box, select the text, then press link', true); }}><Link2 /></T>
            <input id="linkurl" placeholder="https:// link" style={{ width: 170, minHeight: 32, fontSize: 13 }} aria-label="Link URL" />
          </div>}
          <EditorContent editor={editor} />
        </>}
      </div>
      {slash && items.length > 0 && <div className="slash" style={{ left: Math.min(slash.x, (typeof window !== 'undefined' ? window.innerWidth : 999) - 270), top: slash.y }} role="listbox">
        {items.map((it, i) => <button key={it.k} className={cx(i === sel && 'sel')} onMouseDown={(ev) => { ev.preventDefault(); runSlash(it); }}><it.i />{it.l}</button>)}
      </div>}
      <Modal open={opts} onClose={() => setOpts(false)}>
        <h2>Doc settings</h2>
        {doc && <Form cols={1} value={doc} onChange={(v) => setDoc(v)} fields={[
          { k: 'visibility', l: 'Who can see it', t: 'select', o: [['team', 'Whole team (editors and designers too)'], ['staff', 'Managers only'], ['private', 'Only me']] },
          { k: 'client_id', l: 'Client', t: 'select', o: clients.map((c: any) => [c.id, c.name]), blank: 'Agency-wide' },
          { k: 'is_template', l: 'Use as a template', t: 'check' },
        ]} />}
        <div className="acts">
          <button className="btn ghost danger" onClick={async () => { if (await confirmBox('Delete this doc and its sub-pages?')) { await db.remove('docs', doc.id); r.replace('/docs'); } }}><Trash2 />Delete</button>
          <button className="btn pri" onClick={async () => { await db.update('docs', doc.id, { visibility: doc.visibility, client_id: doc.client_id || null, is_template: !!doc.is_template }); setOpts(false); }}>Save</button>
        </div>
      </Modal>
    </div>
  );
}
