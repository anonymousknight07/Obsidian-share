import { useState } from 'react';
import { downloadPage } from '../lib/download';
import { lengthAdvice, LONG_LINK, makePassword, type Note } from '../lib/link';
import { SHORTEN_LIMIT, shortenLink } from '../lib/shorten';
import { Downloads } from './Downloads';

function CopyButton({ text, label, className }: { text: string; label: string; className: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  return (
    <button type="button" className={className} onClick={copy} disabled={!text}>
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Could not copy' : label}
    </button>
  );
}

function shareAddress(place: string, url: string): string {
  const link = encodeURIComponent(url);
  switch (place) {
    case 'WhatsApp': return `https://wa.me/?text=${link}`;
    case 'X': return `https://twitter.com/intent/tweet?url=${link}`;
    case 'LinkedIn': return `https://www.linkedin.com/sharing/share-offsite/?url=${link}`;
    default: return `https://www.facebook.com/sharer/sharer.php?u=${link}`;
  }
}

interface Props {
  note: Note;
  /** The note with larger images, for files. */
  inFull: () => Promise<Note>;
  link: string;
  password: string | null;
  onPassword: (password: string | null) => void;
}

export function SharePanel({ note, inFull, link, password, onPassword }: Props) {
  const [short, setShort] = useState({ from: '', link: '' });
  const [shortening, setShortening] = useState<'idle' | 'working' | 'failed'>('idle');
  const canLock = typeof crypto.subtle !== 'undefined';
  const empty = !note.text.trim();
  // A short link belongs to one exact link, so any edit retires it.
  const shortLink = link && short.from === link ? short.link : '';

  const shorten = async () => {
    setShortening('working');
    try {
      setShort({ from: link, link: await shortenLink(link) });
      setShortening('idle');
    } catch {
      setShortening('failed');
    }
  };

  return (
    <div className="flex flex-col gap-7 p-5 sm:p-8 lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto">
      <section aria-labelledby="link">
        <h2 id="link" className="text-3xl font-bold tracking-tight">
          {empty ? 'Your link will show here' : password === '' ? 'Type a password first' : 'Your link'}
        </h2>
        {!empty && password !== '' && (
          <>
            <p className={`chars mt-3 h-[8.1rem] overflow-hidden text-lg leading-[1.2] ${password ? '!text-marker' : ''}`} aria-hidden="true">
              {link.slice(0, 400)}
            </p>
            <p className="mb-3 mt-2 min-h-[1.5em]" aria-live="polite">
              {link ? `${link.length.toLocaleString('en')} characters. ${lengthAdvice(link.length)}` : 'Making the link…'}
            </p>
            <CopyButton text={link} label="Copy link" className="btn-main w-full" />
            {link.length > LONG_LINK && (
              <button type="button" className="btn-line mt-2 w-full" onClick={async () => downloadPage(await inFull())}>Save as one file instead</button>
            )}
          </>
        )}
      </section>

      <section>
        <label className={`flex min-h-11 items-center gap-3 font-semibold ${canLock ? 'cursor-pointer' : 'opacity-60'}`}>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--marker)]"
            disabled={!canLock}
            checked={password !== null}
            onChange={(event) => onPassword(event.target.checked ? '' : null)}
          />
          Lock with a password
        </label>
        {!canLock && <p>Locking needs a secure (https) address.</p>}
        {password !== null && (
          <>
            <div className="mt-2 flex gap-2">
              <input
                aria-label="Password"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                value={password}
                onChange={(event) => onPassword(event.target.value)}
                className="field"
              />
              <button type="button" className="btn-line shrink-0" onClick={() => onPassword(makePassword())}>Make one</button>
            </div>
            <p className="mt-2">
              {password && password.length < 10 ? 'Short passwords can be guessed. Use ten characters or more. ' : ''}
              Send it separately from the link. Nobody can recover it if it is lost.
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="send">
        <h2 id="send" className="mb-2 font-semibold">Send it</h2>
        {shortLink ? (
          <div className="mb-3 flex items-center gap-2">
            <input aria-label="Short link" readOnly value={shortLink} className="field" onFocus={(event) => event.target.select()} />
            <CopyButton text={shortLink} label="Copy" className="btn-light shrink-0" />
          </div>
        ) : (
          <>
            <button type="button" className="btn-line w-full" onClick={shorten} disabled={!link || shortening === 'working' || link.length > SHORTEN_LIMIT}>
              {shortening === 'working' ? 'Shortening…' : 'Make a short link'}
            </button>
            <p className="mb-3 mt-2">
              {link.length > SHORTEN_LIMIT ? 'This link is too long for TinyURL.' : password ? 'TinyURL will keep a copy of the locked note, which it cannot read.' : 'TinyURL will keep a copy of the whole link, so it could read this note.'}
            </p>
            {shortening === 'failed' && <p role="alert" className="mb-3 font-semibold text-marker">TinyURL did not make a link. The note may be too long for it, or it may be down.</p>}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {['WhatsApp', 'X', 'LinkedIn', 'Facebook'].map((place) => {
            // The other sites rewrite links and may drop what follows the "#", which is the note.
            const url = shortLink || (place === 'WhatsApp' ? link : '');
            return (
              <button key={place} type="button" className="btn-line" disabled={!url} onClick={() => window.open(shareAddress(place, url), '_blank', 'noopener,width=600,height=500')}>
                {place}
              </button>
            );
          })}
        </div>
        {!shortLink && <p className="mt-2">X, LinkedIn and Facebook need a short link.</p>}
      </section>

      <section aria-labelledby="save">
        <h2 id="save" className="mb-2 font-semibold">Or save it as</h2>
        {empty ? <p>Add some text first.</p> : <Downloads note={note} inFull={inFull} className="btn-line" />}
      </section>
    </div>
  );
}
