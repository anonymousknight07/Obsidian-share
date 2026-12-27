// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { stripComments } from './comments';
import { renderNote, splitProperties } from './markdown';

const dom = (source: string) => {
  const el = document.createElement('div');
  el.innerHTML = renderNote(source).html;
  return el;
};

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
