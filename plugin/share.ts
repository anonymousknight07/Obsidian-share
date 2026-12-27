// Everything the plugin does that does not need Obsidian, so it can be tested without it.
import { stripComments, withoutCode } from '../src/lib/comments';
import { encodeNote, lengthAdvice, type Note } from '../src/lib/link';

export const DEFAULT_SITE = 'https://obishare.vercel.app/app/';

/** Tidies the address of the reader app. Returns null if a link could not open there. */
export function readSite(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  // The reader can only unlock notes on a secure page. Browsers count this computer as one.
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null;
  return `${url.origin}${url.pathname.replace(/\/*$/, '/')}`;
}

export interface ShareLink {
  link: string;
  /** How many %%hidden comments%% were left out. */
  comments: number;
  /** Embedded files and notes that stay in the vault. */
  missing: string[];
}

/** Reads the text itself, because Obsidian's index can lag behind an edit made a moment ago. */
function findEmbeds(text: string): string[] {
  const found = new Set<string>();
  for (const [, wiki, image] of withoutCode(text).matchAll(/!\[\[([^\]|\n]+)|!\[[^\]\n]*\]\(<?([^)>\n]+)/g)) {
    if (wiki) found.add(wiki.trim());
    else if (!/^(https?:|data:)/i.test(image)) found.add(fileOf(image));
  }
  return [...found];
}

function fileOf(address: string): string {
  const name = address.replace(/\s+["'].*$/, '').split('/').pop() ?? address;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

export async function makeShareLink(note: Note, site: string): Promise<ShareLink> {
  const { text, removed } = stripComments(note.text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const link = `${site}#${await encodeNote({ name: note.name, text })}`;
  return { link, comments: removed, missing: findEmbeds(text) };
}

/** What to say once the link is on the clipboard. */
export function describe({ link, comments, missing }: ShareLink): string {
  const shown = missing.length > 4 ? [...missing.slice(0, 3), `${missing.length - 3} more`] : missing;
  return [
    'Share link copied. Anyone who has it can read this note.',
    missing.length && `Not in the link: ${shown.join(', ')}.`,
    comments && (comments === 1 ? 'One hidden comment was left out.' : `${comments} hidden comments were left out.`),
    lengthAdvice(link.length),
  ].filter(Boolean).join('\n');
}
