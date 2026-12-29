/** What the name of a file says about the map that is inside. */
export interface Guess {
  name: string;
  /** How many squares it has from one side to the other. */
  columns: number;
}

/** How many pixels the squares of the maps that people share usually have, the most common first. */
const USUAL = [140, 100, 70, 150, 200, 256, 128, 64, 50];

/**
 * Many maps say in their name how many squares they have, as in "Cave [30x20].jpg". Otherwise, the size of the image
 * gives a hint, because it is a whole number of squares.
 */
export function guess(file: string, width: number, height: number): Guess {
  const plain = file.replace(/\.[^.]+$/, '');
  const said = /(\d{1,3})\s?[x×]\s?(\d{1,3})(?!\d)/i.exec(plain);
  const [columns, rows] = said ? [Number(said[1]), Number(said[2])] : [0, 0];
  const isRight = columns > 1 && rows > 1 && Math.abs(columns / rows / (width / height) - 1) < 0.05;
  const square = USUAL.find((size) => fits(width, size) && fits(height, size)) ?? 100;
  return {
    name: named(isRight ? plain.replace(said![0], '') : plain),
    columns: isRight ? columns : Math.max(1, Math.round(width / square)),
  };
}

const fits = (side: number, square: number) => side % square === 0 && side / square >= 8;

/** From "the_old-lighthouse (night) []" to "The old lighthouse (night)". */
function named(text: string): string {
  const clean = text
    .replace(/[_-]+/g, ' ')
    .replace(/\[\s*\]|\(\s*\)|\{\s*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.charAt(0).toLocaleUpperCase('es') + clean.slice(1, 80);
}
