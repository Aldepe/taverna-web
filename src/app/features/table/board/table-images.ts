import { SRGBColorSpace, Texture } from 'three';
import { Images } from '../scene/stage';

export const address = (image: string) => `/api/v1/images/${image}`;
export const smallAddress = (image: string) => `${address(image)}/small`;

/** The images of the table, straight from the server. The browser keeps them, because they never change. */
export const tableImages: Images = {
  map: (image, biggest) => load(address(image), biggest),
  face: (image) => load(address(image)),
};

/** It is read outside the main thread, and made smaller there if this device cannot deal with all of it. */
async function load(from: string, biggest = Infinity): Promise<Texture> {
  const response = await fetch(from);
  if (!response.ok) {
    throw new Error(`${from} answered ${response.status}`);
  }
  const file = await response.blob();
  // Upside down, which is how a graphics card wants it.
  let bitmap = await createImageBitmap(file, { imageOrientation: 'flipY' });
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest > biggest) {
    const resizeWidth = Math.round((bitmap.width * biggest) / longest);
    bitmap.close();
    bitmap = await createImageBitmap(file, {
      ...{ imageOrientation: 'flipY', resizeWidth, resizeQuality: 'high' },
    });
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
