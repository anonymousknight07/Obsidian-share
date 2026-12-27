import { Mark } from './Mark';

export function Broken({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex px-5 py-3 sm:px-8"><Mark /></header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="text-balance text-5xl font-bold leading-none tracking-tight">Part of this link is missing</h1>
        <p className="mt-5">The whole note is inside its link, so it only opens when the link is complete. Some apps cut long links short. Copy it again from the original message, or ask the sender for a short link or the file.</p>
        <button type="button" className="btn-plain mt-6 self-start" onClick={onRestart}>Share a note of your own</button>
      </main>
    </div>
  );
}
