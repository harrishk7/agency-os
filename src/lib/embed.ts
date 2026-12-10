/** turn a share link into something a frame or player can show */
export function embedOf(url?: string) {
  if (!url) return null;
  const u = url.trim();
  let m = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  if (m) return { kind: 'frame', src: `https://www.youtube.com/embed/${m[1]}` };
  m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return { kind: 'frame', src: `https://drive.google.com/file/d/${m[1]}/preview` };
  m = u.match(/vimeo\.com\/(\d+)/);
  if (m) return { kind: 'frame', src: `https://player.vimeo.com/video/${m[1]}` };
  if (/\.(mp4|webm|mov)(\?|$)/i.test(u)) return { kind: 'video', src: u };
  if (/\.(png|jpe?g|gif|webp)(\?|$)/i.test(u)) return { kind: 'image', src: u };
  return { kind: 'link', src: u };
}
