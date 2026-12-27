import { downloadMarkdown, downloadPage, printNote } from '../lib/download';
import type { Note } from '../lib/link';

export function Downloads({ note, className }: { note: Note; className: string }) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={className} onClick={() => printNote(note)}>PDF</button>
        <button type="button" className={className} onClick={() => downloadPage(note)}>Web page</button>
        <button type="button" className={className} onClick={() => downloadMarkdown(note)}>Markdown</button>
      </div>
      <p className="mt-2">For a PDF, choose “Save as PDF” in the print window.</p>
    </>
  );
}
