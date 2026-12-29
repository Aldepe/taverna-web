import { ElementRef } from '@angular/core';

export interface Move {
  frames: Keyframe[];
  /** In milliseconds. */
  lasts: number;
}

const at = (offset: number, x: number, y: number, turn: number): Keyframe => ({
  offset,
  transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`,
});

/** Somebody has been hit. */
export const STRUCK: Move = {
  frames: [
    at(0, 0, 0, 0),
    at(0.15, -7, 3, -7),
    at(0.35, 6, -2, 6),
    at(0.55, -4, 1, -3),
    at(0.75, 2, 0, 0),
    at(1, 0, 0, 0),
  ],
  lasts: 500,
};

export const SPLASH: Move = {
  frames: [
    { opacity: 0, transform: 'scale(0.6)' },
    { offset: 0.12, opacity: 1, transform: 'scale(1.15) rotate(12deg)' },
    { opacity: 0, transform: 'scale(1.4) rotate(30deg)' },
  ],
  lasts: 700,
};

export const HEALED: Move = {
  frames: [
    { filter: 'none' },
    { offset: 0.3, filter: 'drop-shadow(0 0 4px #58b368) drop-shadow(0 0 12px #7fd18c)' },
    { filter: 'none' },
  ],
  lasts: 900,
};

/** A number that is another one, as if it were on the other side. */
export const TURNED: Move = {
  frames: [
    { transform: 'rotateY(-90deg)' },
    { offset: 0.6, transform: 'rotateY(18deg)' },
    { transform: 'none' },
  ],
  lasts: 500,
};

/** Something that falls on its place. */
export const LANDED: Move = {
  frames: [
    { opacity: 0, transform: 'scale(2.4) rotate(-90deg)' },
    { offset: 0.6, opacity: 1, transform: 'scale(0.86)' },
    { opacity: 1, transform: 'none' },
  ],
  lasts: 450,
};

/** Goes along the frieze from where it was, that many pixels away. */
export const along = (from: number): Move => ({
  frames: [{ translate: `${from}px 0` }, { translate: '0 0' }],
  lasts: 520,
});

/** Nothing moves for whoever asked their device for less movement. */
export function move({ nativeElement }: ElementRef<HTMLElement>, { frames, lasts }: Move): void {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    nativeElement.animate(frames, { duration: lasts, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' });
  }
}
