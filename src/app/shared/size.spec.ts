import { sizeOf } from './size';

describe('a size', () => {
  it.each([
    [0, 0, 'bytes'],
    [900, 900, 'bytes'],
    [1536, 1.5, 'kB'],
    [214 * 1024 ** 2, 214, 'MB'],
    [183.4 * 1024 ** 3, 183, 'GB'],
  ])('of %i', (bytes, value, unit) => {
    expect(sizeOf(bytes)).toEqual({ value, unit });
  });
});
