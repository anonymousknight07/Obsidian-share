import { useRef } from 'react';
import { SIZES } from '../lib/shrink';
import type { Choice, PictureRow } from './usePictures';

const LABELS = { small: 'Small', medium: 'Medium', large: 'Large' };

interface Props {
  rows: PictureRow[];
  busy: boolean;
  problem: string;
  onFiles: (files: File[], wholeFolder: boolean) => void;
  onChoose: (key: string, choice: Choice) => void;
}

export function PictureList({ rows, busy, problem, onFiles, onChoose }: Props) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement | null>(null);
  const absent = rows.filter((row) => !row.added).length;
  // Phones have no folder picker.
  const canPickFolder = 'webkitdirectory' in HTMLInputElement.prototype && !matchMedia('(pointer: coarse)').matches;

  return (
    <section aria-labelledby="images" className="mb-6 border-y border-rule py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="images" className="mr-auto text-lg font-bold">Images</h2>
        {absent > 0 && canPickFolder && (
          <button type="button" className="btn-plain" disabled={busy} onClick={() => folder.current?.click()}>Find them in a folder</button>
        )}
        <button type="button" className="btn-plain" disabled={busy} onClick={() => files.current?.click()}>Add images</button>
      </div>
      {absent > 0 && (
        <p className="mt-2 text-soft">
          {absent === 1 ? '1 image is not in the link yet.' : `${absent} images are not in the link yet.`} Add {absent === 1 ? 'it' : 'them'} from your vault, or readers will see only the name.
          {canPickFolder && ' If you pick a folder, your browser may say “upload”, but the files stay on this computer.'}
        </p>
      )}
      <p role="status" className="font-semibold">{busy ? 'Shrinking images…' : problem}</p>

      <ul className="mt-2">
        {rows.map(({ key, name, added }) => (
          <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-ground">
              {added && <img src={added.sizes.small} alt="" className="h-full w-full object-cover" />}
            </span>
            <span className="min-w-0 flex-1 basis-32 break-words font-semibold">{name}</span>
            {added ? (
              <select
                aria-label={`Size of ${name}`}
                value={added.choice}
                onChange={(event) => onChoose(key, event.target.value as Choice)}
                className="min-h-11 max-w-full rounded-md border border-rule bg-sheet px-3"
              >
                {SIZES.map((size) => (
                  <option key={size} value={size}>{LABELS[size]}, {added.sizes[size].length.toLocaleString('en')} characters</option>
                ))}
                <option value="none">Leave out of the link</option>
              </select>
            ) : (
              <span className="text-soft">Not added</span>
            )}
          </li>
        ))}
      </ul>

      <input
        ref={files}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        aria-label="Image files"
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])], false);
          event.target.value = '';
        }}
      />
      <input
        ref={(input) => {
          folder.current = input;
          input?.setAttribute('webkitdirectory', '');
        }}
        type="file"
        className="hidden"
        aria-label="Folder of images"
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])], true);
          event.target.value = '';
        }}
      />
    </section>
  );
}
