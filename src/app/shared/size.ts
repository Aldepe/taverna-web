const UNITS = ['bytes', 'kB', 'MB', 'GB', 'TB'];
const STEP = 1024;

/** "214 MB", with one decimal only when it is small. */
export function sizeOf(bytes: number): { value: number; unit: string } {
  const power = Math.min(UNITS.length - 1, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
  const value = bytes / STEP ** power;
  return {
    value: value < 10 && power > 0 ? Math.round(value * 10) / 10 : Math.round(value),
    unit: UNITS[power],
  };
}

/** The same, already written. */
export function sizeInWords(bytes: number): string {
  const { value, unit } = sizeOf(bytes);
  return `${value.toLocaleString('es')} ${unit}`;
}
