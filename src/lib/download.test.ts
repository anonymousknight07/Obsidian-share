// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileName, noteAsPage, printNote } from './download';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('file names', () => {
  it('come from the note name, then its first heading', () => {
    expect(fileName({ name: 'Moving: day?', text: '' })).toBe('Moving day');
    expect(fileName({ name: '', text: 'x\n# Boxes\n' })).toBe('Boxes');
    expect(fileName({ name: '???', text: '' })).toBe('note');
  });
});

describe('the web page download', () => {
  it('puts the name on top, unless the note already starts with it', () => {
    expect(noteAsPage({ name: 'Plan', text: 'hi' })).toContain('<h1>Plan</h1>');
    expect(noteAsPage({ name: 'Plan', text: '# Plan\nhi' }).match(/<h1/g)).toHaveLength(1);
  });

  it('cannot be broken out of by the note name or text', () => {
    const page = noteAsPage({ name: '</title><script>alert(1)</script>', text: '<script>alert(2)</script>' });
    expect(new DOMParser().parseFromString(page, 'text/html').querySelector('script')).toBeNull();
  });
});

describe('printing', () => {
  it('prints the whole note with folded parts open, then tidies up', async () => {
    document.title = 'Obsidian Share';
    let printed = '';
    window.print = vi.fn(() => {
      const page = document.querySelector('.print-only')!;
      printed = `${document.title}|${page.querySelector('details')?.open}|${page.textContent}`;
    });
    await printNote({ name: 'Plan', text: '> [!tip]- More\n> Hidden words' });
    expect(printed).toMatch(/^Plan\|true\|Plan\s+More\s*Hidden words/);

    window.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.print-only')).toBeNull();
    expect(document.title).toBe('Obsidian Share');
  });
});
