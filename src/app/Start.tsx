import { useEffect, useRef, useState } from 'react';
import type { Note } from '../lib/link';
import { Mark } from './Mark';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function Start({ onNote }: { onNote: (note: Note) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState('');

  const open = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      return setProblem(`${file.name} is not a note. Choose a .md, .markdown or .txt file.`);
    }
    if (file.size > MAX_FILE_BYTES) {
      return setProblem(`${file.name} is too large to fit in a link.`);
    }
    try {
      onNote({ name: file.name.replace(/\.[^.]+$/, ''), text: (await file.text()).replace(/\r\n?/g, '\n') });
    } catch {
      setProblem(`${file.name} could not be read.`);
    }
  };

  // Paste anywhere on this screen to start from the clipboard.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData('text/plain');
      if (text?.trim()) onNote({ name: '', text: text.replace(/\r\n?/g, '\n') });
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [onNote]);

  return (
    <div
      className="on-violet flex min-h-screen flex-col bg-violet text-white"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        open(event.dataTransfer.files[0]);
      }}
    >
      <header className="flex px-5 py-3 sm:px-8">
        <Mark onViolet />
      </header>
      <main className="flex flex-1 p-5 pt-1 sm:p-8 sm:pt-2">
        <div className={`cut flex flex-1 flex-col justify-end gap-8 p-6 sm:p-12 ${dragging ? 'bg-marker text-plum' : 'bg-violet-dark'}`}>
          <h1 className="max-w-[12ch] text-balance text-5xl font-bold leading-[0.95] tracking-tight sm:text-7xl">
            {dragging ? 'Let go to open it' : 'Drop a note here'}
          </h1>
          <div className={dragging ? 'invisible' : ''}>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn-main" onClick={() => picker.current?.click()}>Choose a file</button>
              <button type="button" className="btn-line" onClick={() => onNote({ name: '', text: '' })}>Write one</button>
            </div>
            <p className="mt-5 max-w-xl">You can also paste text. The note stays in this browser until you send someone its link.</p>
            <p role="alert" className="mt-3 min-h-[1.5em] font-semibold text-marker">{problem}</p>
          </div>
          <input
            ref={picker}
            type="file"
            accept=".md,.markdown,.txt"
            className="hidden"
            aria-label="Note file"
            onChange={(event) => {
              open(event.target.files?.[0]);
              event.target.value = ''; // lets the same file be chosen again
            }}
          />
        </div>
      </main>
    </div>
  );
}
