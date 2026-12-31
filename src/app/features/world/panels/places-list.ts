import { Component, computed, inject, signal } from '@angular/core';
import { Icon } from '../../../shared/codex/icon';
import { sourceOf } from '../../../shared/world/marks';
import { Spot, World } from '../world';

interface Branch {
  spot: Spot;
  inside: readonly Branch[];
}

/** Every place that is on the map, for whoever knows its name and not where it is. */
@Component({
  selector: 'app-places-list',
  imports: [Icon],
  template: `
    <button
      type="button"
      class="unfold"
      aria-controls="places"
      [attr.aria-expanded]="unfolded()"
      (click)="unfolded.set(!unfolded())"
    >
      <app-icon [name]="unfolded() ? 'close' : 'place'" /> Lugares
    </button>
    <nav id="places" aria-label="Lugares del mapa" [class.unfolded]="unfolded()">
      <h2>Lugares</h2>
      <ul>
        @for (each of tree(); track each.spot.id) {
          <li>
            <button
              type="button"
              [class.on]="each.spot.id === world.open()"
              [attr.aria-pressed]="each.spot.id === world.open()"
              (click)="open(each.spot.id)"
            >
              <img [src]="sourceOf(each.spot.pin.mark)" alt="" draggable="false" />
              <span>{{ each.spot.cover.title }}</span>
              @if (each.spot.hidden) {
                <i><span class="spoken">, los jugadores no lo ven</span></i>
              }
            </button>
            @if (each.inside.length) {
              <ul>
                @for (inner of each.inside; track inner.spot.id) {
                  <li>
                    <button
                      type="button"
                      [class.on]="inner.spot.id === world.open()"
                      [attr.aria-pressed]="inner.spot.id === world.open()"
                      (click)="open(inner.spot.id)"
                    >
                      <img [src]="sourceOf(inner.spot.pin.mark)" alt="" draggable="false" />
                      <span>{{ inner.spot.cover.title }}</span>
                      @if (inner.spot.hidden) {
                        <i><span class="spoken">, los jugadores no lo ven</span></i>
                      }
                    </button>
                  </li>
                }
              </ul>
            }
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 2;
      top: 5.2rem;
      left: 1.2rem;
      width: 15rem;
    }

    nav {
      max-height: calc(100dvh - 11.5rem);
      padding: 0.7rem 0.8rem 0.8rem;
      overflow: auto;
      border: 3px solid var(--gold);
      outline: 1.5px solid var(--outline);
      background: color-mix(in srgb, var(--page) 93%, transparent);
      box-shadow: 0 8px 24px #0005;
      animation: arrive 0.5s 0.25s backwards;
    }

    h2 {
      margin-bottom: 0.2rem;
      font-size: 1.25rem;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;

      ul {
        padding-left: 1rem;
      }
    }

    li button {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 0.6rem;
      width: 100%;
      min-height: 2.1rem;
      padding: 0.1rem 0.3rem;
      border: 0;
      outline: 0;
      color: var(--ink);
      background: none;
      font: 600 1.1rem/1.1 var(--text-font);
      text-align: left;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:hover,
      &.on {
        color: var(--red);
        background: color-mix(in srgb, var(--red) 10%, transparent);
      }

      &:focus-visible {
        outline: 3px solid var(--red);
        outline-offset: -2px;
      }
    }

    img {
      flex: none;
      width: 1.9rem;
      border-radius: 4px;
      // By night their ink would not be seen.
      background: light-dark(transparent, #e6d7b0);
    }

    i {
      flex: none;
      width: 0.85rem;
      height: 0.85rem;
      margin-left: auto;
      border-radius: 50%;
      background: radial-gradient(circle at 38% 34%, #e0584a, #8d1711 62%);
    }

    .unfold {
      display: none;
      gap: 0.5rem;

      app-icon {
        width: 1.3rem;
      }
    }

    @media (max-width: 54rem), (max-height: 34rem) {
      :host {
        top: 4.6rem;
        left: 0.5rem;
      }

      .unfold {
        display: inline-flex;
        min-height: 2.75rem;
      }

      nav {
        display: none;
        max-height: 55dvh;
        margin-top: 0.5rem;

        &.unfolded {
          display: block;
        }
      }
    }
  `,
})
export class PlacesList {
  protected readonly world = inject(World);
  protected readonly sourceOf = sourceOf;
  /** On a phone it would cover the map. */
  protected readonly unfolded = signal(false);

  /** The ones that are in another one go under it, if that one is also on this map. */
  protected readonly tree = computed<readonly Branch[]>(() => {
    // The regions are the last ones, because they are easy to find on the map.
    const isRegion = ({ pin }: Spot) => Number(pin.mark === 'REGION');
    const spots = [...this.world.spots()].sort(
      (a, b) => isRegion(a) - isRegion(b) || a.cover.title.localeCompare(b.cover.title, 'es'),
    );
    const here = new Set(spots.map(({ id }) => id));
    const isInside = ({ cover }: Spot) => !!cover.parent && here.has(cover.parent);
    const above = (spot: Spot): string => {
      // Only one step to the right, however deep they are.
      let { cover } = spot;
      while (cover.parent && here.has(cover.parent)) {
        cover = spots.find(({ id }) => id === cover.parent)!.cover;
      }
      return cover.id;
    };
    return spots
      .filter((spot) => !isInside(spot))
      .map((spot) => ({
        spot,
        inside: spots
          .filter((each) => isInside(each) && above(each) === spot.id)
          .map((each) => ({ spot: each, inside: [] })),
      }));
  });

  protected open(id: string): void {
    const { world } = this;
    if (world.tool() !== 'look') {
      world.use('look');
    }
    world.close();
    world.open.set(world.open() === id ? undefined : id);
    this.unfolded.set(false);
  }
}
