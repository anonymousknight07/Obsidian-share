import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Builds a folder that can be copied straight into a vault's .obsidian/plugins folder.
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  publicDir: false,
  plugins: [
    {
      name: 'copy-manifest',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'manifest.json', source: readFileSync(here('./manifest.json')) });
      },
    },
  ],
  build: {
    outDir: here('./dist/share-as-link'),
    emptyOutDir: true,
    target: 'es2021',
    minify: false, // Obsidian's reviewers read the built file
    lib: { entry: here('./main.ts'), formats: ['cjs'], fileName: () => 'main.js' },
    rollupOptions: { external: ['obsidian'] },
  },
});
