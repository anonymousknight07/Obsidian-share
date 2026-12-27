import { useMemo, useState } from 'react';
import { findEmbeds, isImage, keyOf, matchFile, nameOf } from '../lib/embeds';
import { embeddableName, packImages, type ImageData } from '../lib/images';
import type { Note } from '../lib/link';
import { allSizes, fromDataAddress, openPicture, pickSize, type Picture, type Size, type Sizes } from '../lib/shrink';

export type Choice = Size | 'none';

interface Added {
  picture: Picture;
  sizes: Sizes;
  choice: Choice;
}

export interface PictureRow {
  key: string;
  name: string;
  /** Missing until someone adds the file. */
  added?: Pick<Added, 'sizes' | 'choice'>;
}

const pathOf = (file: File) => file.webkitRelativePath || file.name;

const lengthOf = ({ sizes, choice }: Added) => (choice === 'none' ? 0 : sizes[choice].length);

/** Keeps the images that go with a note, and puts them in the text that gets shared. */
export function usePictures(text: string, carried: ImageData) {
  const [added, setAdded] = useState<Record<string, Added>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const paths = useMemo(() => findEmbeds(text).filter(isImage), [text]);
  const rows: PictureRow[] = paths.map((path) => ({ key: keyOf(path), name: nameOf(path), added: added[keyOf(path)] }));

  const shared = useMemo(() => {
    const chosen: ImageData = new Map();
    for (const [key, { sizes, choice }] of Object.entries(added)) if (choice !== 'none') chosen.set(key, sizes[choice]);
    return packImages(text, chosen);
  }, [text, added]);

  const open = async (files: { key: string; name: string; file: Blob; fromLink?: boolean }[]) => {
    setBusy(true);
    const failed: string[] = [];
    for (const { key, name, file, fromLink } of files) {
      try {
        const picture = await openPicture(file, name, fromLink);
        const sizes = await allSizes(picture);
        setAdded((now) => {
          const others = { ...now };
          delete others[key];
          const used = Object.values(others).reduce((sum, one) => sum + lengthOf(one), 0);
          return { ...others, [key]: { picture, sizes, choice: fromLink ? 'large' : pickSize(sizes, used) } };
        });
      } catch {
        failed.push(name);
      }
    }
    setProblem(failed.length ? `Could not open ${failed.join(', ')}. Try saving it as a PNG or JPEG first.` : '');
    setBusy(false);
  };

  return {
    rows,
    shared,
    problem,
    busy,

    /** Opens the images that came inside a link, for someone editing a copy. */
    addCarried: () =>
      open([...carried].map(([key, address]) => ({ key, name: nameOf(key), file: fromDataAddress(address), fromLink: true }))),

    /**
     * Matches files to the images the note mentions. Returns the text to add for the ones it
     * does not mention, or skips those when the files came from a whole folder.
     */
    addFiles: (files: File[], wholeFolder = false): string => {
      const images = files.filter((file) => isImage(file.name));
      const chosen = new Map<File, { key: string; name: string; file: File }>();
      for (const path of paths) {
        const file = matchFile(path, images, pathOf);
        if (file && (!wholeFolder || !added[keyOf(path)])) chosen.set(file, { key: keyOf(path), name: nameOf(path), file });
      }
      let extra = '';
      if (!wholeFolder) {
        for (const file of images) {
          if (chosen.has(file)) continue;
          const name = embeddableName(file.name);
          chosen.set(file, { key: keyOf(name), name, file });
          extra += `\n\n![[${name}]]`;
        }
      }
      if (chosen.size) void open([...chosen.values()]);
      else setProblem(wholeFolder ? 'None of this note’s images are in that folder.' : 'Choose image files, such as PNG or JPEG.');
      return extra;
    },

    choose: (key: string, choice: Choice) =>
      setAdded((now) => (now[key] ? { ...now, [key]: { ...now[key], choice } } : now)),

    /** The note with every added image at full quality, for files, where length does not matter. */
    inFull: async (note: Note): Promise<Note> => {
      const full: ImageData = new Map();
      for (const { key } of rows) if (added[key]) full.set(key, await added[key].picture.at('full'));
      return { name: note.name, text: packImages(text, full) };
    },
  };
}
