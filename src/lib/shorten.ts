// TinyURL does not accept requests from other websites' pages, so the request goes
// through /api/shorten on our own address. vercel.json forwards it in production and
// vite.config.ts does the same during development.
/** 15,000 characters went through when we tried it, and 24,000 did not. */
export const SHORTEN_LIMIT = 15_000;

export async function shortenLink(link: string): Promise<string> {
  const response = await fetch(`/api/shorten?url=${encodeURIComponent(link)}`);
  const text = (await response.text()).trim();
  if (!response.ok || !/^https:\/\/tinyurl\.com\/[\w-]+$/.test(text)) {
    throw new Error('TinyURL did not return a link.');
  }
  return text;
}
