// Loaded only for notes with maths. See drawings.ts.
import katex from 'katex';
import css from 'katex/dist/katex.min.css?inline';

const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

/** KaTeX draws only the name of a command it does not trust, in this colour. */
const REFUSED = 'var(--refused)';

/** Throws when the source is not valid, or uses a command that a note may not use. */
export function formula(source: string, displayMode: boolean, macros: object): string {
  const drawing = katex.renderToString(source, {
    displayMode,
    macros: macros as Record<string, string>,
    globalGroup: true, // keeps \newcommand in `macros`
    trust: false, // no links, images, classes, ids or styles from the note
    strict: false, // accept what Obsidian accepts, without filling the console with warnings
    maxSize: 50, // em
    maxExpand: 1000,
    errorColor: REFUSED,
  });
  if (drawing.includes(REFUSED)) throw new Error('This formula uses a command that notes may not use.');
  return drawing;
}

/** Fonts are fetched when text first needs them, which is too late for the print window. */
export const loadFonts = () =>
  Promise.allSettled([...(document.fonts ?? [])].filter((font) => font.family.includes('KaTeX')).map((font) => font.load()));

/** The styles with their fonts inside, for a page that has to work on its own. */
export async function portableStyles(): Promise<string> {
  let portable = css;
  const addresses = new Set([...css.matchAll(/url\((?!["']?data:)["']?([^)"']+)["']?\)/g)].map((match) => match[1]));
  await Promise.allSettled(
    [...addresses].map(async (address) => {
      const font = await (await fetch(address)).blob();
      const data = await new Promise<string>((done, failed) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result as string);
        reader.onerror = failed;
        reader.readAsDataURL(font);
      });
      portable = portable.split(address).join(data);
    }),
  );
  return portable;
}
