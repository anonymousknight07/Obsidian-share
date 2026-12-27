import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

// A second line of defence for shared notes: even if something slipped past the
// sanitizer, the browser would refuse to run it. Left out in development, where
// Vite's own live-reload scripts would be blocked.
const contentPolicy = [
  "default-src 'self'",
  "img-src 'self' https: http: data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const addContentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentPolicy }, injectTo: 'head-prepend' },
  ],
};

// Every browser that runs the app reads woff2, so KaTeX's two older copies of each font stay out.
const onlyWoff2: Plugin = {
  name: 'only-woff2',
  enforce: 'pre',
  transform: (code, id) =>
    id.includes('katex.min.css') ? code.replace(/,url\([^)]+\) format\("(?:woff|truetype)"\)/g, '') : undefined,
};

// The same forwarding that vercel.json sets up in production.
const proxy = {
  '/api/shorten': {
    target: 'https://tinyurl.com',
    changeOrigin: true,
    rewrite: (path: string) => path.replace('/api/shorten', '/api-create.php'),
  },
};

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: './', // works at the top of a domain and inside a folder
  plugins: [react(), onlyWoff2, addContentPolicy],
  server: { proxy },
  preview: { proxy },
  // Other sessions keep their copies of the project in .claude.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
  build: { rollupOptions: { input: { site: page('./index.html'), app: page('./app/index.html') } } },
});
