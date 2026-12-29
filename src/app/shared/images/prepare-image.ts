/** Something that cannot be done with this file, said to a person. */
export class NotAnImage extends Error {}

/** The same limits as in the server. */
const BIGGEST_MAP = 8192;
/** Enough to fill a good screen. */
const BIGGEST_PICTURE = 2560;
const SMALL_MAP = 480;
const TOKEN = 512;

const QUALITY = 0.9;

export interface PreparedMap {
  image: Blob;
  /** For the lists. */
  small: Blob;
  width: number;
  height: number;
}

/** Which part of an image goes on a token: a square, in pixels of the image. */
export interface Cut {
  x: number;
  y: number;
  side: number;
}

/** Reads a file that somebody has chosen. */
export async function readImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new NotAnImage('Este archivo no se puede leer como imagen.');
  }
}

export const prepareMap = (image: ImageBitmap): Promise<PreparedMap> => prepare(image, BIGGEST_MAP);

/** For something to look at: a landscape, a letter, a door. */
export const preparePicture = (image: ImageBitmap): Promise<PreparedMap> =>
  prepare(image, BIGGEST_PICTURE);

/** Makes it lighter. Painting it again also leaves out what is not the picture, such as where a photo was made. */
async function prepare(image: ImageBitmap, biggest: number): Promise<PreparedMap> {
  const whole = { x: 0, y: 0, width: image.width, height: image.height };
  const { width, height } = fitted(whole, biggest);
  const small = fitted(whole, SMALL_MAP);
  return {
    image: await painted(image, whole, width, height, 'image/jpeg'),
    small: await painted(image, whole, small.width, small.height, 'image/jpeg'),
    width,
    height,
  };
}

/** A token can have holes, so it cannot be a JPEG. */
export function prepareToken(image: ImageBitmap, { x, y, side }: Cut): Promise<Blob> {
  const size = Math.min(TOKEN, Math.round(side));
  return painted(image, { x, y, width: side, height: side }, size, size, 'image/png');
}

function fitted({ width, height }: { width: number; height: number }, most: number) {
  const scale = Math.min(1, most / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** In WebP if the browser knows how to write it. Safari does not, and it answers with something else. */
async function painted(
  image: ImageBitmap,
  from: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
  otherwise: 'image/jpeg' | 'image/png',
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const pen = canvas.getContext('2d');
  if (!pen) {
    throw new NotAnImage('Esta imagen es demasiado grande para este dispositivo.');
  }
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, from.x, from.y, from.width, from.height, 0, 0, width, height);
  const write = (type: string) =>
    new Promise<Blob | null>((done) => canvas.toBlob(done, type, QUALITY));
  let blob = await write('image/webp');
  if (blob?.type !== 'image/webp') {
    blob = await write(otherwise);
  }
  if (!blob) {
    throw new NotAnImage('Esta imagen es demasiado grande para este dispositivo.');
  }
  return blob;
}
