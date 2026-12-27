import { useState } from 'react';
import { downloadMarkdown, downloadPage, printNote } from '../lib/download';
import type { Note } from '../lib/link';

interface Props {
  note: Note;
  /** Makes the version for files, which has room for larger images. */
  inFull?: () => Promise<Note>;
  className: string;
}

export function Downloads({ note, inFull = async () => note, className }: Props) {
  const [busy, setBusy] = useState(false);
  const save = async (as: (note: Note) => void | Promise<void>) => {
    setBusy(true);
    try {
      await as(await inFull());
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={className} disabled={busy} onClick={() => save(printNote)}>PDF</button>
        <button type="button" className={className} disabled={busy} onClick={() => save(downloadPage)}>Web page</button>
        <button type="button" className={className} disabled={busy} onClick={() => save(downloadMarkdown)}>Markdown</button>
      </div>
      <p className="mt-2">For a PDF, choose “Save as PDF” in the print window.</p>
    </>
  );
}
