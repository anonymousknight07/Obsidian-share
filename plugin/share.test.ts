// @vitest-environment node
import { describe as group, expect, it } from 'vitest';
import { unpackImages } from '../src/lib/images';
import { openLink, readLink, WrongPasswordError } from '../src/lib/link';
import manifest from './manifest.json';
import { DEFAULT_SITE, describe, IMAGE_ROOM, isPassword, makeShareLink, passwordAdvice, readSite } from './share';

const read = (link: string, password?: string) => openLink(readLink(new URL(link)), password);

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

  const image = (length: number) => `data:image/webp;base64,${'A'.repeat(length)}`;
  const sizes = (small: number, medium: number) => ({ small: image(small), medium: image(medium), large: image(medium * 2) });

  it('carries the images it can find, and names the rest', async () => {
    const text = '![[plan.png]] ![](img/my%20cat.jpg) ![[Other note]] ![[gone.png]]';
    const asked: string[] = [];
    const made = await makeShareLink({ name: 'n', text }, DEFAULT_SITE, async (path) => {
      asked.push(path);
      return path === 'gone.png' ? null : sizes(100, 200);
    });
    expect(asked).toEqual(['plan.png', 'img/my cat.jpg', 'gone.png']);
    expect(made).toMatchObject({ images: 2, tooBig: [], missing: ['Other note', 'gone.png'] });
    const opened = unpackImages((await read(made.link)).text);
    expect(opened.text).toBe(text);
    expect([...opened.images]).toEqual([['plan.png', image(200)], ['img/my cat.jpg', image(200)]]);
  });

  it('uses small copies once the link gets long, and stops when there is no more room', async () => {
    const found: Record<string, ReturnType<typeof sizes>> = {
      'a.png': sizes(2000, 6000), 'b.png': sizes(2000, 6000), 'c.png': sizes(IMAGE_ROOM, IMAGE_ROOM), 'd.png': sizes(2000, 6000),
    };
    const made = await makeShareLink({ name: 'n', text: '![[a.png]] ![[b.png]] ![[c.png]] ![[d.png]]' }, DEFAULT_SITE, async (path) => found[path]);
    expect(made).toMatchObject({ images: 3, tooBig: ['c.png'], missing: [] });
    const { images } = unpackImages((await read(made.link)).text);
    expect([...images.values()]).toEqual([image(6000), image(2000), image(2000)]);
  });

  it('is the same for Windows line endings', async () => {
    const windows = await makeShareLink({ name: 'n', text: '\uFEFFa\r\nb' }, DEFAULT_SITE);
    expect((await read(windows.link)).text).toBe('a\nb');
  });
});

group('the locked link', () => {
  const picture = 'data:image/webp;base64,UklGRg==';
  const note = { name: 'Plan', text: 'Meet at the pier %%or not%%\n![[plan.png]]' };
  const lock = (password: string) =>
    makeShareLink(note, DEFAULT_SITE, async () => ({ small: picture, medium: picture, large: picture }), password);

  it('opens with the password, images included', async () => {
    const made = await lock('correct horse');
    expect(made).toMatchObject({ locked: true, images: 1, comments: 1, missing: [] });
    expect(made.link.startsWith('https://obishare.vercel.app/app/#1e.')).toBe(true);
    const { name, text } = await read(made.link, 'correct horse');
    expect(name).toBe('Plan');
    expect(unpackImages(text)).toEqual({ text: 'Meet at the pier \n![[plan.png]]', images: new Map([['plan.png', picture]]) });
  });

  it('stays shut with a wrong password, or none', async () => {
    const { link } = await lock('correct horse');
    await expect(read(link, 'wrong horse')).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(read(link)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it.each(['', '   '])('is never made open when the password is "%s"', async (password) => {
    expect(isPassword(password)).toBe(false);
    await expect(lock(password)).rejects.toThrow('needs a password');
  });

  it('does not hand the password back with the link', async () => {
    const made = await lock('correct-horse');
    expect(JSON.stringify(made) + describe(made)).not.toContain('correct-horse');
  });
});

group('the advice under the password', () => {
  const warning = 'Short passwords can be guessed.';

  it('warns about fewer than ten characters', () => {
    expect(passwordAdvice('123456789')).toContain(warning);
    expect(passwordAdvice('1234567890')).not.toContain(warning);
    expect(passwordAdvice('')).not.toContain(warning);
  });

  it('always says how to send it', () => {
    for (const typed of ['', 'short', 'long enough now']) {
      expect(passwordAdvice(typed)).toContain('Send it separately from the link. Nobody can recover it if it is lost.');
    }
  });
});

group('the message', () => {
  const share = { link: 'x'.repeat(100), locked: false, comments: 0, images: 0, tooBig: [], missing: [] };

  it('always says who can read the note', () => {
    expect(describe(share)).toBe('Share link copied. Anyone who has it can read this note.');
  });

  it('says something else for a locked link', () => {
    const text = describe({ ...share, locked: true });
    expect(text).toBe('Locked share link copied. Send the password separately. Nobody can recover it if it is lost.');
    expect(text).not.toBe(describe(share));
  });

  it('does not suggest an unlocked file for a locked note', () => {
    const big = { ...share, tooBig: ['big.png'] };
    expect(describe(big)).toContain('as one file');
    expect(describe({ ...big, locked: true })).toMatch(/No room in the link for big\.png\.$/);
  });

  it('names files that stay behind, and shortens a long list', () => {
    expect(describe({ ...share, missing: ['a.png'] })).toContain('Not in the link: a.png.');
    expect(describe({ ...share, missing: ['1', '2', '3', '4', '5'] })).toContain('Not in the link: 1, 2, 3, 2 more.');
  });

  it('says how many images went along, and which had no room', () => {
    expect(describe({ ...share, images: 1 })).toContain('a smaller copy of 1 image.');
    expect(describe({ ...share, images: 3, tooBig: ['big.png'] })).toMatch(/copies of 3 images\.\nNo room in the link for big\.png\./);
  });

  it('mentions comments and long links', () => {
    const text = describe({ ...share, link: 'x'.repeat(9000), comments: 2 });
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
