import { Component, computed, input } from '@angular/core';
import { Mark } from '../../core/api/models';
import { KINDS } from '../../core/story/kinds';
import { Thing } from '../../core/story/things';
import { Icon } from '../codex/icon';
import { Portrait } from '../codex/portrait';
import { Shield } from '../codex/shield';
import { sourceOf } from '../world/marks';

/**
 * Something of the campaign as a piece of a game: people have their medal, factions their coat of arms, places the
 * drawing that they have on the map, and the rest a tile with the icon of their kind.
 */
@Component({
  selector: 'app-thing-disc',
  imports: [Icon, Portrait, Shield],
  template: `
    @let it = of();
    @switch (shape()) {
      @case ('medal') {
        <app-portrait
          [of]="
            it.character ?? { name: it.name, image: it.cover?.picture, emblem: it.cover?.emblem }
          "
        />
      }
      @case ('arms') {
        <app-shield [name]="it.name" [seed]="it.id" />
      }
      @case ('drawing') {
        <img [src]="sourceOf(mark()!)" alt="" draggable="false" />
      }
      @default {
        <i [style.background]="kind()?.colour"><app-icon [name]="kind()?.icon ?? 'page'" /></i>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      place-items: center;
      width: var(--disc, 5rem);
      height: var(--disc, 5rem);
    }

    app-portrait {
      width: 100%;
    }

    app-shield {
      width: 90%;
      filter: drop-shadow(0 4px 4px #0006);
    }

    img {
      width: 100%;
      height: 100%;
      padding: 11%;
      border: 3px solid #e3b448;
      border-radius: 50%;
      background: #efe0b4;
      box-shadow:
        0 0 0 1.5px var(--outline),
        0 3px 7px #0007;
    }

    i {
      display: grid;
      place-items: center;
      width: 74%;
      height: 74%;
      border: 3px solid #e3b448;
      border-radius: 18%;
      color: #fff8e2;
      box-shadow:
        0 0 0 1.5px var(--outline),
        0 3px 7px #0007;
      transform: rotate(45deg);
    }

    app-icon {
      width: 58%;
      transform: rotate(-45deg);
    }

    // Only the DM knows about it.
    :host(.secret)::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: 0;
      width: 28%;
      height: 28%;
      border-radius: 50%;
      background: radial-gradient(circle at 38% 34%, #ea6656, #8d1711 62%);
      box-shadow:
        0 0 0 1.5px #3d0a06,
        0 2px 3px #0008;
    }
  `,
  host: { '[class.secret]': 'of().hidden' },
})
export class ThingDisc {
  readonly of = input.required<Thing>();
  /** How a place is drawn on the map, if it is on one. */
  readonly mark = input<Mark>();

  protected readonly sourceOf = sourceOf;
  protected readonly kind = computed(() => {
    const { kind } = this.of();
    return kind === 'CHARACTER' ? undefined : KINDS[kind];
  });
  protected readonly shape = computed(() => {
    const { kind } = this.of();
    if (kind === 'CHARACTER' || kind === 'PERSON' || kind === 'CREATURE') {
      return 'medal';
    }
    return kind === 'FACTION' ? 'arms' : kind === 'PLACE' && this.mark() ? 'drawing' : 'tile';
  });
}
