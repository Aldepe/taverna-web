import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { EntryKind } from '../../../core/api/models';
import { Shelf, SHELVES } from '../../../core/catalogue/shelves';
import { wayTo } from '../../../core/catalogue/words';
import { Story } from '../../../core/story/story';
import { OwnDesk } from './own-desk';

/** A new one, written by the DM. */
@Component({
  selector: 'app-write-page',
  imports: [OwnDesk],
  template: `
    @if (story.dm()) {
      <h2>Algo tuyo</h2>
      <app-own-desk [shelf]="shelf()" (saved)="open($event)" (cancelled)="leave()" />
    } @else {
      <p>Esto lo escribe tu DM. En tu ficha también puedes añadir rasgos a mano.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 84rem;
      margin: 0 auto;
    }

    h2 {
      margin-bottom: 1rem;
      font-size: 1.9rem;
    }
  `,
})
export class WritePage {
  /** From the route. */
  readonly shelf = input.required<Shelf>();

  protected readonly story = inject(Story);
  private readonly router = inject(Router);

  protected open(entry: { id: string; kind: EntryKind }): void {
    void this.router.navigate(wayTo(this.story.campaign, entry), { replaceUrl: true });
  }

  protected leave(): void {
    void this.router.navigate(['/campanas', this.story.campaign, SHELVES[this.shelf()].path]);
  }
}
