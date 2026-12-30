import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoverView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { wayTo } from '../../../core/catalogue/words';
import { Story } from '../../../core/story/story';
import { EntrySheet } from '../../../shared/catalogue/entry-sheet';

/** What a page is about, when it comes from the catalogue: a spell, a thing or a rule with everything it says. */
@Component({
  selector: 'app-entry-of-page',
  imports: [EntrySheet, RouterLink],
  template: `
    @if (entry(); as it) {
      @if (it.monster) {
        <p>
          <a [routerLink]="wayTo(story.campaign, it)">Ver su ficha en el bestiario</a>
          <small>Los jugadores solo tienen su nombre y su dibujo.</small>
        </p>
      } @else {
        <app-entry-sheet [entry]="it" [titled]="false" />
      }
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: 1.4rem;
    }

    app-entry-sheet {
      padding: 1.2rem 1.4rem 1.4rem;
      border: 2px solid var(--line);
      background: var(--field);
      box-shadow:
        inset 0 0 0 4px var(--field),
        inset 0 0 0 5.5px var(--gold);
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1.05rem;
    }
  `,
})
export class EntryOfPage {
  readonly cover = input.required<CoverView>();

  private readonly catalogue = inject(Catalogue);
  protected readonly story = inject(Story);
  protected readonly wayTo = wayTo;
  protected readonly entry = computed(() => this.catalogue.entry(this.cover().entry ?? ''));

  constructor() {
    effect(() => this.catalogue.bring(this.cover().entry));
  }
}
