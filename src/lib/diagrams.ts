// Loaded only for notes with a Mermaid block. See drawings.ts.
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  // A note cannot change these, on top of the ones Mermaid protects itself. With a theme of
  // its own, a diagram could not be read in both light and dark.
  secure: ['theme', 'themeVariables', 'themeCSS', 'darkMode'],
});

let drawn = 0;

/** Rejects when the source is not valid. */
export const diagram = (source: string, theme: 'light' | 'dark') =>
  mermaid.render(`diagram-${++drawn}`, source, { config: { theme: theme === 'dark' ? 'dark' : 'default' } });
