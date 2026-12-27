import { encodeNote } from '../lib/link';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const source = get<HTMLTextAreaElement>('demo-note');
const lock = get<HTMLInputElement>('demo-lock');
const chars = get('demo-link');
const count = get('demo-count');
const openDemo = get<HTMLAnchorElement>('demo-open');
const copy = get<HTMLButtonElement>('demo-copy');

const appAddress = new URL('./app/', location.href.replace(/[?#].*$/, '')).href;
let link = '';
let latest = 0;
let timer = 0;

/** Sets the link as large as it can be while still filling the space without a scrollbar. */
function fit() {
  const { clientWidth: width, clientHeight: height } = chars;
  if (!link || !width) return;
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:100px';
  probe.textContent = '0'.repeat(20);
  chars.append(probe);
  const advance = probe.getBoundingClientRect().width / 2000;
  probe.remove();
  let size = 96;
  while (size > 9 && Math.ceil(link.length / Math.floor(width / (size * advance))) * size * 1.16 > height) size -= 0.5;
  chars.style.fontSize = `${size}px`;
}

async function update() {
  const run = ++latest;
  const payload = await encodeNote({ name: 'Moving day', text: source.value }, lock.checked ? 'moving-day' : undefined);
  if (run !== latest) return; // a newer edit is already on its way

  link = `${appAddress}#${payload}`;
  const site = document.createElement('b');
  site.textContent = appAddress;
  const sign = document.createElement('mark');
  sign.textContent = '#';
  chars.replaceChildren(site, sign, payload);
  chars.parentElement!.classList.toggle('locked', lock.checked);
  count.textContent = `${link.length.toLocaleString('en')} characters`;
  openDemo.href = link;
  get('anatomy-note').textContent = payload;
  fit();
}

source.addEventListener('input', () => {
  clearTimeout(timer);
  timer = window.setTimeout(update, lock.checked ? 300 : 0); // locking is slow on purpose
});
lock.addEventListener('change', update);
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link);
    copy.textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren(chars);
    copy.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => (copy.textContent = 'Copy link'), 2000);
});

get('anatomy-site').textContent = appAddress.replace(/^https?:\/\//, '');
new ResizeObserver(fit).observe(chars);
document.fonts.ready.then(fit);
update();

const samples: string[] = [
  '> [!warning] Before you leave\n> Turn the water off at the ==stopcock under the sink==.',
  'Ask [[Priya Nair|Priya]] about the lease. #home/move',
  '---\nstatus: booked\ntags: [move, van]\n---',
  '- [x] Redirect the post\n- [ ] Read both meters[^1]\n\n[^1]: Take a photo of each.',
  '```python\nboxes = [b for b in rooms if b.fragile]\n```',
  '%%Do not mention the deposit yet.%%',
];

// The renderer is the heaviest part of the page, so it loads after the first screen.
import('../lib/markdown').then(({ renderNote }) => {
  get('samples').replaceChildren(
    ...samples.map((text) => {
      const row = document.createElement('div');
      row.className = 'sample';
      const code = document.createElement('pre');
      code.textContent = text;
      const note = document.createElement('div');
      note.className = 'note paper';
      note.innerHTML = renderNote(text).html.trim() || '<p class="none">Nothing. Comments never reach the reader.</p>';
      row.append(code, note);
      return row;
    }),
  );
});
