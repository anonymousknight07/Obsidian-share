// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { packImages, unpackImages } from './images';
import { BrokenLinkError, WrongPasswordError, encodeNote, makePassword, openLink, readLink } from './link';

const note = { name: 'Reading list', text: '# Été\n\n~~old~~ → 新しい 🎉\n' };
const open = (payload: string, password?: string) => openLink(readLink({ hash: `#${payload}`, search: '' }), password);
const oldLink = (text: string, password?: string) => ({
  hash: '',
  search: `?content=${btoa(encodeURIComponent(text))}${password ? `.${btoa(password)}` : ''}`,
});

describe('open links', () => {
  it('bring back the name and the text', async () => {
    expect(await open(await encodeNote(note))).toEqual(note);
  });

  it('bring back an empty note and one with no name', async () => {
    expect(await open(await encodeNote({ name: '', text: '' }))).toEqual({ name: '', text: '' });
  });

  it('are much shorter than links from the first version', async () => {
    const text = '- [ ] Read the meters, both of them, before the van arrives\n'.repeat(5) + note.text;
    expect((await encodeNote({ name: '', text })).length).toBeLessThan(oldLink(text).search.length / 2);
  });

  it('report a link that was cut short', async () => {
    const payload = await encodeNote({ name: 'a', text: 'Some words that are long enough to cut in half.' });
    await expect(open(payload.slice(0, -12))).rejects.toBeInstanceOf(BrokenLinkError);
  });

  it('refuse a small link that unpacks into a huge note', async () => {
    const payload = await encodeNote({ name: 'a', text: 'a'.repeat(11 * 1024 * 1024) });
    expect(payload.length).toBeLessThan(20_000);
    await expect(open(payload)).rejects.toBeInstanceOf(BrokenLinkError);
  });
});

describe.concurrent('locked links', () => {
  it('open with the right password, including one that is not plain ASCII', async () => {
    expect(await open(await encodeNote(note, 'pässwörd 🔑'), 'pässwörd 🔑')).toEqual(note);
  });

  it('stay shut without it', async () => {
    const payload = await encodeNote(note, 'right');
    await expect(open(payload, 'wrong')).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(open(payload)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('do not contain the password or the note', async () => {
    const payload = await encodeNote({ name: 'n', text: 'meet at the pier' }, 'hunter2hunter2');
    const raw = Buffer.from(payload.slice(3), 'base64url').toString('latin1');
    expect(raw).not.toContain('hunter2');
    expect(raw).not.toContain('pier');
    expect(payload).not.toContain(btoa('hunter2hunter2'));
  });

  it('differ every time, even for the same note and password', async () => {
    expect(await encodeNote(note, 'same')).not.toBe(await encodeNote(note, 'same'));
  });
});

describe('links from the first version', () => {
  it('still open', async () => {
    expect((await openLink(readLink(oldLink('# Hello')))).text).toBe('# Hello');
  });

  it('open when the note has ~~ in it, which the first version could not do', async () => {
    const link = oldLink('a ~~struck~~ b ~~x~~ cc ~~y~~ ');
    expect(link.search).toContain('+');
    expect((await openLink(readLink(link))).text).toBe('a ~~struck~~ b ~~x~~ cc ~~y~~ ');
  });

  it('still ask for their password', async () => {
    const link = readLink(oldLink('secret', 'pw'));
    await expect(openLink(link, 'no')).rejects.toBeInstanceOf(WrongPasswordError);
    expect((await openLink(link, 'pw')).text).toBe('secret');
  });
});

describe('readLink', () => {
  it('sees no note in an ordinary address', () => {
    expect(readLink({ hash: '', search: '' }).kind).toBe('none');
    expect(readLink({ hash: '#privacy', search: '?a=1' }).kind).toBe('none');
  });

  it('calls a mangled note link broken instead of ignoring it', () => {
    expect(readLink({ hash: '#1p.abc%20def', search: '' }).kind).toBe('broken');
  });
});

it('makes passwords that are easy to read out', () => {
  expect(makePassword()).toMatch(/^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$/);
});

it('carries images, with or without a password', async () => {
  const images = new Map([['plan.png', 'data:image/webp;base64,UklGRg==']]);
  const packed = { name: 'Plan', text: packImages('![[plan.png]]', images) };
  for (const password of [undefined, 'a long password']) {
    const { text } = await open(await encodeNote(packed, password), password);
    expect(unpackImages(text)).toEqual({ text: '![[plan.png]]', images });
  }
});
