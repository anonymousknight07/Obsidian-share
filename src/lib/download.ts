import noteCss from '../styles/note.css?inline';
import { drawNote } from './drawings';
import { inlineImages } from './images';
import type { Note } from './link';
import { renderNote } from './markdown';

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const firstHeading = (text: string) => /^#\s+(.+)$/m.exec(text)?.[1].trim();

export const titleOf = (note: Note) => note.name || firstHeading(note.text) || 'Untitled note';

/** Obsidian shows the file name above the note. Skip it when the note opens with the same heading. */
export const needsTitle = (note: Note) => !!note.name && note.name !== firstHeading(note.text);

/** A file name that Windows, macOS and Linux all accept. */
// eslint-disable-next-line no-control-regex
export const fileName = (note: Note) => titleOf(note).replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, '').trim().slice(0, 100) || 'note';

const noteHtml = (note: Note) =>
  (needsTitle(note) ? `<h1>${escapeHtml(note.name)}</h1>\n` : '') + renderNote(note.text).html;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadMarkdown(note: Note) {
  save(new Blob([inlineImages(note.text)], { type: 'text/markdown' }), `${fileName(note)}.md`);
}

export async function noteAsPage(note: Note): Promise<string> {
  const page = document.createElement('template'); // unlike a <div>, it loads no images
  page.innerHTML = noteHtml(note);
  await drawNote(page.content);
  const mathsCss = page.content.querySelector('.katex') ? await (await import('./maths')).portableStyles() : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(titleOf(note))}</title>
<style>
:root { color-scheme: light dark; }
body { max-width: 44rem; margin: 3rem auto; padding: 0 1.25rem; font-family: system-ui, sans-serif; }
@media screen and (prefers-color-scheme: dark) { html { background: #1e1036; } }
@media print { body { max-width: none; margin: 0; padding: 0; background: none; } }
${noteCss}
${mathsCss}
</style>
</head>
<body class="note">
${page.innerHTML}
</body>
</html>
`;
}

export async function downloadPage(note: Note) {
  save(new Blob([await noteAsPage(note)], { type: 'text/html' }), `${fileName(note)}.html`);
}

/**
 * Opens the browser's print window, which saves a PDF with real, selectable text.
 * Drawing the PDF here instead gave a large picture of the page.
 */
export async function printNote(note: Note) {
  const page = document.createElement('div');
  page.className = 'note paper print-only';
  page.innerHTML = noteHtml(note);
  page.querySelectorAll('details').forEach((el) => (el.open = true));
  document.body.append(page);
  await drawNote(page);

  const images = [...page.querySelectorAll('img')].map((img) => {
    img.loading = 'eager';
    return img.decode().catch(() => {});
  });
  const fonts = page.querySelector('.katex') && (await import('./maths')).loadFonts();
  await Promise.race([Promise.all([...images, fonts]), new Promise((done) => setTimeout(done, 4000))]);

  const title = document.title;
  document.title = fileName(note); // browsers suggest this as the name of the PDF
  window.addEventListener('afterprint', () => {
    page.remove();
    document.title = title;
  }, { once: true });
  window.print();
}
