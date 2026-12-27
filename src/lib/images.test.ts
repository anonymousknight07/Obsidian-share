// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findEmbeds, keyOf, matchFile } from './embeds';
import { embeddableName, inlineImages, packImages, unpackImages } from './images';
import { renderNote } from './markdown';

const PLAN = 'data:image/webp;base64,UklGRg==';
const CAT = 'data:image/jpeg;base64,/9j/4A+/';
const images = new Map([[keyOf('plan.png'), PLAN], [keyOf('img/my cat.jpg'), CAT]]);
const text = '# Trip\n\n![[Plan.png|300]]\n\n![A cat](img/my%20cat.jpg "Tom")';

describe('finding embedded files', () => {
  it('reads both ways of writing them, once each', () => {
    expect(findEmbeds(`${text} ![[plan.png]] ![[Other note#Part]]`)).toEqual(['Plan.png', 'img/my cat.jpg', 'Other note']);
  });

  it('copes with brackets, angle brackets and table cells', () => {
    expect(findEmbeds('![](a/shot%20(1).png) ![x](<b c.png>)\n\n| ![[d.png\\|40]] |')).toEqual(['a/shot (1).png', 'b c.png', 'd.png']);
  });

  it('skips web images, plain links and code', () => {
    expect(findEmbeds('![a](https://example.com/a.png) [[b.png]] [c](c.png) `![[d.png]]`\n```\n![[e.png]]\n```')).toEqual([]);
  });

  it('uses the folder only when two files share a name', () => {
    const files = ['vault/old/plan.png', 'vault/new/Plan.png', 'vault/cat.jpg'];
    expect(matchFile('new/plan.png', files, (f) => f)).toBe('vault/new/Plan.png');
    expect(matchFile('../new/plan.png', files, (f) => f)).toBe('vault/new/Plan.png');
    expect(matchFile('elsewhere/cat.jpg', files, (f) => f)).toBe('vault/cat.jpg');
    expect(matchFile('dog.jpg', files, (f) => f)).toBeUndefined();
  });
});

describe('images in a link', () => {
  it('come out as they went in, and leave the text alone', () => {
    expect(unpackImages(packImages(text, images))).toEqual({ text, images });
  });

  it('add nothing when the note does not show them', () => {
    expect(packImages('Just words', images)).toBe('Just words');
  });

  it('show where the note puts them, at the size it asks for', () => {
    const el = document.createElement('div');
    const { html, missing } = renderNote(packImages(`${text}\n\n![[gone.png]]`, images));
    el.innerHTML = html;
    const [plan, cat] = el.querySelectorAll('img');
    expect([plan.src, plan.alt, plan.getAttribute('width')]).toEqual([PLAN, 'Plan.png', '300']);
    expect([cat.src, cat.alt]).toEqual([CAT, 'A cat']);
    expect(missing).toEqual(['gone.png']);
    expect(el.textContent).not.toContain('base64');
  });

  it('do not stay behind for the next note', () => {
    renderNote(packImages(text, images));
    expect(renderNote('![[plan.png]]').missing).toEqual(['plan.png']);
  });

  it('survive a code block that is never closed', () => {
    const { html } = renderNote(packImages(`![[plan.png]]\n\n\`\`\`js\nconst a = 1`, images));
    expect(html).toContain(PLAN);
    expect(html).not.toContain('%%images');
  });

  it('are refused when they are not images', () => {
    const forged = '![[a.png]] ![[b.png]]\n\n%%images\ndata:text/html;base64,PHNjcmlwdD4= a.png\ndata:image/png;base64,AA" onerror="alert(1) b.png\n%%';
    const { html, missing } = renderNote(forged);
    expect(missing).toEqual(['a.png', 'b.png']);
    expect(html).not.toMatch(/<img|onerror/);
  });
});

describe('images in the Markdown download', () => {
  it('are written into the text', () => {
    expect(inlineImages(packImages(text, images))).toBe(`# Trip\n\n![Plan.png|300](${PLAN})\n\n![A cat](${CAT})`);
  });

  it('change nothing in a note without them', () => {
    expect(inlineImages('![[plan.png]]')).toBe('![[plan.png]]');
  });
});

it('makes names that are safe inside ![[ ]]', () => {
  const name = embeddableName('50% off [new] #1|a.png');
  expect(findEmbeds(`![[${name}]]`)).toEqual([name]);
});
