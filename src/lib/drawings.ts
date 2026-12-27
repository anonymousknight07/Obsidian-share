import DOMPurify from 'dompurify';

/** What renderNote() leaves for this file to draw. Each one holds its source as plain text. */
const MATHS = '.math';
const DIAGRAMS = 'pre.mermaid';

// Drawings need SVG and inline styles, which the rest of a note may not use. So they get
// a sanitizer of their own, and only what KaTeX and Mermaid drew passes through it.
const purifier = DOMPurify(window);

/** CSS that fetches something. A drawing may only point at its own parts, as in url(#fade). */
const FETCHES = /url\((?!["']?#)|image(-set)?\(|src\(|\\/i;

purifier.addHook('uponSanitizeAttribute', (_node, attribute) => {
  const isCss = !/^(href|class|aria-.+)$/.test(attribute.attrName);
  if (isCss && FETCHES.test(attribute.attrValue)) attribute.keepAttr = false;
});
purifier.addHook('afterSanitizeAttributes', (node) => {
  if (node.nodeName.toLowerCase() !== 'a') return;
  if (!/^(https?|mailto):/i.test(node.getAttribute('href') ?? '')) node.removeAttribute('href');
  node.setAttribute('target', '_blank');
  node.setAttribute('rel', 'noopener noreferrer');
});

export const cleanDrawing = (drawing: string): DocumentFragment =>
  purifier.sanitize(drawing, {
    USE_PROFILES: { svg: true, mathMl: true }, // neither has scripts, event handlers or foreignObject
    ADD_TAGS: ['span'],
    ADD_ATTR: ['href', 'target', 'rel'],
    FORBID_TAGS: ['style', 'image', 'animatecolor', 'animatemotion', 'animatetransform'],
    FORBID_ATTR: ['xlink:href'],
    ADD_FORBID_CONTENTS: ['annotation'], // KaTeX's copy of the source, which would show up as text
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })!;

async function drawMaths(places: Element[]) {
  const { formula } = await import('./maths');
  const macros = {}; // \newcommand in one formula works in the ones after it, as in Obsidian
  for (const place of places) {
    const [, dollars, source] = /^(\$\$?)([^]+)\1$/.exec(place.textContent!.trim()) ?? [];
    if (!source) continue;
    try {
      place.replaceWith(cleanDrawing(formula(source, dollars === '$$', macros)));
    } catch {
      // Not valid maths, so its source stays.
    }
  }
}

async function drawDiagrams(places: Element[]) {
  const { diagram } = await import('./diagrams');
  for (const place of places) {
    try {
      const box = document.createElement('div');
      box.className = 'diagram';
      // Two drawings, because a diagram's colours are fixed when it is drawn. note.css shows
      // the one that fits, which also works in print and in a downloaded page.
      for (const theme of ['light', 'dark'] as const) {
        const { svg, width } = await diagram(place.textContent!, theme);
        box.append(cleanDrawing(svg));
        const drawn = box.lastElementChild as SVGElement;
        drawn.classList.add(`on-${theme}`);
        drawn.setAttribute('role', 'group'); // as an "img", screen readers would skip its words
        drawn.style.minWidth = `${Math.round(width * 0.7)}px`; // scrolls on a phone before the text gets tiny
      }
      place.replaceWith(box);
    } catch {
      // Not a valid diagram, so its source stays.
    }
  }
}

/**
 * Draws the maths and diagrams of a rendered note in place. KaTeX and Mermaid are large, so
 * each one loads only when the note uses it. Whatever cannot be drawn keeps showing its source.
 */
export async function drawNote(note: ParentNode): Promise<void> {
  const maths = [...note.querySelectorAll(MATHS)];
  const diagrams = [...note.querySelectorAll(DIAGRAMS)];
  await Promise.allSettled([
    maths.length > 0 && drawMaths(maths),
    diagrams.length > 0 && drawDiagrams(diagrams),
  ]);
}
