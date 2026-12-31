import { address } from './address';
import { PIECE } from '../geometry/area';

/** Something that cannot be done with this file, said to a person. */
export class NotAnImage extends Error {}

/** The same limits as in the server. */
const BIGGEST_MAP = 8192;
/** Enough to fill a good screen. */
const BIGGEST_PICTURE = 2560;
const SMALL_MAP = 480;
const TOKEN = 512;

const QUALITY = 0.9;
const TOO_BIG = 'Esta imagen es demasiado grande para este dispositivo.';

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

/** All of them one after the other, with how many bytes each one has. */
export interface Pieces {
  pieces: Blob;
  sizes: number[];
}

/**
 * The image of a map cut in squares, from left to right and from top to bottom. They are JPEG because the server has to
 * paint over what somebody has not seen. It says which part is done, because a big one takes some seconds.
 */
export async function cutInPieces(
  image: ImageBitmap,
  done: (part: number) => void,
): Promise<Pieces> {
  const pieces: Blob[] = [];
  const { width, height } = image;
  const [columns, rows] = [Math.ceil(width / PIECE), Math.ceil(height / PIECE)];
  for (let i = 0; i < columns * rows; i++) {
    const [x, y] = [(i % columns) * PIECE, Math.floor(i / columns) * PIECE];
    const canvas = canvasOf(Math.min(PIECE, width - x), Math.min(PIECE, height - y));
    canvas.getContext('2d')?.drawImage(image, -x, -y);
    const piece = await write(canvas, 'image/jpeg');
    if (!piece) {
      throw new NotAnImage(TOO_BIG);
    }
    pieces.push(piece);
    done((i + 1) / (columns * rows));
  }
  return { pieces: new Blob(pieces), sizes: pieces.map(({ size }) => size) };
}

/** The same with one that is already in the server. */
export async function cutImage(image: string, done: (part: number) => void): Promise<Pieces> {
  const response = await fetch(address(image));
  const bitmap = await readImage(await response.blob());
  try {
    return await cutInPieces(bitmap, done);
  } finally {
    bitmap.close();
  }
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  return Object.assign(document.createElement('canvas'), { width, height });
}

const write = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, QUALITY));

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
  const canvas = canvasOf(width, height);
  const pen = canvas.getContext('2d');
  if (!pen) {
    throw new NotAnImage(TOO_BIG);
  }
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, from.x, from.y, from.width, from.height, 0, 0, width, height);
  let blob = await write(canvas, 'image/webp');
  if (blob?.type !== 'image/webp') {
    blob = await write(canvas, otherwise);
  }
  if (!blob) {
    throw new NotAnImage(TOO_BIG);
  }
  return blob;
}
