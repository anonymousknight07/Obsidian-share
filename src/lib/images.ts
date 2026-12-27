import { cleanPath, keyOf, nameOf, replaceEmbeds } from './embeds';

// Images travel at the end of the note, inside an Obsidian comment:
//
//   %%images
//   data:image/webp;base64,UklGR... plan.png
//   %%
//
// The note's own text stays exactly as written. The note's comments are always removed
// before this is added, so nothing a person writes can be mistaken for it.
const BLOCK = /\n\n%%images\n([\s\S]*)\n%%\s*$/;
const LINE = /^(data:image\/(?:webp|jpeg|png|gif|svg\+xml);base64,[A-Za-z0-9+/]+=*) (.+)$/;

/** Image data by file, using `keyOf` for the names. */
export type ImageData = Map<string, string>;

export function packImages(text: string, images: ImageData): string {
  const lines = new Map<string, string>();
  replaceEmbeds(text, ({ path }) => {
    const data = images.get(keyOf(path));
    if (data) lines.set(keyOf(path), `${data} ${path}`);
    return null;
  });
  return lines.size ? `${text}\n\n%%images\n${[...lines.values()].join('\n')}\n%%` : text;
}

export function unpackImages(packed: string): { text: string; images: ImageData } {
  const images: ImageData = new Map();
  const block = BLOCK.exec(packed);
  if (!block) return { text: packed, images };
  for (const line of block[1].split('\n')) {
    const image = LINE.exec(line);
    if (image) images.set(keyOf(image[2]), image[1]);
  }
  return { text: packed.slice(0, block.index), images };
}

/** Puts the images where they belong in the text, so the Markdown works in any editor. */
export function inlineImages(packed: string): string {
  const { text, images } = unpackImages(packed);
  if (!images.size) return text;
  return replaceEmbeds(text, ({ path, text: label }) => {
    const data = images.get(keyOf(path));
    if (!data) return null;
    const alt = /^\d+(x\d+)?$/.test(label) ? `${nameOf(path)}|${label}` : label || nameOf(path);
    return `![${alt}](${data})`;
  });
}

/** A name that works inside ![[ ]], for an image added to a note that does not mention it. */
export const embeddableName = (name: string) => cleanPath(name.replace(/%/g, ' ').replace(/[[\]|#^\\/:]+/g, '-'));
