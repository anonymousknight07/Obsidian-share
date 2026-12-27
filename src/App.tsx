import { useEffect, useState } from 'react';
import { titleOf } from './lib/download';
import { BrokenLinkError, openLink, readLink, WrongPasswordError, type Note, type SharedLink } from './lib/link';
import { Broken } from './app/Broken';
import { Reader } from './app/Reader';
import { Start } from './app/Start';
import { Unlock } from './app/Unlock';
import { Writer } from './app/Writer';

type Screen =
  | { at: 'opening' }
  | { at: 'start' }
  | { at: 'write'; note: Note; images?: File[] }
  | { at: 'locked'; link: SharedLink }
  | { at: 'read'; note: Note; weakLock: boolean }
  | { at: 'broken' };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ at: 'opening' });

  useEffect(() => {
    let current = 0;
    const openAddress = async () => {
      const run = ++current;
      const link = readLink(location);
      if (link.kind === 'none') return setScreen({ at: 'start' });
      if (link.kind === 'locked' || (link.kind === 'old' && link.password !== undefined)) {
        return setScreen({ at: 'locked', link });
      }
      try {
        const note = await openLink(link);
        if (run === current) setScreen({ at: 'read', note, weakLock: false });
      } catch {
        if (run === current) setScreen({ at: 'broken' });
      }
    };
    openAddress();
    // Opening another note link in the same tab changes the address without a reload.
    window.addEventListener('popstate', openAddress);
    return () => {
      current = -1;
      window.removeEventListener('popstate', openAddress);
    };
  }, []);

  useEffect(() => {
    document.title = screen.at === 'read' ? titleOf(screen.note) : 'Obsidian Share';
    window.scrollTo(0, 0);
  }, [screen]);

  /** Leaves the shared note's address behind, so a reload does not bring it back. */
  const go = (next: Screen) => {
    if (location.hash || location.search) history.pushState(null, '', location.pathname);
    setScreen(next);
  };
  const restart = () => go({ at: 'start' });

  const unlock = async (link: SharedLink, password: string): Promise<string | null> => {
    try {
      const note = await openLink(link, password);
      setScreen({ at: 'read', note, weakLock: link.kind === 'old' });
      return null;
    } catch (error) {
      if (error instanceof WrongPasswordError) {
        return 'That password does not open this note. If you are sure it is right, the link may have been cut short.';
      }
      if (error instanceof BrokenLinkError) setScreen({ at: 'broken' });
      return null;
    }
  };

  switch (screen.at) {
    case 'opening':
      return null;
    case 'start':
      return <Start onNote={(note, images) => go({ at: 'write', note, images })} />;
    case 'write':
      return <Writer initial={screen.note} images={screen.images} onRestart={restart} />;
    case 'locked':
      return <Unlock onSubmit={(password) => unlock(screen.link, password)} />;
    case 'read':
      return <Reader note={screen.note} weakLock={screen.weakLock} onEdit={() => go({ at: 'write', note: screen.note })} onRestart={restart} />;
    case 'broken':
      return <Broken onRestart={restart} />;
  }
}
