import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { Marked, Tokenizer, type TokenizerAndRendererExtension, type Tokens } from 'marked';
import markedFootnote from 'marked-footnote';
import { stripComments } from './comments';
import { cleanPath, isWebAddress, keyOf, nameOf } from './embeds';
import { unpackImages, type ImageData } from './images';

export interface RenderedNote {
  /** Sanitized, safe to put in the page. Maths and diagrams are still source: see drawNote(). */
  html: string;
  /** Embedded files and notes that a link cannot carry. */
  missing: string[];
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const slugify = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');

// Filled in while a note renders, and reset at the start of each render.
let missing = new Set<string>();
let usedSlugs = new Map<string, number>();
let images: ImageData = new Map();

/** `text` is already escaped. Obsidian writes image sizes as ![caption|300](address). */
function imageTag(src: string, text: string, title = ''): string {
  const [, alt = text, width] = /^(.*?)(?:\|(\d+)(?:x\d+)?)?$/.exec(text) ?? [];
  return `<img src="${escapeHtml(src)}" alt="${alt}"${title && ` title="${title}"`}${width ? ` width="${width}"` : ''} loading="lazy">`;
}

/** An image that came with the note, or a line saying that the file did not. */
function embeddedFile(path: string, text: string): string {
  const image = images.get(keyOf(path));
  if (image) return imageTag(image, text);
  const name = nameOf(cleanPath(path));
  missing.add(name);
  return `<span class="missing">${escapeHtml(name)} is not part of this link</span>`;
}

type LinkToken = Tokens.Generic & { embed: boolean; target: string; label?: string };

const wikilink: TokenizerAndRendererExtension = {
  name: 'wikilink',
  level: 'inline',
  start: (src) => src.search(/!?\[\[/),
  tokenizer(src) {
    const match = /^(!?)\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/.exec(src);
    if (!match) return undefined;
    return { type: 'wikilink', raw: match[0], embed: !!match[1], target: match[2].trim(), label: match[3]?.trim() };
  },
  renderer(token) {
    const { embed, target, label } = token as LinkToken;
    if (embed) {
      const name = nameOf(target);
      return embeddedFile(target, escapeHtml(/^\d+(x\d+)?$/.test(label ?? '') ? `${name}|${label}` : label ?? name));
    }
    if (target.startsWith('#')) {
      const heading = target.slice(1);
      return `<a href="#h-${slugify(heading)}">${escapeHtml(label ?? heading)}</a>`;
    }
    const text = escapeHtml(label ?? target.replace(/#/g, ' > '));
    return `<span class="wikilink" title="This note is not part of the link">${text}</span>`;
  },
};

const highlight: TokenizerAndRendererExtension = {
  name: 'highlight',
  level: 'inline',
  start: (src) => src.indexOf('=='),
  tokenizer(src) {
    const match = /^==(?=[^\s=])([^\n]*?[^\s=])==/.exec(src);
    if (!match) return undefined;
    return { type: 'highlight', raw: match[0], tokens: this.lexer.inlineTokens(match[1]) };
  },
  renderer(token) {
    return `<mark>${this.parser.parseInline(token.tokens ?? [])}</mark>`;
  },
};

const tag: TokenizerAndRendererExtension = {
  name: 'tag',
  level: 'inline',
  start(src) {
    const at = src.search(/\s#[\p{L}\p{N}_/-]/u);
    return at < 0 ? -1 : at + 1;
  },
  tokenizer(src) {
    const match = /^#(?=[\p{N}/-]*[\p{L}_])[\p{L}\p{N}_/-]+/u.exec(src);
    return match ? { type: 'tag', raw: match[0] } : undefined;
  },
  renderer: (token) => `<span class="tag">${escapeHtml(token.raw)}</span>`,
};

// Maths leaves here as its source. drawNote() in drawings.ts draws it where the note is shown.
// As in Obsidian, no space inside the dollars and no digit after them, so "$5 and $10" is
// money. A backtick ends the search, because code comes first.
const INLINE_MATHS = /\$\$(?:\\[^]|\$(?!\$)|[^\\$`])+\$\$|\$(?![\s$])(?:\\.|[^\\$\n`])*(?:\\.|[^\\$\s`])\$(?!\d)/g;
const OPENS_WITH_MATHS = new RegExp(`^(?:${INLINE_MATHS.source})`);

const inlineMaths: TokenizerAndRendererExtension = {
  name: 'inlineMaths',
  level: 'inline',
  start: (src) => src.indexOf('$'),
  tokenizer(src) {
    const match = OPENS_WITH_MATHS.exec(src);
    return match ? { type: 'inlineMaths', raw: match[0] } : undefined;
  },
  renderer: (token) => `<code class="math">${escapeHtml(token.raw)}</code>`,
};

const blockMaths: TokenizerAndRendererExtension = {
  name: 'blockMaths',
  level: 'block',
  start(src) {
    const at = src.search(/\n {0,3}\$\$/);
    return at < 0 ? -1 : at + 1;
  },
  tokenizer(src) {
    const match = /^ {0,3}(\$\$(?:\\[^]|\$(?!\$)|(?!```)[^\\$])+\$\$)[ \t]*(?:\n|$)/.exec(src);
    return match ? { type: 'blockMaths', raw: match[0], text: match[1] } : undefined;
  },
  renderer: (token) => `<pre class="math"><code>${escapeHtml(token.text)}</code></pre>\n`,
};

const CALLOUT_TONES: Record<string, string> = {
  abstract: 'info', summary: 'info', tldr: 'info', info: 'info', todo: 'info', note: 'info',
  tip: 'good', hint: 'good', important: 'good', success: 'good', check: 'good', done: 'good',
  question: 'warn', help: 'warn', faq: 'warn', warning: 'warn', caution: 'warn', attention: 'warn',
  failure: 'bad', fail: 'bad', missing: 'bad', danger: 'bad', error: 'bad', bug: 'bad',
  example: 'plain', quote: 'plain', cite: 'plain',
};

const marked = new Marked(
  {
    gfm: true,
    breaks: true, // Obsidian keeps single line breaks unless "Strict line breaks" is on.
    tokenizer: {
      emStrong(src, maskedSrc, prevChar) {
        // The _ in $x_{1}$ must not end _italics_ around it.
        const masked = maskedSrc.replace(INLINE_MATHS, (source) => 'a'.repeat(source.length));
        return Tokenizer.prototype.emStrong.call(this, src, masked, prevChar);
      },
    },
    renderer: {
      heading(text, level, raw) {
        const slug = slugify(raw);
        const seen = usedSlugs.get(slug) ?? 0;
        usedSlugs.set(slug, seen + 1);
        return `<h${level} id="h-${slug}${seen ? `-${seen}` : ''}">${text}</h${level}>\n`;
      },
      code(code, info) {
        const lang = info?.match(/^\S+/)?.[0] ?? '';
        if (lang === 'mermaid') return `<pre class="mermaid"><code>${escapeHtml(code)}</code></pre>\n`;
        const body = hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : escapeHtml(code);
        return `<pre><code>${body}</code></pre>\n`;
      },
      image(href, title, text) {
        return isWebAddress(href) ? imageTag(href, text, title ?? '') : embeddedFile(href, text);
      },
      blockquote(quote) {
        const match = /^\s*<p>\[!([\w-]+)\]([+-]?)[ \t]*(.*?)(?:<br>|(<\/p>))/.exec(quote);
        if (!match) return `<blockquote>\n${quote}</blockquote>\n`;
        const [head, type, fold, title, closed] = match;
        const rest = (closed ? '' : '<p>') + quote.slice(head.length).trim();
        const heading = title || escapeHtml(type[0].toUpperCase() + type.slice(1).replace(/-/g, ' '));
        const tone = CALLOUT_TONES[type.toLowerCase()] ?? 'info';
        const body = rest ? `<div class="callout-body">${rest}</div>` : '';
        return fold
          ? `<details class="callout ${tone}"${fold === '+' ? ' open' : ''}><summary>${heading}</summary>${body}</details>\n`
          : `<div class="callout ${tone}"><p class="callout-title">${heading}</p>${body}</div>\n`;
      },
    },
  },
  markedFootnote(),
  { extensions: [blockMaths, inlineMaths, wikilink, highlight, tag] },
);

/** Splits off the "Properties" block at the top of a note. Reads the simple YAML that Obsidian writes. */
export function splitProperties(text: string): { properties: [string, string[]][]; body: string } {
  const block = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (!block) return { properties: [], body: text };

  const clean = (value: string) => value.trim().replace(/^(["'])(.*)\1$/, '$2');
  const all: [string, string[]][] = [];
  for (const line of block[1].split('\n')) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    const pair = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(line);
    if (item && all.length) {
      all[all.length - 1][1].push(clean(item[1]));
    } else if (pair) {
      const value = pair[2]?.trim() ?? '';
      const list = /^\[(?!\[)(.*)\]$/.exec(value);
      all.push([pair[1].trim(), list ? list[1].split(',').map(clean) : [clean(value)]]);
    }
  }
  if (!all.length) return { properties: [], body: text };

  const settings = /^(cssclass(es)?|publish|permalink)$/i;
  const properties = all
    .map(([key, values]): [string, string[]] => [key, values.filter(Boolean)])
    .filter(([key, values]) => values.length && !settings.test(key));
  return { properties, body: text.slice(block[0].length) };
}

function renderProperties(properties: [string, string[]][]): string {
  if (!properties.length) return '';
  const rows = properties.map(([key, values]) => {
    const isTags = /^tags?$/i.test(key);
    const shown = values.map((value) => {
      const text = escapeHtml(value.replace(/^\[\[(?:[^\]|]*\|)?([^\]]*)\]\]$/, '$1'));
      return isTags ? `<span class="tag">#${text.replace(/^#/, '')}</span>` : text;
    });
    return `<div><dt>${escapeHtml(key)}</dt><dd>${shown.join(isTags ? ' ' : ', ')}</dd></div>`;
  });
  return `<dl class="properties">${rows.join('')}</dl>\n`;
}

// A link can come from anyone, so a note must never be able to run code, load styles
// or put up a fake form.
const purifier = DOMPurify(window);
purifier.addHook('afterSanitizeAttributes', (node) => {
  if (node.nodeName === 'INPUT') {
    if (node.getAttribute('type') === 'checkbox') node.setAttribute('disabled', '');
    else node.remove();
  }
  if (node.nodeName === 'A' && /^https?:/i.test(node.getAttribute('href') ?? '')) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

export function renderNote(source: string): RenderedNote {
  missing = new Set();
  usedSlugs = new Map();
  const carried = unpackImages(source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  images = carried.images;
  const { text } = stripComments(carried.text);
  const { properties, body } = splitProperties(text);
  const html = renderProperties(properties) + (marked.parse(body) as string);
  return {
    html: purifier.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'dialog', 'audio', 'video'],
      FORBID_ATTR: ['style'],
    }),
    missing: [...missing],
  };
}
