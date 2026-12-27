import { needsTitle } from '../lib/download';
import type { Note } from '../lib/link';
import { Downloads } from './Downloads';
import { Mark } from './Mark';
import { NoteView } from './NoteView';

interface Props {
  note: Note;
  /** The note came from an old link, whose password was readable in the address. */
  weakLock: boolean;
  onEdit: () => void;
  onRestart: () => void;
}

export function Reader({ note, weakLock, onEdit, onRestart }: Props) {
  return (
    <div className="px-3 pb-10 sm:px-8">
      <header className="no-print mx-auto flex max-w-4xl flex-wrap items-center gap-x-5 gap-y-1 px-2 py-3 sm:px-0">
        <Mark />
        <button type="button" className="min-h-11 underline underline-offset-4" onClick={onRestart}>Share your own</button>
      </header>

      <main className="cut print-plain mx-auto max-w-4xl bg-sheet px-5 py-10 sm:px-16 sm:py-16">
        {weakLock && (
          <p className="no-print mb-8 rounded-md bg-marker p-4 text-plum">
            This link was made with an older version, and its password can be read from the link. If you made it, share the note again to get a properly locked link.
          </p>
        )}
        {needsTitle(note) && (
          <h1 className="mb-6 text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{note.name}</h1>
        )}
        {note.text.trim() ? <NoteView text={note.text} /> : <p className="text-soft">This note is empty.</p>}
      </main>

      <footer className="no-print mx-auto mt-6 flex max-w-4xl flex-wrap items-start gap-x-8 gap-y-5 px-2 sm:px-0">
        <section aria-labelledby="save">
          <h2 id="save" className="mb-2 font-semibold">Save this note as</h2>
          <Downloads note={note} className="btn-plain" />
        </section>
        <section aria-labelledby="edit">
          <h2 id="edit" className="mb-2 font-semibold">Change something</h2>
          <button type="button" className="btn-plain" onClick={onEdit}>Edit a copy</button>
        </section>
      </footer>
    </div>
  );
}
