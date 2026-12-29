import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';

const SIZE = 256;

/** A picture of smooth noise that repeats without seams. Each colour has a finer grain than the one before. */
export function noisePicture(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  [4, 8, 16, 32].forEach((cells, channel) => {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let [sum, size, all] = [0, 1, 0];
        for (let octave = 0; octave < 4; octave++) {
          const many = cells << octave;
          sum += value((x / SIZE) * many, (y / SIZE) * many, many, channel) * size;
          all += size;
          size *= 0.5;
        }
        data[(y * SIZE + x) * 4 + channel] = Math.round(((sum / all - 0.5) * 1.5 + 0.5) * 255);
      }
    }
  });
  const picture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

function value(x: number, y: number, many: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [ease(x - i), ease(y - j)];
  const at = (a: number, b: number) => random((i + a) % many, (j + b) % many, seed);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Always the same number between 0 and 1 for the same place. */
export function random(i: number, j = 0, k = 0): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
