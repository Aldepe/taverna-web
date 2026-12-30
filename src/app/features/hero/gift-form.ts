import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { BelongingView, EntryRowView, PurseView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { COINS, EMPTY_PURSE } from '../../core/heroes/words';
import { newId } from '../../core/new-id';
import { Finder } from '../../shared/catalogue/finder';
import { Icon } from '../../shared/codex/icon';
import { Portrait } from '../../shared/codex/portrait';
import { Dialog } from '../../shared/dialog/dialog';
import { Figure } from '../../shared/forms/figure';
import { ThingForm } from '../../shared/hero/thing-form';
import { Tile } from '../../shared/hero/tile';
import { Trying } from '../../shared/hero/trying';

const BAG = { drawing: 'knapsack', enamel: 'OLIVE' } as const;
const NOTHING: Omit<BelongingView, 'id' | 'name'> = {
  ...{ count: 1, inUse: false, attuned: false, bonus: 0 },
};

/** Something of the loot, and who is going to have it. */
interface Prize {
  thing: BelongingView;
  hero: string;
}

/** What the group has found: each thing is for one of them, and the coins are shared out. */
@Component({
  selector: 'app-gift-form',
  imports: [Dialog, Figure, Finder, Icon, Portrait, ThingForm, Tile],
  template: `
    <ul>
      @for (it of prizes(); track it.thing.id) {
        <li>
          <app-tile [of]="emblem(it.thing)" />
          <button type="button" class="name" (click)="edit(it.thing)">
            {{ it.thing.name }}
            @if (it.thing.count > 1) {
              <small>× {{ it.thing.count }}</small>
            }
          </button>
          <select
            #whom
            [attr.aria-label]="'Para quién es ' + it.thing.name"
            (change)="assign(it.thing.id, whom.value)"
          >
            @for (each of all(); track each.id) {
              <option [value]="each.id" [selected]="each.id === it.hero">
                Para {{ each.name }}
              </option>
            }
          </select>
          <button
            type="button"
            class="quiet"
            [attr.aria-label]="'Quitar ' + it.thing.name"
            (click)="remove(it.thing.id)"
          >
            <app-icon name="close" />
          </button>
        </li>
      }
    </ul>
    <p class="add">
      <button type="button" class="quiet" (click)="shop.open()">+ Del catálogo</button>
      <button type="button" class="quiet" (click)="invent()">+ Algo inventado</button>
    </p>
    <p class="purse">
      @for (it of coins; track it.coin) {
        <span [title]="it.many">
          <app-figure
            [label]="it.many"
            [value]="purse()[it.coin]"
            [most]="99999"
            (changed)="count(it.coin, $event ?? 0)"
          />
          {{ it.name }}
        </span>
      }
    </p>
    @if (hasCoins()) {
      <div class="who" role="group" aria-label="Entre quiénes se reparten las monedas">
        @for (it of all(); track it.id) {
          <button
            type="button"
            [attr.aria-label]="it.name"
            [title]="it.name"
            [attr.aria-pressed]="!left().has(it.id)"
            (click)="toggle(it.id)"
          >
            <app-portrait [of]="it" />
          </button>
        }
        <span>{{ told() }}</span>
      </div>
    }
    <button type="button" [disabled]="!canGive() || busy()" (click)="give()">Repartirlo</button>

    <app-dialog #shop title="¿Qué han encontrado?">
      <ng-template>
        <app-finder shelf="THINGS" (picked)="add($event)" />
      </ng-template>
    </app-dialog>
    <app-dialog #form [title]="editing()?.name || 'Algo nuevo'">
      <ng-template>
        @if (editing(); as it) {
          <app-thing-form
            [thing]="it"
            (saved)="save($event)"
            (removed)="form.close(); remove(it.id)"
          />
        }
      </ng-template>
    </app-dialog>
  `,
  styles: `
    @use '../../shared/hero/hero' as *;

    :host {
      display: grid;
      justify-items: start;
      gap: 0.7rem;
    }

    ul {
      @include rows;

      width: 100%;
    }

    li {
      @include line;

      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.2rem 0;
      animation: come 0.35s cubic-bezier(0.3, 1.5, 0.5, 1);

      app-tile {
        --tile: 1.8rem;
      }

      select {
        max-width: 11rem;
        min-height: 2.2rem;
      }

      .quiet {
        min-height: 2.1rem;
        margin: 0;

        app-icon {
          width: 1.1rem;
        }
      }
    }

    .name {
      @include bare;

      flex: 1;
      gap: 0.4rem;
      min-width: 0;
      min-height: 2rem;
      font-weight: 600;
    }

    small,
    .who span {
      color: var(--soft);
      font-variant-numeric: lining-nums;
    }

    .add {
      display: flex;
      gap: 1.2rem;

      button {
        min-height: 2rem;
        font-size: 1.08rem;
        text-decoration: none;
      }
    }

    .purse {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 1.1rem;
      font-size: 1.15rem;

      app-figure {
        --wide: 4;

        font-weight: 700;
      }
    }

    .who {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;

      button {
        @include bare;

        width: 2.4rem;
        min-height: 2.4rem;
        padding: 0;
        border-radius: 50%;
        opacity: 0.45;

        &[aria-pressed='true'] {
          opacity: 1;
        }
      }

      app-portrait {
        width: 100%;
        border-width: 2px;
      }
    }

    app-finder {
      height: min(34rem, 62dvh);
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: scale(0.9);
      }
    }
  `,
})
export class GiftForm {
  private readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  private readonly catalogue = inject(Catalogue);
  private readonly trying = inject(Trying);
  private readonly shop = viewChild.required<Dialog>('shop');
  private readonly form = viewChild.required<Dialog>('form');

  protected readonly coins = COINS;
  protected readonly prizes = signal<readonly Prize[]>([]);
  protected readonly purse = signal<PurseView>(EMPTY_PURSE);
  /** The ones who do not get any coin. */
  protected readonly left = signal<ReadonlySet<string>>(new Set());
  protected readonly editing = signal<BelongingView | undefined>(undefined);
  protected readonly busy = signal(false);

  protected readonly all = computed(() =>
    this.heroes.all().flatMap(({ id }) => this.characters.of(id) ?? []),
  );
  private readonly sharing = computed(() => this.all().filter(({ id }) => !this.left().has(id)));
  protected readonly hasCoins = computed(() => Object.values(this.purse()).some(Boolean));
  /** The same for each of them. What cannot be divided stays on the table. */
  private readonly share = computed(() => {
    const many = this.sharing().length;
    const part = (how: (coins: number) => number) =>
      Object.fromEntries(
        COINS.map(({ coin }) => [coin, how(this.purse()[coin])]),
      ) as unknown as PurseView;
    return {
      each: part((coins) => (many ? Math.floor(coins / many) : 0)),
      rest: part((coins) => (many ? coins % many : coins)),
    };
  });
  protected readonly told = computed(() => {
    const { each, rest } = this.share();
    const [some, others] = [inCoins(each), inCoins(rest)];
    if (!this.sharing().length) {
      return 'Elige entre quiénes.';
    }
    return [
      some ? `A cada uno le tocan ${some}.` : 'No llega para todos.',
      others && `Sobran ${others}.`,
    ]
      .filter(Boolean)
      .join(' ');
  });
  protected readonly canGive = computed(
    () => !!this.prizes().length || (!!this.sharing().length && !!inCoins(this.share().each)),
  );

  constructor() {
    effect(() => this.prizes().forEach(({ thing }) => this.catalogue.bring(thing.entry)));
  }

  protected emblem({ entry }: BelongingView) {
    const known = this.catalogue.entry(entry ?? '');
    return known ? emblemOf(known) : BAG;
  }

  protected add({ id: entry, name }: EntryRowView): void {
    this.shop().close();
    this.save({ ...NOTHING, id: newId(), entry, name });
  }

  protected invent(): void {
    this.edit({ ...NOTHING, id: newId(), name: '' });
  }

  protected edit(thing: BelongingView): void {
    this.editing.set(thing);
    this.form().open();
  }

  /** The new ones go to whoever has fewer things. */
  protected save(thing: BelongingView): void {
    this.form().close();
    this.prizes.update((prizes) => {
      if (prizes.some((each) => each.thing.id === thing.id)) {
        return prizes.map((each) => (each.thing.id === thing.id ? { ...each, thing } : each));
      }
      const many = (hero: string) => prizes.filter((each) => each.hero === hero).length;
      const [next] = this.all()
        .map(({ id }) => id)
        .sort((one, other) => many(one) - many(other));
      return next ? [...prizes, { thing, hero: next }] : prizes;
    });
  }

  protected assign(thing: string, hero: string): void {
    this.prizes.update((prizes) =>
      prizes.map((each) => (each.thing.id === thing ? { ...each, hero } : each)),
    );
  }

  protected remove(thing: string): void {
    this.prizes.update((prizes) => prizes.filter((each) => each.thing.id !== thing));
  }

  protected count(coin: keyof PurseView, amount: number): void {
    this.purse.update((purse) => ({ ...purse, [coin]: amount }));
  }

  protected toggle(id: string): void {
    this.left.update((left) => {
      const next = new Set(left);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  /** One after another. If something goes wrong, what has not been given is still here. */
  protected async give(): Promise<void> {
    this.busy.set(true);
    const { each, rest } = this.share();
    const sharing = new Set(inCoins(each) ? this.sharing().map(({ id }) => id) : []);
    let given = 0;
    for (const { id } of this.all()) {
      const things = this.prizes()
        .filter(({ hero }) => hero === id)
        .map(({ thing }) => thing);
      const purse = sharing.has(id) ? each : EMPTY_PURSE;
      if (!things.length && purse === EMPTY_PURSE) {
        continue;
      }
      if (!(await this.trying.to(this.heroes.give(id, { things, purse })))) {
        break;
      }
      given++;
      things.forEach((thing) => this.remove(thing.id));
      if (sharing.delete(id) && !sharing.size) {
        this.purse.set(rest);
      }
    }
    if (given) {
      this.trying.say('Repartido. Ya lo tienen en su ficha.');
    }
    this.busy.set(false);
  }
}

const inCoins = (purse: PurseView): string =>
  COINS.filter(({ coin }) => purse[coin])
    .map(({ coin, name }) => `${purse[coin]} ${name}`)
    .join(', ');
