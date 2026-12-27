// A shared link carries the whole note after the "#". Browsers never send that
// part to the website, so the host cannot see the note.
//
//   #1p.<data>   open:    deflate(name \n text)
//   #1e.<data>   locked:  salt (16) | iv (12) | AES-256-GCM(deflate(name \n text))
//
// The first version of the app put notes in "?content=". Those links still open.

export interface Note {
  name: string;
  text: string;
}

export type SharedLink =
  | { kind: 'none' }
  | { kind: 'broken' }
  | { kind: 'open'; data: string }
  | { kind: 'locked'; data: string }
  | { kind: 'old'; data: string; password?: string };

export class BrokenLinkError extends Error {}
export class WrongPasswordError extends Error {}

const SALT_BYTES = 16;
const IV_BYTES = 12;
const KEY_ROUNDS = 600_000;
/** Stops a tiny hostile link from unpacking into gigabytes and freezing the tab. */
const MAX_NOTE_BYTES = 10 * 1024 * 1024;

type Bytes = Uint8Array;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function pipe(bytes: Bytes, through: CompressionStream | DecompressionStream): Promise<Bytes> {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_NOTE_BYTES) {
      await reader.cancel();
      throw new BrokenLinkError('This note is too large to open.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

function pack({ name, text }: Note): Promise<Bytes> {
  const plain = new TextEncoder().encode(`${name.replace(/\s+/g, ' ').trim()}\n${text}`);
  return pipe(plain, new CompressionStream('deflate-raw'));
}

async function unpack(bytes: Bytes): Promise<Note> {
  try {
    const plain = await pipe(bytes, new DecompressionStream('deflate-raw'));
    const joined = new TextDecoder('utf-8', { fatal: true }).decode(plain);
    const split = joined.indexOf('\n');
    if (split < 0) throw new BrokenLinkError();
    return { name: joined.slice(0, split), text: joined.slice(split + 1) };
  } catch (error) {
    throw error instanceof BrokenLinkError ? error : new BrokenLinkError();
  }
}

async function deriveKey(password: string, salt: Bytes): Promise<CryptoKey> {
  const secret = new TextEncoder().encode(password.normalize('NFC'));
  const material = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KEY_ROUNDS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Returns the part of the link that follows the "#". */
export async function encodeNote(note: Note, password?: string): Promise<string> {
  const packed = await pack(note);
  if (!password) return `1p.${toBase64Url(packed)}`;

  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed));

  const out = new Uint8Array(SALT_BYTES + IV_BYTES + sealed.length);
  out.set(salt);
  out.set(iv, SALT_BYTES);
  out.set(sealed, SALT_BYTES + IV_BYTES);
  return `1e.${toBase64Url(out)}`;
}

/** Works out what kind of link an address holds, without opening it. */
export function readLink({ hash, search }: { hash: string; search: string }): SharedLink {
  const current = hash.match(/^#1([pe])\.([\w-]*)$/);
  if (current) return { kind: current[1] === 'p' ? 'open' : 'locked', data: current[2] };
  if (/^#1[pe]/.test(hash)) return { kind: 'broken' };

  const content = new URLSearchParams(search).get('content');
  if (!content) return { kind: 'none' };
  // The old app did not escape "+", so it arrives here as a space.
  const [data, password] = content.replace(/ /g, '+').split('.');
  try {
    return { kind: 'old', data, password: password ? atob(password) : undefined };
  } catch {
    return { kind: 'broken' };
  }
}

export async function openLink(link: SharedLink, password = ''): Promise<Note> {
  switch (link.kind) {
    case 'open':
      try {
        return await unpack(fromBase64Url(link.data));
      } catch {
        throw new BrokenLinkError();
      }

    case 'locked': {
      let bytes: Bytes;
      try {
        bytes = fromBase64Url(link.data);
      } catch {
        throw new BrokenLinkError();
      }
      if (bytes.length <= SALT_BYTES + IV_BYTES) throw new BrokenLinkError();
      const key = await deriveKey(password, bytes.slice(0, SALT_BYTES));
      let packed: ArrayBuffer;
      try {
        packed = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: bytes.slice(SALT_BYTES, SALT_BYTES + IV_BYTES) },
          key,
          bytes.slice(SALT_BYTES + IV_BYTES),
        );
      } catch {
        throw new WrongPasswordError();
      }
      return unpack(new Uint8Array(packed));
    }

    case 'old':
      if (link.password !== undefined && link.password !== password) throw new WrongPasswordError();
      try {
        return { name: '', text: decodeURIComponent(atob(link.data)) };
      } catch {
        throw new BrokenLinkError();
      }

    default:
      throw new BrokenLinkError();
  }
}

/** Twelve random characters in groups of four, without look-alikes such as 0/o and 1/l. */
export function makePassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  while (out.length < 12) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < 248) out += letters[n % 31]; // 248 = 8 * 31, which keeps every letter equally likely
  }
  return out.replace(/(.{4})(?=.)/g, '$1-');
}

const DISCORD_LIMIT = 2_000;
/** Past this, some apps cut a link short. */
export const LONG_LINK = 8_000;

/** What to tell someone about a link's length, or '' when any app will take it. */
export function lengthAdvice(length: number): string {
  if (length > LONG_LINK) return 'Some apps cut links this long. Send yourself a test, or send the file instead.';
  if (length > DISCORD_LIMIT) return 'Too long for one Discord message. Most chat and email apps take it.';
  return '';
}
