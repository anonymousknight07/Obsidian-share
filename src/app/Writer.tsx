import { useEffect, useMemo, useState } from 'react';
import { stripComments } from '../lib/comments';
import { encodeNote, type Note } from '../lib/link';
import { renderNote } from '../lib/markdown';
import { Mark } from './Mark';
import { NoteView } from './NoteView';
import { SharePanel } from './SharePanel';

/** Builds the link for a note, or returns '' while it is out of date or cannot be made yet. */
function useLink(note: Note, password: string | null): string {
  const [made, setMade] = useState({ from: '', link: '' });
  const key = JSON.stringify([note.name, note.text, password]);

  useEffect(() => {
    if (!note.text.trim() || password === '') return;
    let stale = false;
    const timer = setTimeout(async () => {
      const payload = await encodeNote(note, password ?? undefined);
      if (!stale) setMade({ from: key, link: `${location.origin}${location.pathname}#${payload}` });
    }, password === null ? 50 : 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // `key` stands for the note and the password.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return made.from === key ? made.link : '';
}

const list = (names: string[]) => (names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names).join(', ');

export function Writer({ initial, onRestart }: { initial: Note; onRestart: () => void }) {
  const [note, setNote] = useState(initial);
  const [editing, setEditing] = useState(!initial.text);
  /** null: open link. '': locked, but no password typed yet. */
  const [password, setPassword] = useState<string | null>(null);

  const { shared, removed } = useMemo(() => {
    const { text, removed } = stripComments(note.text);
    return { shared: { name: note.name, text }, removed };
  }, [note]);
  const missing = useMemo(() => renderNote(shared.text).missing, [shared]);
  const link = useLink(shared, password);

  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[minmax(0,1fr)_26rem]">
      <aside className="on-violet no-print bg-violet text-white lg:order-2">
        <SharePanel note={shared} link={link} password={password} onPassword={setPassword} />
      </aside>

      <div className="flex flex-col px-3 pb-8 sm:px-8">
        <header className="no-print flex flex-wrap items-center gap-x-5 px-2 py-3 sm:px-0">
          <Mark />
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={onRestart}>Start over</button>
        </header>
        <main className="cut flex flex-1 flex-col bg-sheet px-5 py-6 sm:px-10">
          <div className="mb-6 flex flex-wrap items-center gap-3 pr-10">
            <input
              aria-label="Note name"
              placeholder="Name this note"
              value={note.name}
              onChange={(event) => setNote({ ...note, name: event.target.value })}
              className="min-h-11 flex-1 basis-56 bg-transparent text-2xl font-bold tracking-tight placeholder:text-soft"
            />
            <button type="button" className="btn-plain" onClick={() => setEditing(!editing)} disabled={editing && !note.text.trim()}>
              {editing ? 'See how it looks' : 'Edit'}
            </button>
          </div>

          {(missing.length > 0 || removed > 0) && (
            <div className="mb-6 rounded-md bg-marker px-4 py-3 text-plum">
              {missing.length > 0 && <p>Not in the link: {list(missing)}. Files from your vault stay on your computer.</p>}
              {removed > 0 && <p>{removed === 1 ? 'One hidden comment was' : `${removed} hidden comments were`} left out of the link.</p>}
            </div>
          )}

          {editing ? (
            <textarea
              aria-label="Note text"
              autoFocus
              spellCheck
              placeholder="Write or paste Markdown"
              value={note.text}
              onChange={(event) => setNote({ ...note, text: event.target.value })}
              className="min-h-[60vh] w-full flex-1 resize-none bg-transparent font-mono text-[0.9375rem] leading-7 placeholder:text-soft [font-stretch:75%]"
            />
          ) : (
            <NoteView text={shared.text} />
          )}
        </main>
      </div>
    </div>
  );
}
