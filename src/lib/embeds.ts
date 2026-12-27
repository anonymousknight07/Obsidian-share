import { CODE } from './comments';

/** Something a note shows from the vault: ![[plan.png|300]] or ![A plan](img/plan.png). */
export interface Embed {
  /** The file as the note writes it, without %20s and heading marks. */
  path: string;
  /** What follows the | in a wikilink, or the text in the brackets. */
  text: string;
}

const EMBED = new RegExp(
  [
    CODE.source,
    /!\[\[([^\]|\n]+?)(?:\\?\|([^\]\n]*))?\]\]/.source,
    /!\[([^\]\n]*)\]\((?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\)/.source,
  ].join('|'),
  'gm',
);

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export const isWebAddress = (address: string) => /^(https?:|data:)/i.test(address);
export const cleanPath = (path: string) => decode(path.trim()).replace(/#.*$/, '').replace(/^\.?\//, '').normalize('NFC');
export const nameOf = (path: string) => path.split('/').pop() || path;
export const isImage = (path: string) => /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(path);
/** Two mentions of one file count as the same when only their capitals differ. */
export const keyOf = (path: string) => cleanPath(path).toLowerCase();

/** Calls `change` for every embedded file outside code. Return null to leave one as it is. */
export function replaceEmbeds(text: string, change: (embed: Embed) => string | null): string {
  return text.replace(EMBED, (match, _indent, _fence, wiki, label, alt, bracketed, plain) => {
    const path: string | undefined = wiki ?? bracketed ?? plain;
    if (path === undefined || isWebAddress(path)) return match;
    return change({ path: cleanPath(path), text: (wiki === undefined ? alt : label) ?? '' }) ?? match;
  });
}

/** Every embedded file once, in the order the note shows them. */
export function findEmbeds(text: string): string[] {
  const found = new Map<string, string>();
  replaceEmbeds(text, ({ path }) => {
    if (!found.has(keyOf(path))) found.set(keyOf(path), path);
    return null;
  });
  return [...found.values()];
}

/** Picks the file a note means. The folder only matters when two files share a name. */
export function matchFile<T>(path: string, files: T[], pathOf: (file: T) => string): T | undefined {
  const wanted = keyOf(path);
  const sameName = files.filter((file) => nameOf(keyOf(pathOf(file))) === nameOf(wanted));
  return sameName.find((file) => `/${keyOf(pathOf(file))}`.endsWith(`/${wanted.replace(/^(\.\.\/)+/, '')}`)) ?? sameName[0];
}
