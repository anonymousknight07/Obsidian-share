# Share as Link

An Obsidian plugin that copies a link to the note you have open. The link contains the whole note, so anyone you send it to
can read it in a browser. It opens in [Obsidian Share](https://obishare.vercel.app/).

It adds two commands. Run them from the command palette, or right-click a note.

- **Copy share link** makes a link that anyone can open.
- **Copy locked share link** asks for a password first, and only someone who has it can read the note.

Good to know:

- The plugin makes the link on your computer and sends nothing anywhere.
- Anyone who has an unlocked link can read the note, and no link can be taken back.
- `%%Hidden comments%%` are left out. Properties are included.
- Images in the note go along as smaller copies, while there is room: up to about 30,000 characters of the link. Links with
  images are long, and some chat apps cut them short, so send yourself a test. For more images, use the website to save the
  note as one file. That file has no lock.
- Embedded notes and other files stay in your vault. The message after copying names everything that was left out.

## Lock a note with a password

1. Run **Copy locked share link**, then type a password or choose **Make one**. Use ten characters or more, because short
   passwords can be guessed.
2. Choose **Copy locked link**. Only the link is copied.
3. Save the password before you close the window. The plugin does not keep it, and nobody can recover it if it is lost.
4. Send the password separately from the link, for example in another app or on the phone.

## Install it by hand

1. In the main folder of this repository, run `npm install`, then `npm run build:plugin`.
2. Copy the folder `plugin/dist/share-as-link` into `.obsidian/plugins/` in your vault.
3. In Obsidian, open Settings → Community plugins and turn on **Share as Link**. Reload Obsidian if it is not listed.

It needs Obsidian 1.7.7 or newer.
