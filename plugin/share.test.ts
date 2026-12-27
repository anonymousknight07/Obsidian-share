// @vitest-environment node
import { describe as group, expect, it } from 'vitest';
import { openLink, readLink } from '../src/lib/link';
import manifest from './manifest.json';
import { DEFAULT_SITE, describe, makeShareLink, readSite } from './share';

const read = (link: string) => openLink(readLink(new URL(link)));

group('the copied link', () => {
  it('opens in the app as the same note', async () => {
    const note = { name: 'Été – plan', text: '---\ntags: [a]\n---\n# Hi 🎉\n\n[[Other|x]] ==y==\n' };
    const { link } = await makeShareLink(note, DEFAULT_SITE);
    expect(link.startsWith('https://obishare.vercel.app/app/#1p.')).toBe(true);
    expect(await read(link)).toEqual(note);
  });

  it('leaves out hidden comments, but not the same marks inside code', async () => {
    const { link, comments } = await makeShareLink({ name: 'n', text: 'a %%secret%% b `%%kept%%`' }, DEFAULT_SITE);
    expect(comments).toBe(1);
    expect((await read(link)).text).toBe('a  b `%%kept%%`');
  });

  it('finds files that stay in the vault, but not web images, code or comments', async () => {
    const text = '![[plan.png|300]] ![[plan.png]] ![a](img/my%20cat.jpg "Cat") ![b](https://example.com/c.png)\n`![[no.png]]` %%![[gone.png]]%% [[Other]]';
    expect((await makeShareLink({ name: 'n', text }, DEFAULT_SITE)).missing).toEqual(['plan.png', 'my cat.jpg']);
  });

  it('is the same for Windows line endings', async () => {
    const windows = await makeShareLink({ name: 'n', text: '\uFEFFa\r\nb' }, DEFAULT_SITE);
    expect((await read(windows.link)).text).toBe('a\nb');
  });
});

group('the message', () => {
  const share = { link: 'x'.repeat(100), comments: 0, missing: [] };

  it('always says who can read the note', () => {
    expect(describe(share)).toBe('Share link copied. Anyone who has it can read this note.');
  });

  it('names files that stay behind, and shortens a long list', () => {
    expect(describe({ ...share, missing: ['a.png'] })).toContain('Not in the link: a.png.');
    expect(describe({ ...share, missing: ['1', '2', '3', '4', '5'] })).toContain('Not in the link: 1, 2, 3, 2 more.');
  });

  it('mentions comments and long links', () => {
    const text = describe({ link: 'x'.repeat(9000), comments: 2, missing: [] });
    expect(text).toContain('2 hidden comments were left out.');
    expect(text).toContain('Some apps cut links this long.');
  });
});

group('the website address', () => {
  it.each([
    ['https://notes.example.com', 'https://notes.example.com/'],
    [' https://example.com/app ', 'https://example.com/app/'],
    ['https://example.com/app/?a=1#b', 'https://example.com/app/'],
    ['http://localhost:4173/app/', 'http://localhost:4173/app/'],
  ])('accepts %s', (typed, site) => expect(readSite(typed)).toBe(site));

  it.each(['', 'example.com', 'http://example.com', 'javascript:alert(1)', 'file:///c:/x', null, 5])('refuses %s', (typed) =>
    expect(readSite(typed)).toBeNull(),
  );
});

it('follows the plugin directory’s naming rules', () => {
  expect(manifest.id).toMatch(/^[a-z-]+$/);
  expect(manifest.id).not.toMatch(/obsidian|plugin$/);
  expect(manifest.name).not.toMatch(/obsi|sidian|plugin/i);
});
