import { Component, computed, input } from '@angular/core';
import { CoverView } from '../../core/api/models';
import { KINDS } from '../../core/story/kinds';
import { Icon } from '../codex/icon';
import { Initial } from '../codex/initial';
import { Portrait } from '../codex/portrait';
import { Shield } from '../codex/shield';
import { address, smallAddress } from '../images/address';

export type Look = 'medal' | 'arms' | 'picture' | 'letter' | 'ribbon';

/**
 * How a page looks from outside: a person and a monster have a medal, a faction its coat of arms, and everything else its picture. The
 * ones that do not have any get the drawing of their kind.
 */
@Component({
  selector: 'app-emblem',
  imports: [Icon, Initial, Portrait, Shield],
  template: `
    @let it = of();
    @switch (look()) {
      @case ('medal') {
        <app-portrait [of]="{ name: it.title, image: it.picture, emblem: medal() }" />
      }
      @case ('picture') {
        <img
          [src]="source()"
          alt=""
          draggable="false"
          [style.object-position]="it.focus.x + '% ' + it.focus.y + '%'"
        />
      }
      @case ('arms') {
        <app-shield [name]="it.title" [seed]="it.id" />
      }
      @case ('letter') {
        <app-initial [of]="it.title" [seed]="it.id" />
      }
      @default {
        <app-icon [name]="kind().icon" [style.background]="kind().colour" />
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      border: 2px solid var(--outline);
      outline: 2px solid var(--gold);
      object-fit: cover;
    }

    app-icon {
      padding: 18%;
      border: 2px solid var(--outline);
      border-radius: 4px;
      outline: 2px solid var(--gold);
      color: #fff8e2;
    }
  `,
  host: { '[attr.data-look]': 'look()' },
})
export class Emblem {
  readonly of = input.required<CoverView>();
  /** The whole picture, and not the one for the lists. */
  readonly whole = input(false);
  /** Its drawing, although it has a picture, because the picture is already somewhere else. */
  readonly drawn = input(false);

  protected readonly kind = computed(() => KINDS[this.of().kind]);
  protected readonly look = computed<Look>(() => {
    const { kind, picture } = this.of();
    if (kind === 'PERSON' || kind === 'CREATURE') {
      return 'medal';
    }
    if (picture && !this.drawn()) {
      return 'picture';
    }
    return kind === 'FACTION' ? 'arms' : this.kind().path ? 'ribbon' : 'letter';
  });
  /** Somebody who fights like a monster is still somebody, and has their letter. */
  protected readonly medal = computed(() =>
    this.of().kind === 'CREATURE' ? this.of().emblem : undefined,
  );
  protected readonly source = computed(() => {
    const { picture = '' } = this.of();
    return this.whole() ? address(picture) : smallAddress(picture);
  });
}
