/** Fenced blocks and `inline code`, where Obsidian's own marks mean nothing. */
const CODE = /^([ \t>]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t>]*\2[^\n]*|(?![\s\S]))|`[^`\n]+`/gm;
const CODE_OR_COMMENT = new RegExp(`${CODE.source}|%%[\\s\\S]*?%%`, 'gm');

export const withoutCode = (text: string) => text.replace(CODE, '');

/**
 * Takes out Obsidian's %%hidden comments%%, which readers never see in Obsidian either.
 * Code is left alone, and so is a %% that is never closed.
 */
export function stripComments(text: string): { text: string; removed: number } {
  let removed = 0;
  const kept = text.replace(CODE_OR_COMMENT, (match) => {
    if (!match.startsWith('%%')) return match;
    removed++;
    return '';
  });
  return { text: kept, removed };
}
