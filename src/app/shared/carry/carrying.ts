import { Injectable, signal } from '@angular/core';
import { EmblemView } from '../../core/api/models';

/** A place of the window, in pixels. */
export interface Spot {
  x: number;
  y: number;
}

/** How something looks while it goes with the finger. */
export interface Medallion {
  name: string;
  image?: string;
  emblem?: EmblemView;
}

/** What somebody has taken from a list and has not let go of yet. */
@Injectable({ providedIn: 'root' })
export class Carrying {
  readonly now = signal<{ what: Medallion; at: Spot; tilt: number } | undefined>(undefined);

  isOver(place: HTMLElement): boolean {
    const now = this.now();
    return !!now && isInside(place, now.at);
  }
}

export function isInside(place: HTMLElement, { x, y }: Spot): boolean {
  const { left, right, top, bottom } = place.getBoundingClientRect();
  return x > left && x < right && y > top && y < bottom;
}
