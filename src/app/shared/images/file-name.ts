/** From "the_old-lighthouse (night) [].jpg" to "The old lighthouse (night)". */
export function nameOf(file: string): string {
  const clean = file
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\[\s*\]|\(\s*\)|\{\s*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.charAt(0).toLocaleUpperCase('es') + clean.slice(1, 80);
}
