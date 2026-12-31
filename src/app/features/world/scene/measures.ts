import { type Measures } from '../../../shared/scene/eye';

/** However big its image is, a map is as many squares long. */
const LONG = 24;

export const measuresOf = ({ width, height }: { width: number; height: number }): Measures => ({
  ...{ width, height, square: Math.max(width, height) / LONG },
});
