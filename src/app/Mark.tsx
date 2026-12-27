/** The name in the corner. It always leads to the website. */
export function Mark({ onViolet = false }: { onViolet?: boolean }) {
  return (
    <a href="../" className="mr-auto inline-flex min-h-11 items-center gap-2.5 font-bold">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <path className={onViolet ? 'fill-white' : 'fill-violet'} d="M6 1h15l8 8v19a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" />
        <path className="fill-marker" d="M21 1l8 8h-8z" />
        <path className={onViolet ? 'stroke-violet' : 'stroke-white'} fill="none" strokeWidth="2.6" d="M14 12l-2.4 14M20.8 12l-2.4 14M9 16.4h14.6M8.2 21.6h14.6" />
      </svg>
      Obsidian Share
    </a>
  );
}
