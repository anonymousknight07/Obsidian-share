import { LONG_LINK } from './link';

export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
/** The same image as a data: address in each size. */
export type Sizes = Record<Size, string>;

/** Medium while the images leave the link short enough for most apps, otherwise small. */
export const pickSize = (sizes: Sizes, usedSoFar: number): Size =>
  usedSoFar + sizes.medium.length <= LONG_LINK ? 'medium' : 'small';

const LIMITS = {
  small: { width: 480, quality: 0.4 },
  medium: { width: 800, quality: 0.5 },
  large: { width: 1200, quality: 0.6 },
  /** For files, where length does not matter. */
  full: { width: 2000, quality: 0.85 },
};
/** Drawings this small stay as they are, which keeps them sharp at any size. */
const SMALL_SVG = 30_000;

export interface Picture {
  /** Returns the image as a data: address. */
  at(size: Size | 'full'): Promise<string>;
}

function toDataAddress(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be saved.'))), type, quality),
  );

/**
 * Opens an image so that it can be made smaller. Photos are always drawn again, which
 * also drops hidden details such as where they were taken.
 */
export async function openPicture(file: Blob, name: string, fromLink = false): Promise<Picture> {
  const svg = /\.svg$/i.test(name);
  const typed = svg ? new Blob([file], { type: 'image/svg+xml' }) : file;
  const address = URL.createObjectURL(typed);
  const image = new Image();
  try {
    image.src = address;
    await image.decode();
  } finally {
    URL.revokeObjectURL(address);
  }
  const width = image.naturalWidth || LIMITS.medium.width;
  const height = image.naturalHeight || Math.round(width * 0.75);

  return {
    async at(size) {
      const limit = LIMITS[size];
      if (svg && (size === 'full' || file.size <= SMALL_SVG)) return toDataAddress(typed);
      if (size === 'full' && /\.gif$/i.test(name)) return toDataAddress(new Blob([file], { type: 'image/gif' }));
      // An image that came out of a link is already shrunk, and doing it twice only blurs it.
      if (fromLink && width <= limit.width) return toDataAddress(file);

      const scale = svg ? limit.width / width : Math.min(1, limit.width / width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const pen = canvas.getContext('2d')!;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      let blob = await toBlob(canvas, 'image/webp', limit.quality);
      if (blob.type !== 'image/webp') {
        // Safari cannot write WebP. JPEG has no transparency, so put white behind the image.
        pen.globalCompositeOperation = 'destination-over';
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
        blob = await toBlob(canvas, 'image/jpeg', limit.quality);
      }
      return toDataAddress(blob);
    },
  };
}

export async function allSizes(picture: Picture): Promise<Sizes> {
  const [small, medium, large] = await Promise.all(SIZES.map((size) => picture.at(size)));
  return { small, medium, large };
}

/** Turns a data: address back into a file. */
export function fromDataAddress(address: string): Blob {
  const [head, data] = address.split(',');
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: head.slice(5).split(';')[0] });
}
