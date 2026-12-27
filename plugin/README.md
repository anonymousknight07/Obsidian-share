# Share as Link

An Obsidian plugin that adds one command, **Copy share link**. The link contains the whole note, so anyone you send it to
can read it in a browser. It opens in [Obsidian Share](https://obishare.vercel.app/).

Run it from the command palette, or right-click a note and choose **Copy share link**.

- The plugin makes the link on your computer and sends nothing anywhere.
- Anyone who has the link can read the note, and a link cannot be taken back. To lock a note with a password, use the
  [website](https://obishare.vercel.app/app/).
- `%%Hidden comments%%` are left out. Properties are included.
- Images in the note go along as smaller copies, while there is room: up to about 30,000 characters of the link. Links with
  images are long, and some chat apps cut them short, so send yourself a test. For more images, use the website to save the
  note as one file.
- Embedded notes and other files stay in your vault. The message after copying names everything that was left out.

## Install it by hand

1. In the main folder of this repository, run `npm install`, then `npm run build:plugin`.
2. Copy the folder `plugin/dist/share-as-link` into `.obsidian/plugins/` in your vault.
3. In Obsidian, open Settings → Community plugins and turn on **Share as Link**. Reload Obsidian if it is not listed.

It needs Obsidian 1.7.7 or newer.
