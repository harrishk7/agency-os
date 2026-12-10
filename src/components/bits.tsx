'use client';
import { useMemo } from 'react';
import { Film, Image as ImageIcon, LayoutGrid, Circle, Video, FileText, Megaphone, Globe, Camera } from 'lucide-react';
import { useApp } from '@/lib/store';
import { stageLabel, stageTone, fdate, today, localDate } from '@/lib/utils';
import { Avatar, Chip } from './ui';

export function useMemberMap() {
  const { members } = useApp();
  return useMemo(() => { const m: Record<string, any> = {}; members.forEach((x) => (m[x.user_id] = x)); return m; }, [members]);
}
export const StageChip = ({ s }: { s: string }) => <Chip tone={stageTone(s)}>{stageLabel(s)}</Chip>;
export function Person({ id, map }: { id?: string | null; map: Record<string, any> }) {
  const m = id ? map[id] : null;
  return <Avatar name={m?.name || '—'} src={m?.profile?.avatar_url} title={m?.name || 'Unassigned'} />;
}
export const FormatIcon = ({ f }: { f: string }) => {
  const I = ({ reel: Film, post: ImageIcon, carousel: LayoutGrid, story: Circle, video: Video, blog: FileText, ad: Megaphone, website: Globe, photo: Camera } as any)[f] || Film;
  return <I />;
};
/** the date that matters most for an item (editor deadline, else publish) */
export const dueOf = (c: any) => c.hard_date || localDate(c.publish_at);
export const isLate = (c: any) => { const d = dueOf(c); return !!d && d < today() && !['approved', 'published'].includes(c.stage); };
export function DueChip({ c }: { c: any }) {
  const d = dueOf(c); if (!d) return null;
  const late = isLate(c), t = today();
  return <Chip tone={late ? 'bad' : d === t ? 'acc' : 'mute'}>{late ? 'Late · ' : d === t ? 'Today · ' : ''}{fdate(d)}</Chip>;
}
