// Everything the plugin does that does not need Obsidian, so it can be tested without it.
import { stripComments } from '../src/lib/comments';
import { findEmbeds, isImage, keyOf, nameOf } from '../src/lib/embeds';
import { packImages, type ImageData } from '../src/lib/images';
import { encodeNote, lengthAdvice, type Note } from '../src/lib/link';
import { pickSize, type Sizes } from '../src/lib/shrink';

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

/** Room for images, in characters. Nobody picks sizes here, so this keeps links from growing without end. */
export const IMAGE_ROOM = 30_000;

/** Gives an image from the vault in each size, or null when there is no such image. */
export type FindImage = (path: string) => Promise<Sizes | null>;

export interface ShareLink {
  link: string;
  /** How many %%hidden comments%% were left out. */
  comments: number;
  /** How many images are in the link. */
  images: number;
  /** Images there was no room for. */
  tooBig: string[];
  /** Other embedded files and notes, which stay in the vault. */
  missing: string[];
}

export async function makeShareLink(note: Note, site: string, findImage: FindImage = async () => null): Promise<ShareLink> {
  const { text, removed } = stripComments(note.text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const images: ImageData = new Map();
  const tooBig: string[] = [];
  const missing: string[] = [];
  let used = 0;
  for (const path of findEmbeds(text)) {
    const sizes = isImage(path) ? await findImage(path) : null;
    const data = sizes && sizes[pickSize(sizes, used)];
    if (!data) missing.push(nameOf(path));
    else if (used + data.length > IMAGE_ROOM) tooBig.push(nameOf(path));
    else {
      images.set(keyOf(path), data);
      used += data.length;
    }
  }
  const link = `${site}#${await encodeNote({ name: note.name, text: packImages(text, images) })}`;
  return { link, comments: removed, images: images.size, tooBig, missing };
}

/** What to say once the link is on the clipboard. */
export function describe({ link, comments, images, tooBig, missing }: ShareLink): string {
  const list = (names: string[]) => (names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names).join(', ');
  return [
    'Share link copied. Anyone who has it can read this note.',
    images && (images === 1 ? 'It includes a smaller copy of 1 image.' : `It includes smaller copies of ${images} images.`),
    tooBig.length && `No room in the link for ${list(tooBig)}. The website can save the note and its images as one file.`,
    missing.length && `Not in the link: ${list(missing)}.`,
    comments && (comments === 1 ? 'One hidden comment was left out.' : `${comments} hidden comments were left out.`),
    lengthAdvice(link.length),
  ].filter(Boolean).join('\n');
}
