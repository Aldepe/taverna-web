import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GiftMessage } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { COINS } from '../../core/heroes/words';
import { Icon } from '../codex/icon';
import { Tile } from './tile';

/** How long it is there, in milliseconds. */
const SEEN = 9_000;
const BAG = { drawing: 'knapsack', enamel: 'OLIVE' } as const;

/** What their DM has just given them, one thing after another. It is already in their sheet. */
@Component({
  selector: 'app-gift-notice',
  imports: [Icon, Tile],
  template: `
    @for (gift of shown(); track gift) {
      <section class="deed" role="status">
        <header>
          <app-icon name="gift" />
          <h2>{{ name() }} recibe</h2>
          <button type="button" class="quiet" aria-label="Cerrar" (click)="gift.close()">
            <app-icon name="close" />
          </button>
        </header>
        <ul>
          @for (it of things(); track it.id; let i = $index) {
            <li [style.--i]="i">
              <app-tile [of]="it.emblem" />
              <span
                >{{ it.name }}
                @if (it.count > 1) {
                  <small>× {{ it.count }}</small>
                }
              </span>
            </li>
          }
          @for (it of coins(); track it.coin; let i = $index) {
            <li [style.--i]="things().length + i">
              <i [class]="it.coin"></i>
              <span
                ><b>{{ it.amount }}</b> {{ it.name }}</span
              >
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 14;
      inset: 0;
      display: grid;
      place-items: center;
      pointer-events: none;
    }

    .deed {
      width: min(26rem, calc(100vw - 1.5rem));
      padding: 1rem 1.4rem 1.2rem;
      box-shadow:
        inset 0 0 0 4px var(--field),
        inset 0 0 0 5.5px var(--gold),
        0 0 70px 14px #e3b44877,
        0 14px 40px #000b;
      pointer-events: auto;
      animation: arrive 0.6s cubic-bezier(0.2, 1.3, 0.4, 1);
    }

    header {
      display: flex;
      align-items: center;
      gap: 0.7rem;

      app-icon {
        width: 2.2rem;
        color: var(--gold);
        animation: open 0.9s 0.3s cubic-bezier(0.3, 1.8, 0.5, 1) backwards;
      }

      h2 {
        flex: 1;
        color: var(--red);
        font-size: 1.5rem;
      }

      .quiet app-icon {
        width: 1.2rem;
        color: inherit;
        animation: none;
      }
    }

    ul {
      display: grid;
      gap: 0.5rem;
      margin: 0.8rem 0 0;
      padding: 0;
      list-style: none;
      font-size: 1.25rem;
      font-weight: 600;
      font-variant-numeric: lining-nums;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      animation: drop 0.55s calc(0.45s + var(--i) * 0.16s) cubic-bezier(0.3, 1.7, 0.5, 1) backwards;
    }

    small {
      color: var(--soft);
    }

    b {
      font: 800 1.5rem/1 var(--title-font);
    }

    i {
      width: 1.9rem;
      height: 1.9rem;
      margin: 0 0.2rem;
      border: 2px solid var(--outline);
      border-radius: 50%;
      background: radial-gradient(circle at 35% 30%, #fff3b8, #e0a92f 60%, #9a6a14);

      &.silver {
        background: radial-gradient(circle at 35% 30%, #fff, #b9c0c9 60%, #6e7680);
      }

      &.copper {
        background: radial-gradient(circle at 35% 30%, #ffd7b8, #c0713a 60%, #7a3b16);
      }

      &.platinum {
        background: radial-gradient(circle at 35% 30%, #fff, #dfe9ee 55%, #8ba3ad);
      }

      &.electrum {
        background: radial-gradient(circle at 35% 30%, #fbffe0, #cfcf86 60%, #83834a);
      }
    }

    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateY(2rem) scale(0.85);
      }
    }

    @keyframes open {
      from {
        transform: scale(0.3) rotate(-30deg);
      }
    }

    @keyframes drop {
      from {
        opacity: 0;
        transform: translateY(-2.2rem) scale(0.6);
      }
    }
  `,
})
export class GiftNotice {
  private readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  private readonly catalogue = inject(Catalogue);

  private readonly all = signal<readonly GiftMessage[]>([]);
  /** One at a time. When it goes, the next one comes. */
  protected readonly shown = computed(() =>
    this.all()
      .slice(0, 1)
      .map((gift) => ({ gift, close: () => this.close(gift) })),
  );
  private readonly gift = computed(() => this.all()[0]);
  protected readonly name = computed(() => this.characters.of(this.gift()?.hero ?? '')?.name);
  protected readonly things = computed(() =>
    (this.gift()?.things ?? []).map(({ id, name, count, entry }) => {
      const known = this.catalogue.entry(entry ?? '');
      return { id, name, count, emblem: known ? emblemOf(known) : BAG };
    }),
  );
  protected readonly coins = computed(() =>
    COINS.map((it) => ({ ...it, amount: this.gift()?.purse[it.coin] ?? 0 })).filter(
      ({ amount }) => amount,
    ),
  );

  constructor() {
    this.heroes.gifts.pipe(takeUntilDestroyed()).subscribe((gift) => {
      if (this.heroes.mine().some(({ id }) => id === gift.hero)) {
        this.all.update((all) => [...all, gift]);
      }
    });
    effect((onCleanup) => {
      const gift = this.gift();
      if (gift) {
        gift.things.forEach(({ entry }) => this.catalogue.bring(entry));
        const gone = setTimeout(() => this.close(gift), SEEN);
        onCleanup(() => clearTimeout(gone));
      }
    });
  }

  private close(gone: GiftMessage): void {
    this.all.update((all) => all.filter((each) => each !== gone));
  }
}
