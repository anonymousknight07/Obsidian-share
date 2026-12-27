# Obsidian Share

Turn an Obsidian note into a link that anyone can open in a browser.

**[obishare.vercel.app](https://obishare.vercel.app/)**

![The Obsidian Share website: an example note on the left, and the link that contains it on the right](public/og.png)

## How it works

The note is compressed and placed in the link itself, after the `#`. Browsers never send that part of an address to
the website, so the host does not receive the note. There is no database and no account.

With a password, the note is encrypted in the browser first (AES-256-GCM, with a key made by 600,000 rounds of
PBKDF2-SHA-256). The password is not in the link.

## Using it

1. Open the app and drop in a `.md`, `.markdown` or `.txt` file, with its images if it has any. You can also paste text
   or write a note.
2. Check the preview. The app lists the images the note shows, finds them in a folder you pick, and lets you choose a
   size for each one or leave it out.
3. Add a password if the note is private, then copy the link.

The reader can save the note as a PDF, a web page or Markdown, or edit a copy.

It understands callouts, `[[wikilinks]]`, `==highlights==`, `#tags`, properties, tasks, footnotes, tables, code,
maths (`$inline$` and `$$block$$`) and Mermaid diagrams.
`%%Comments%%` are removed before the link is made.

## Obsidian plugin

[`plugin/`](plugin/) adds a "Copy share link" command to Obsidian itself. It is not in the community plugin list.
See its [README](plugin/README.md) to install it by hand.

## Good to know

- **A link cannot be taken back.** Anyone who has it keeps the note. An edit needs a new link.
- **Images make links much longer.** The browser shrinks them first: a screenshot takes about 4,000 to 8,000 characters
  and a photo often 10,000 or more. For many or large images, save the note as a web page, which is one file with
  everything in it.
- **Embedded notes and other files stay in your vault.** Images on the web still show.
- **Long notes make long links**, and some apps cut those short. The app shows the length.
- **Short links go through TinyURL**, which stores the full link. It can read the note unless you set a password, and it
  does not take links longer than about 15,000 characters.
- **Maths and Mermaid diagrams are drawn in the reader's browser**, by [KaTeX](https://katex.org) and
  [Mermaid](https://mermaid.js.org). One that cannot be drawn shows its source. Diagrams use the reader's light or dark
  colours, not a theme set in the note, and leave out pictures from the web.
- Links made with the first version (`/?content=...`) still open. Their passwords gave no real protection, so share
  those notes again if they are private.

## Development

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/anonymousknight07/Obsidian-share.git
cd Obsidian-share
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Website at `/`, app at `/app/` |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run build` | Production build in `dist/` |
| `npm run build:plugin` | Obsidian plugin in `plugin/dist/share-as-link/` |
| `npm run preview` | Serves the production build |

```
index.html, src/site/     The website
app/index.html, src/app/  The app's screens
src/App.tsx               Decides which screen to show
src/lib/link.ts           Packs notes into links, locks and opens them
src/lib/images.ts         Puts images in the note's link, and takes them out again
src/lib/shrink.ts         Makes images smaller in the browser
src/lib/markdown.ts       Renders Obsidian Markdown and makes it safe to show
src/lib/drawings.ts       Draws maths and Mermaid diagrams, and loads them only when needed
src/lib/download.ts       PDF, web page and Markdown
src/styles/               Colours, type and how a note looks
plugin/                   The Obsidian plugin, which uses src/lib/ too
```

Built with React, TypeScript, Vite and Tailwind CSS. The build is plain files that any static host can serve. Short
links also need `/api/shorten` forwarded to TinyURL, which `vercel.json` does on Vercel.

## Support

Report bugs and ideas in [GitHub Issues](https://github.com/anonymousknight07/Obsidian-share/issues), or write to
akshath0703@gmail.com.

## Licence

[MIT](LICENSE). Obsidian Share is an independent project and is not made by or connected with Obsidian.
