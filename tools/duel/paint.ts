import type { Surface } from './figure.ts';
import type { Vec } from './solids.ts';

/** The colours of the codex, as they would be mixed to paint with them. */
export const STEEL: Surface = { color: [0.66, 0.7, 0.76], gloss: 0.72, metal: 1 };
export const GOLD: Surface = { color: [0.95, 0.68, 0.24], gloss: 0.7, metal: 1 };
export const MAIL: Surface = { color: [0.4, 0.43, 0.49], gloss: 0.45, metal: 0.8 };
export const BLUE: Surface = { color: [0.09, 0.2, 0.6], gloss: 0.12 };
export const RED: Surface = { color: [0.68, 0.1, 0.08], gloss: 0.15 };
export const LEATHER: Surface = { color: [0.36, 0.17, 0.1], gloss: 0.4 };
export const WOOD: Surface = { color: [0.55, 0.36, 0.2], gloss: 0.25 };
export const BLACK: Surface = { color: [0.02, 0.018, 0.02], gloss: 0.1 };

export function smooth(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export function mix(a: Vec, b: Vec, amount: number): Vec {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as unknown as Vec;
}
