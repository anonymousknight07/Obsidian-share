// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { stripComments } from './comments';
import { cleanDrawing, drawNote } from './drawings';
import { renderNote, splitProperties } from './markdown';

// Mermaid measures text on a canvas, which jsdom does not have. It then uses its own font tables.
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

const dom = (source: string) => {
  const el = document.createElement('div');
  el.innerHTML = renderNote(source).html;
  return el;
};

/** The note after its maths and diagrams are drawn. */
const drawn = async (source: string) => {
  const el = dom(source);
  await drawNote(el);
  return el;
};
const mermaid = (source: string) => `\`\`\`mermaid\n${source}\n\`\`\``;

/** Drawings may have styles and links, but nothing that runs, loads or covers the page. */
function expectInert(el: ParentNode) {
  expect(el.querySelector('script, iframe, img, image, foreignObject, style, form, input, animate, set, use')).toBeNull();
  for (const node of el.querySelectorAll('*')) {
    for (const { name, value } of node.attributes) {
      expect(name).not.toMatch(/^on|^src|^xlink/i);
      expect(value).not.toMatch(/javascript:|data:|url\((?!#)|fixed/i);
      if (name !== 'href' && name !== 'xmlns') expect(value).not.toContain('//');
    }
  }
}

describe('notes from strangers', () => {
  it.each([
    ['an image that runs code', '<img src=x onerror="alert(1)">'],
    ['a script', '<script>alert(1)</script>'],
    ['a javascript: link', '[x](javascript:alert(1))'],
    ['a script inside svg', '<svg><script>alert(1)</script></svg>'],
    ['an iframe', '<iframe src="https://example.com"></iframe>'],
    ['a fake login form', '<form action="https://example.com"><input type="password"><button>Go</button></form>'],
    ['a page-covering style', '<div style="position:fixed;inset:0">x</div><style>body{display:none}</style>'],
    ['code hidden in a callout title', '> [!note] <img src=x onerror=alert(1)>\n> hi'],
    ['code hidden in a wikilink', '[[a|<img src=x onerror=alert(1)>]]'],
    ['code hidden in a property', '---\ntitle: <img src=x onerror=alert(1)>\n---\nhi'],
    ['code hidden in an image name', '![<b onclick=alert(1)>](x"onerror="alert(1).png)'],
  ])('cannot use %s', (_, source) => {
    const el = dom(source);
    expect(el.querySelector('script, iframe, form, button, style, svg, input:not([type=checkbox])')).toBeNull();
    for (const node of el.querySelectorAll('*')) {
      for (const { name, value } of node.attributes) {
        expect(name).not.toMatch(/^on|^style$/);
        expect(value).not.toMatch(/^javascript:/i);
      }
    }
  });

  it.each([
    ['a javascript: link', '$\\href{javascript:alert(1)}{x}$'],
    ['a tracking image', '$$\\includegraphics{https://example.com/x.png}$$'],
    ['a page-covering style', '$\\htmlStyle{position:fixed;inset:0}{x}$'],
    ['an event handler', '$\\htmlData{x=1 onclick=alert(1)}{x}$'],
    ['a class or id of the page', '$\\htmlClass{no-print}{x} \\htmlId{root}{x}$'],
    ['HTML in text', '$\\text{<img src=x onerror=alert(1)>}$'],
    ['CSS in a colour', '$\\textcolor{red;background:url(https://example.com/x)}{x}$'],
    ['HTML around the source', '<code class="math">$x<img src=x onerror=alert(1)>$</code>'],
  ])('cannot use maths for %s', async (_, source) => {
    const el = await drawn(source);
    expectInert(el);
    expect(el.querySelector('a, .no-print, #root')).toBeNull();
    // It shows its source, or for HTML and colours, the maths without them.
    expect(el.textContent).toMatch(/^\$.*\$\s*$|x/);
  });

  it('cannot hang or flood the page with maths', async () => {
    expect((await drawn('$$\\def\\x{\\x\\x}\\x$$')).querySelector('.katex')).toBeNull();
    const rule = (await drawn('$\\rule{99999em}{99999em}$')).querySelector<HTMLElement>('.katex-rule')!;
    expect(parseFloat(rule.style.borderTopWidth)).toBeLessThanOrEqual(50);
  });

  it.each([
    ['a javascript: link', 'flowchart LR\n  A --> B\n  click A "javascript:alert(1)"'],
    ['a callback', 'flowchart LR\n  A --> B\n  click A call alert(1)'],
    ['HTML in a label', 'flowchart LR\n  A["<img src=x onerror=alert(1)><script>alert(1)</script>"] --> B'],
    ['a looser security level', '%%{init: {"securityLevel": "loose", "flowchart": {"htmlLabels": true}}}%%\nflowchart LR\n  A["<iframe src=x></iframe>"] --> B\n  click A call alert(1)'],
    ['styles of its own', '%%{init: {"themeCSS": "* { background: url(https://example.com/x) }"}}%%\nflowchart LR\n  A --> B'],
    ['a tracking address in a colour', 'flowchart LR\n  A --> B\n  style A fill:url(https://example.com/x)'],
    ['a tracking image', 'flowchart LR\n  A@{ img: "https://example.com/x.png", label: "x" } --> B'],
    ['a script in a sequence menu', 'sequenceDiagram\n  participant A\n  link A: x @ javascript:alert(1)\n  A->>A: <b onclick=alert(1)>hi</b>'],
  ])('cannot use a diagram for %s', async (_, source) => {
    expectInert(await drawn(mermaid(source)));
  });

  it('cannot get code through the drawing sanitizer, even if a library lets it out', () => {
    const el = document.createElement('div');
    el.append(cleanDrawing(`<svg viewBox="0 0 9 9" onload="alert(1)" style="background:url(//example.com/x)">
      <script>alert(1)</script><style>@import "//example.com/x"</style>
      <foreignObject><img src="x" onerror="alert(1)"><form><input></form></foreignObject>
      <image href="https://example.com/x.png"/><use href="https://example.com/x.svg#a"/>
      <a href="javascript:alert(1)"><animate attributeName="href" to="javascript:alert(1)"/><text>x</text></a>
      <a xlink:href="javascript:alert(1)"><text>y</text></a>
      <rect fill="url(https://example.com/x)" filter="u\\72l(//example.com/x)" onclick="alert(1)"/>
      <rect class="kept" fill="url(#fade)"/></svg>`));
    expectInert(el);
    expect(el.querySelectorAll('a[href]')).toHaveLength(0);
    expect(el.querySelector('.kept')?.getAttribute('fill')).toBe('url(#fade)');
  });

  it('get only safe links in diagrams, which open in a new tab', async () => {
    const el = await drawn(mermaid('flowchart LR\n  A --> B\n  click A "https://example.com"\n  click B "/app/"'));
    const links = [...el.querySelectorAll('.on-light a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://example.com', null]);
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('Obsidian syntax', () => {
  it('renders callouts, with their own title or a default one', () => {
    expect(dom('> [!tip] Lifts\n> Ask the **porter**.').querySelector('.callout.good')?.textContent).toMatch(/Lifts\s*Ask the porter\./);
    expect(dom('> [!warning]\n> Hot').querySelector('.callout.warn .callout-title')?.textContent).toBe('Warning');
    expect(dom('> [!note] Only a title').querySelector('.callout')?.textContent?.trim()).toBe('Only a title');
  });

  it('folds callouts marked with - and opens those marked with +', () => {
    expect(dom('> [!faq]- Why\n> Because').querySelector('details')?.open).toBe(false);
    expect(dom('> [!faq]+ Why\n> Because').querySelector('details')?.open).toBe(true);
  });

  it('leaves ordinary quotes alone', () => {
    expect(dom('> plain').querySelector('blockquote')?.textContent?.trim()).toBe('plain');
  });

  it('shows wikilinks as text and heading links as links', () => {
    expect(dom('[[Inventory]]').querySelector('.wikilink')?.textContent).toBe('Inventory');
    expect(dom('[[Inventory|the list]]').querySelector('.wikilink')?.textContent).toBe('the list');
    const el = dom('# My Plan!\n\n[[#My Plan!]]');
    expect(el.querySelector('a')?.getAttribute('href')).toBe(`#${el.querySelector('h1')?.id}`);
  });

  it('renders highlights and tags, but not lookalikes', () => {
    expect(dom('a ==b **c**== d').querySelector('mark')?.innerHTML).toBe('b <strong>c</strong>');
    expect(dom('a == b == c').querySelector('mark')).toBeNull();
    expect([...dom('#home and #to/do, not #123 or a#b').querySelectorAll('.tag')].map((t) => t.textContent)).toEqual(['#home', '#to/do']);
    expect(dom('`==x== #y [[z]]`').querySelector('mark, .tag, .wikilink')).toBeNull();
  });

  it('renders tasks and footnotes', () => {
    expect(dom('- [x] a\n- [ ] b').querySelectorAll('input[type=checkbox][disabled]')).toHaveLength(2);
    expect(dom('a[^1]\n\n[^1]: why').querySelector('.footnotes')?.textContent).toContain('why');
  });

  it('keeps single line breaks', () => {
    expect(dom('one\ntwo').querySelector('br')).not.toBeNull();
  });

  it('colours code', () => {
    expect(dom('```js\nconst a = 1\n```').querySelector('.hljs-keyword')?.textContent).toBe('const');
    expect(dom('```nope\n<b>\n```').querySelector('code')?.textContent).toBe('<b>');
  });

  it('lists embedded files the link cannot carry', () => {
    const { html, missing } = renderNote('![[plan.png]] ![a](img/my%20cat.jpg) ![b](https://example.com/c.png)');
    expect(missing).toEqual(['plan.png', 'my cat.jpg']);
    expect(html).toContain('src="https://example.com/c.png"');
  });

  it('reads image sizes', () => {
    const img = dom('![A cat|300](https://example.com/c.png)').querySelector('img');
    expect(img?.alt).toBe('A cat');
    expect(img?.getAttribute('width')).toBe('300');
  });
});

describe('maths', () => {
  const sources = (note: string) => [...dom(note).querySelectorAll('.math')].map((el) => el.textContent);

  it('is found inline and in blocks', () => {
    expect(sources('Where $x^2$ and $a$, $b$.')).toEqual(['$x^2$', '$a$', '$b$']);
    expect(sources('Then\n$$\na \\\\ b\n\nc\n$$\nand')).toEqual(['$$\na \\\\ b\n\nc\n$$']);
    expect(sources('$$x$$\n\nwords $$y$$ words')).toEqual(['$$x$$', '$$y$$']);
    expect(sources('> [!note] $t$\n> $$\n> x\n> $$\n\n- $$\n  y\n  $$\n\n| $c$ |\n| --- |\n| $d$ |')).toEqual(['$t$', '$$\nx\n$$', '$$\ny\n$$', '$c$', '$d$']);
  });

  it('keeps Markdown marks inside a formula, and works inside bold and italics', () => {
    expect(sources('$a_1 * b_2 * c$ and $[[x]] ==y==$')).toEqual(['$a_1 * b_2 * c$', '$[[x]] ==y==$']);
    const el = dom('_where $x_{1}$ is_ and **so $y**2$ too**');
    expect(el.querySelector('em')?.textContent).toBe('where $x_{1}$ is');
    expect(el.querySelector('strong')?.textContent).toBe('so $y**2$ too');
  });

  it.each([
    '$5 and $10',
    'between $5-$10, or $1,000 to $2,000',
    'US$5, then $ 6 $ more',
    'It costs $5.',
    'It costs \\$5 or 6\\$ each',
    'Open $$ and never closed',
  ])('is not seen in "%s"', (text) => {
    expect(sources(text)).toEqual([]);
    expect(dom(text).textContent?.trim()).toBe(text.replace(/\\/g, ''));
  });

  it('is not seen in code', () => {
    expect(sources('`$x$` and $5 for `code$`')).toEqual([]);
    expect(sources('```\n$x$\n$$\ny\n$$\n```\n\n    $z$')).toEqual([]);
    expect(sources('$$ open\n\n```\n$$\n```')).toEqual([]);
  });

  it('is drawn, inline or on its own line', async () => {
    const el = await drawn('Where $x^2$ is\n\n$$\n\\frac{1}{2}\n$$');
    expect(el.querySelectorAll('.katex')).toHaveLength(2);
    expect(el.querySelectorAll('.katex-display')).toHaveLength(1);
    expect(el.querySelector('p > .katex math msup')?.textContent).toBe('x2');
    expect(el.querySelector('.math')).toBeNull();
    expect(el.textContent).not.toContain('frac');
  });

  it('shares \\newcommand between formulas of one note, and not with the next note', async () => {
    expect((await drawn('$$\\newcommand{\\half}{\\frac{1}{2}}$$\n\n$\\half$')).querySelector('mfrac')).not.toBeNull();
    expect((await drawn('$\\half$')).querySelector('.math')?.textContent).toBe('$\\half$');
  });

  it('shows its source when it is invalid, without breaking the rest', async () => {
    const el = await drawn('$\\frac{1$ then $y$');
    expect(el.querySelector('.math')?.textContent).toBe('$\\frac{1$');
    expect(el.querySelectorAll('.katex')).toHaveLength(1);
  });
});

describe('diagrams', () => {
  it('are drawn once for light and once for dark, whatever theme the note asks for', async () => {
    const el = await drawn(mermaid('%%{init: {"theme": "dark"}}%%\nflowchart LR\n  A[Pack] --> B[Move]'));
    const [light, dark] = el.querySelectorAll<SVGElement>('.diagram > svg');
    expect([light.classList.contains('on-light'), dark.classList.contains('on-dark')]).toEqual([true, true]);
    expect(light.textContent).toBe('PackMove');
    expect(light.id).not.toBe(dark.id);
    expect(light.style.cssText).not.toBe(dark.style.cssText);
    const plain = await drawn(mermaid('flowchart LR\n  A[Pack] --> B[Move]'));
    expect(plain.querySelector<SVGElement>('.on-light')!.style.cssText).toBe(light.style.cssText);
  });

  it('show their source when they are invalid, without breaking the rest', async () => {
    const el = await drawn(`${mermaid('flowchart LR\n  A --')}\n\n${mermaid('not a <diagram>')}\n\n${mermaid('pie\n  "a": 1')}`);
    expect([...el.querySelectorAll('pre.mermaid')].map((pre) => pre.textContent)).toEqual(['flowchart LR\n  A --', 'not a <diagram>']);
    expect(el.querySelectorAll('.diagram')).toHaveLength(1);
  });

  it('leave other code blocks alone', async () => {
    expect((await drawn('```js\nflowchart\n```')).querySelector('pre code')?.textContent).toBe('flowchart');
  });
});

describe('properties', () => {
  it('are read from the top of the note, on Windows line endings too', () => {
    const el = dom('---\r\ntags:\r\n  - home\r\n  - move\r\ndate: 2026-03-14\r\ncssclasses: wide\r\n---\r\nHi');
    expect(el.querySelector('.properties')?.textContent).toBe('tags#home #movedate2026-03-14');
    expect(el.textContent).toContain('Hi');
  });

  it('do not swallow a note that opens with a rule', () => {
    const text = '---\nJust words\n---\nmore';
    expect(splitProperties(text).body).toBe(text);
  });
});

describe('hidden comments', () => {
  it('are taken out', () => {
    expect(stripComments('a %%one%% b\n%%\ntwo\n%%\nc')).toEqual({ text: 'a  b\n\nc', removed: 2 });
  });

  it('stay inside code, and an unclosed %% deletes nothing', () => {
    const code = '```matlab\n%% section %%\n```\n`%%x%%`';
    expect(stripComments(code)).toEqual({ text: code, removed: 0 });
    expect(stripComments('100%% sure').text).toBe('100%% sure');
  });
});
