import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { BelongingView, EntryRowView, EntryView, PurseView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { signed } from '../../core/catalogue/words';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { COINS, kilos } from '../../core/heroes/words';
import { newId } from '../../core/new-id';
import { Finder } from '../catalogue/finder';
import { Icon } from '../codex/icon';
import { Dialog } from '../dialog/dialog';
import { Figure } from '../forms/figure';
import { ThingForm } from './thing-form';
import { Tile } from './tile';
import { Touching } from './touching';
import { Trying } from './trying';

const BAG = { drawing: 'knapsack', enamel: 'OLIVE' } as const;

/** Whether it is something to have in the hands or on the body. */
const isToUse = (it: BelongingView, { equipment, magicItem }: Partial<EntryView> = {}) =>
  !!(it.weapon ?? it.armor ?? it.base) ||
  /MELEE|RANGED|ARMOR|SHIELD/.test(equipment?.category ?? '') ||
  !!magicItem;

/** What they carry, and their money. It changes all the time, so it can always be changed. */
@Component({
  selector: 'app-hero-things',
  imports: [Dialog, Figure, Finder, Icon, ThingForm, Tile],
  template: `
    <h2>
      Equipo
      <small>{{ kilos(load().carried) }} de {{ kilos(load().most) }}</small>
    </h2>
    <p class="purse">
      @for (it of coins(); track it.coin) {
        <span [class]="it.coin" [title]="it.many">
          <i></i>
          <app-figure
            [value]="hero().whole.build.purse[it.coin]"
            [label]="it.many"
            [most]="99999"
            (changed)="pay(it.coin, $event ?? 0)"
          />
          {{ it.name }}
        </span>
      }
    </p>
    <ul>
      @for (it of things(); track it.thing.id) {
        <li>
          <app-tile [of]="it.emblem" />
          <button type="button" class="name" (click)="edit(it.thing)">
            <strong>{{ it.thing.name }}</strong>
            <small>{{ it.detail }}</small>
          </button>
          @if (it.canBeUsed) {
            <button
              type="button"
              class="use"
              [attr.aria-pressed]="it.thing.inUse"
              [attr.aria-label]="it.thing.name + ', en uso'"
              [title]="it.thing.inUse ? 'Lo lleva puesto o en la mano' : 'Lo lleva guardado'"
              (click)="change(it.thing.id, { inUse: !it.thing.inUse })"
            >
              <app-icon name="hand" />
            </button>
          }
        </li>
      }
    </ul>
    <p class="add">
      <button type="button" class="quiet" (click)="shop.open()">+ Del catálogo</button>
      <button type="button" class="quiet" (click)="invent()">+ Algo inventado</button>
    </p>

    <app-dialog #shop title="¿Qué ha conseguido?">
      <ng-template>
        <app-finder shelf="THINGS" (picked)="add($event)" />
      </ng-template>
    </app-dialog>
    <app-dialog #form [title]="editing()?.name || 'Algo nuevo'">
      <ng-template>
        @if (editing(); as it) {
          <app-thing-form [thing]="it" (saved)="save($event)" (removed)="remove(it.id)" />
        }
      </ng-template>
    </app-dialog>
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;
    }

    h2 {
      @include heading;

      small {
        margin-left: auto;
      }
    }

    .purse {
      display: flex;
      flex-wrap: wrap;
      gap: 0.2rem 0.9rem;
      margin-bottom: 0.3rem;
      font-size: 1.08rem;
      font-variant-numeric: lining-nums;

      > span {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
      }

      app-figure {
        --wide: 4;

        font-weight: 700;
      }

      i {
        width: 1.05rem;
        height: 1.05rem;
        border: 1px solid var(--outline);
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fff3b8, #e0a92f 60%, #9a6a14);
      }

      .silver i {
        background: radial-gradient(circle at 35% 30%, #fff, #b9c0c9 60%, #6e7680);
      }

      .copper i {
        background: radial-gradient(circle at 35% 30%, #ffd7b8, #c0713a 60%, #7a3b16);
      }

      .platinum i {
        background: radial-gradient(circle at 35% 30%, #fff, #dfe9ee 55%, #8ba3ad);
      }

      .electrum i {
        background: radial-gradient(circle at 35% 30%, #fbffe0, #cfcf86 60%, #83834a);
      }
    }

    ul {
      @include rows;
    }

    li {
      @include line;

      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.12rem 0;
    }

    app-tile {
      --tile: 1.7rem;
    }

    .name {
      @include bare;

      flex: 1;
      gap: 0.5rem;
      min-width: 0;
      min-height: 1.95rem;
      line-height: 1.1;
    }

    strong {
      font-weight: 600;
    }

    small {
      flex: 1;
      color: var(--soft);
      font-size: 0.97rem;
    }

    .use {
      @include bare;

      justify-content: center;
      width: 2rem;
      min-height: 1.9rem;
      padding: 0.25rem;
      color: var(--soft);
      opacity: 0.55;

      app-icon {
        width: 100%;
      }

      &[aria-pressed='true'] {
        color: var(--green);
        opacity: 1;
      }
    }

    .add {
      display: flex;
      gap: 1.2rem;

      button {
        min-height: 2.2rem;
        font-size: 1.05rem;
        text-decoration: none;
      }
    }

    app-finder {
      height: min(34rem, 62dvh);
    }
  `,
})
export class HeroThings {
  readonly hero = input.required<OwnHero>();

  private readonly catalogue = inject(Catalogue);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly touching = inject(Touching);
  private readonly shop = viewChild.required<Dialog>('shop');
  private readonly form = viewChild.required<Dialog>('form');
  protected readonly kilos = kilos;
  protected readonly editing = signal<BelongingView | undefined>(undefined);

  /** The unusual coins are only there for whoever has them, or while the sheet is being changed. */
  protected readonly coins = computed(() =>
    COINS.filter(
      ({ coin, isUnusual }) =>
        !isUnusual || this.touching.isChanging() || this.hero().whole.build.purse[coin],
    ),
  );
  protected readonly load = computed(() => this.hero().whole.numbers.load);
  /** What they are wearing or holding goes first. */
  protected readonly things = computed(() =>
    this.hero()
      .whole.build.things.map((thing) => {
        const entry = this.catalogue.entry(thing.entry ?? '');
        const { count, attuned, bonus, notes } = thing;
        return {
          thing,
          emblem: entry ? emblemOf(entry) : BAG,
          canBeUsed: isToUse(thing, entry),
          detail: [
            count > 1 && `× ${count}`,
            bonus && signed(bonus),
            attuned && 'sintonizado',
            notes?.split('\n')[0],
          ]
            .filter(Boolean)
            .join(' · '),
        };
      })
      .sort((one, other) => Number(other.thing.inUse) - Number(one.thing.inUse)),
  );

  constructor() {
    effect(() =>
      this.hero().whole.build.things.forEach(({ entry }) => this.catalogue.bring(entry)),
    );
  }

  private write(how: (things: readonly BelongingView[]) => BelongingView[]): Promise<boolean> {
    return this.trying.to(
      this.heroes.build(this.hero().id, ({ things }) => ({ things: how(things) })),
    );
  }

  protected pay(coin: keyof PurseView, amount: number): void {
    void this.trying.to(
      this.heroes.build(this.hero().id, ({ purse }) => ({ purse: { ...purse, [coin]: amount } })),
    );
  }

  protected change(id: string, change: Partial<BelongingView>): void {
    void this.write((things) =>
      things.map((each) => (each.id === id ? { ...each, ...change } : each)),
    );
  }

  protected edit(thing: BelongingView): void {
    this.editing.set(thing);
    this.form().open();
  }

  protected add({ id: entry, name }: EntryRowView): void {
    this.shop().close();
    this.edit({ ...NOTHING, id: newId(), entry, name });
  }

  protected invent(): void {
    this.edit({ ...NOTHING, id: newId() });
  }

  protected save(thing: BelongingView): void {
    this.form().close();
    void this.write((things) =>
      things.some(({ id }) => id === thing.id)
        ? things.map((each) => (each.id === thing.id ? thing : each))
        : [...things, thing],
    );
  }

  protected remove(gone: string): void {
    this.form().close();
    void this.write((things) => things.filter(({ id }) => id !== gone));
  }
}

const NOTHING: Omit<BelongingView, 'id'> = {
  ...{ name: '', count: 1, inUse: false, attuned: false, bonus: 0 },
};
