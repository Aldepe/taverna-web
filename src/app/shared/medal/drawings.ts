import { Injectable, signal } from '@angular/core';

/**
 * The outlines of the drawings, on a square of 512. They come from game-icons.net, and who made each one is in the page
 * of the sources. They are a file of their own, and only whoever sees a monster downloads it.
 */
@Injectable({ providedIn: 'root' })
export class Drawings {
  private readonly all = signal<Readonly<Record<string, string>>>({});
  private asked?: Promise<Readonly<Record<string, string>>>;

  /** Until they arrive, or if there is none with that name, there is nothing to draw. */
  outline(name: string): string | undefined {
    void this.load();
    return this.all()[name];
  }

  /** The names of all of them, for whoever chooses one. */
  names(): string[] {
    void this.load();
    return Object.keys(this.all());
  }

  load(): Promise<Readonly<Record<string, string>>> {
    this.asked ??= import('./drawings.json').then(
      ({ default: drawings }) => {
        this.all.set(drawings);
        return drawings;
      },
      (problem: unknown) => {
        // The next one that needs a drawing asks again.
        this.asked = undefined;
        throw problem;
      },
    );
    return this.asked;
  }
}
