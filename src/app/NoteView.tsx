import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { drawNote } from '../lib/drawings';
import { renderNote, slugify } from '../lib/markdown';

/** Jumps to a heading or footnote without touching the address, because the address is the note. */
function followInside(event: MouseEvent<HTMLElement>) {
  const href = (event.target as Element).closest('a')?.getAttribute('href');
  if (!href?.startsWith('#')) return;
  event.preventDefault();
  let id = href.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Not encoded after all.
  }
  const target = document.getElementById(id) ?? document.getElementById(`h-${slugify(id)}`);
  target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function NoteView({ text }: { text: string }) {
  const html = useMemo(() => renderNote(text).html, [text]);
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    drawNote(article.current!);
  }, [html]);
  return <article ref={article} className="note" onClick={followInside} dangerouslySetInnerHTML={{ __html: html }} />;
}
