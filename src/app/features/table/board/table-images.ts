import { SRGBColorSpace, Texture } from 'three';
import { address } from '../../../shared/images/address';
import { Images } from '../scene/stage';

/** The images of the table, straight from the server. The browser keeps them, because they never change. */
export const tableImages = (campaign: string): Omit<Images, 'outline'> => ({
  map: (image, biggest) => load(address(image), biggest),
  face: (image) => load(address(image)),
  piece: (map) => async (column, row, seen, by) => {
    const from = `/api/v1/campaigns/${campaign}/maps/${map}/pieces/${column}/${row}?seen=${seen}`;
    const file = await fetchImage(from);
    const bitmap = await createImageBitmap(file, { imageOrientation: 'flipY' });
    return by > 1 ? shrunk(file, bitmap, Math.ceil(bitmap.width / by)) : bitmap;
  },
});

/** It is read outside the main thread, and made smaller there if this device cannot deal with all of it. */
async function load(from: string, biggest = Infinity): Promise<Texture> {
  const file = await fetchImage(from);
  // Upside down, which is how a graphics card wants it.
  let bitmap = await createImageBitmap(file, { imageOrientation: 'flipY' });
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest > biggest) {
    bitmap = await shrunk(file, bitmap, Math.round((bitmap.width * biggest) / longest));
  }
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  texture.userData['width'] = bitmap.width;
  // The graphics card has its own copy, and this one can take up more than a hundred megabytes.
  texture.onUpdate = () => bitmap.close();
  return texture;
}

async function fetchImage(from: string): Promise<Blob> {
  const response = await fetch(from);
  if (!response.ok) {
    throw new Error(`${from} answered ${response.status}`);
  }
  return response.blob();
}

async function shrunk(file: Blob, whole: ImageBitmap, resizeWidth: number): Promise<ImageBitmap> {
  whole.close();
  return createImageBitmap(file, {
    ...{ imageOrientation: 'flipY', resizeWidth, resizeQuality: 'high' },
  });
}
