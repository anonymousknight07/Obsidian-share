import { useState, type FormEvent } from 'react';
import { Mark } from './Mark';

export function Unlock({ onSubmit }: { onSubmit: (password: string) => Promise<string | null> }) {
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem((await onSubmit(password)) ?? '');
    setBusy(false);
  };

  return (
    <div className="on-violet flex min-h-screen flex-col bg-violet text-white">
      <header className="flex px-5 py-3 sm:px-8"><Mark onViolet /></header>
      <main className="flex flex-1 flex-col justify-center px-5 pb-24 sm:px-8">
        <form onSubmit={submit} className="mx-auto w-full max-w-lg">
          <h1 className="text-balance text-5xl font-bold leading-none tracking-tight">This note is locked</h1>
          <label htmlFor="password" className="mt-6 block">Enter the password from the person who sent it.</label>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              id="password"
              type="password"
              autoFocus
              autoComplete="off"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby="password-problem"
              className="field flex-1 basis-56"
            />
            <button type="submit" className="btn-main" disabled={busy || !password}>{busy ? 'Opening…' : 'Open the note'}</button>
          </div>
          <p id="password-problem" role="alert" className="mt-3 min-h-[3em] text-marker">{problem}</p>
        </form>
      </main>
    </div>
  );
}
