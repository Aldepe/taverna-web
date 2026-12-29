import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TokenView } from '../../../core/api/models';
import { newId } from '../../../core/new-id';
import { Icon } from '../around/icon';
import { freePlace, snap } from '../geometry/grid';
import { Table } from '../table';
import { TokenImages } from '../token-images';
import { nextName, SIZES } from '../token-look';
import { Tools } from '../tools';

const EIGHTH = 45;

/** What is known about the token that is chosen, and what can be done with it. */
@Component({
  selector: 'app-token-card',
  imports: [Icon],
  template: `
    @let token = tools.chosen();
    @if (token && !table.mine()) {
      <section class="deed" [class.whole]="whole()" [attr.aria-label]="'Ficha: ' + token.name">
        @if (table.dm()) {
          @for (key of [token.id + ' ' + refusals()]; track key) {
            <input
              #name
              class="name"
              aria-label="Nombre de la ficha"
              maxlength="40"
              [value]="token.name"
              (change)="rename(token, name.value.trim()); name.value = token.name"
              (keydown.enter)="name.blur()"
            />
            <div class="fields">
              <label for="token-owner">La lleva</label>
              <select
                #owner
                id="token-owner"
                (change)="edit(token, { owner: owner.value || undefined })"
              >
                <option value="">Solo tú</option>
                @for (person of players(); track person.account) {
                  <option [value]="person.account" [selected]="person.account === token.owner">
                    {{ person.name }}
                  </option>
                }
              </select>
              <label for="token-size">Tamaño</label>
              <select #size id="token-size" (change)="resize(token, +size.value)">
                @for (each of sizes; track each.size) {
                  <option [value]="each.size" [selected]="each.size === token.size">
                    {{ each.name }}
                  </option>
                }
              </select>
              <label for="token-image">Imagen</label>
              <select
                #image
                id="token-image"
                (change)="edit(token, { image: image.value || undefined })"
              >
                <option value="">Su letra</option>
                @for (each of images.all.value() ?? []; track each.id) {
                  <option [value]="each.id" [selected]="each.id === token.image">
                    {{ each.name }}
                  </option>
                }
              </select>
            </div>
            <label class="check">
              <input
                #hide
                type="checkbox"
                [checked]="token.hidden"
                (change)="edit(token, { hidden: hide.checked })"
              />
              Que no la vean los jugadores
            </label>
          }
        } @else {
          <h2>{{ token.name }}</h2>
          <p>{{ bearer(token) }}</p>
        }
        @if (table.obeys(token)) {
          <div class="row">
            <button
              type="button"
              class="quiet turn"
              aria-label="Girar a la izquierda"
              title="Girar a la izquierda"
              (click)="table.turn(token.id, -eighth)"
            >
              <app-icon name="left" />
            </button>
            <button
              type="button"
              class="quiet turn"
              aria-label="Girar a la derecha"
              title="Girar a la derecha (R)"
              (click)="table.turn(token.id, eighth)"
            >
              <app-icon name="right" />
            </button>
            @if (table.dm()) {
              <button type="button" class="quiet" (click)="duplicate(token)">Duplicar</button>
              <button type="button" class="quiet danger" (click)="table.remove(token.id)">
                Quitar
              </button>
              <button
                type="button"
                class="quiet more"
                [attr.aria-expanded]="whole()"
                (click)="whole.set(!whole())"
              >
                {{ whole() ? 'Menos' : 'Más' }}
              </button>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    @use '../small' as *;

    :host {
      position: absolute;
      z-index: 1;
      right: calc(var(--right) + 0.8rem);
      bottom: calc(var(--bottom) + 0.8rem);
      width: 18rem;
    }

    section {
      display: grid;
      gap: 0.5rem;
      padding: 0.9rem 1.1rem 0.6rem;
      box-shadow:
        inset 0 0 0 4px var(--field),
        inset 0 0 0 5.5px var(--gold),
        0 8px 22px #0008;
      font-size: 1.15rem;
      line-height: 1.3;
      animation: come 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    h2,
    .name {
      color: var(--red);
      font: 750 1.4rem/1.4 var(--title-font);
    }

    .name {
      width: 100%;
      min-height: 2.4rem;
      padding: 0 0.3rem;
      margin-left: -0.3rem;
      border: 0;
      border-bottom: 2px dashed var(--gold);
      background: none;

      &:focus {
        outline: 3px solid var(--blue);
        outline-offset: 0;
      }
    }

    .fields {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 0.35rem 0.8rem;
    }

    label {
      font-weight: 700;
    }

    select {
      min-height: 2.5rem;
      font-size: 1.1rem;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 0.9rem;
    }

    .turn {
      width: 2.75rem;
      margin: 0 -0.4rem;
    }

    app-icon {
      width: 1.6rem;
    }

    .more {
      display: none;
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: translateX(1.8rem);
      }
    }

    :host(.tilted) {
      right: 5.8rem;
      bottom: 0.9rem;
    }

    @include small {
      :host,
      :host(.tilted) {
        right: 0.4rem;
        bottom: calc(var(--bottom) + 0.2rem);
        left: 0.4rem;
        width: auto;
        max-height: 46dvh;
        overflow: auto;
      }

      // Over the map of a phone there is no room for everything until somebody asks for it.
      section:not(.whole) :is(.fields, .check) {
        display: none;
      }

      .more {
        display: inline-flex;
        margin-left: auto;
      }
    }
  `,
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class TokenCard {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly images = inject(TokenImages);
  protected readonly sizes = SIZES;
  protected readonly eighth = EIGHTH;
  protected readonly players = computed(() => this.table.people().filter(({ dm }) => !dm));
  protected readonly refusals = signal(0);
  /** Only in the small windows. In the others there is always room for all of it. */
  protected readonly whole = signal(false);
  private readonly name = viewChild<ElementRef<HTMLInputElement>>('name');

  constructor() {
    // A token with a letter is nothing until it has a name.
    afterRenderEffect(() => {
      const input = this.name()?.nativeElement;
      if (input && this.tools.unnamed() && this.tools.unnamed() === this.tools.chosen()?.id) {
        this.tools.unnamed.set(undefined);
        input.focus({ preventScroll: true });
        input.select();
      }
    });
  }

  protected bearer({ owner }: TokenView): string {
    if (!owner) {
      return 'La mueve quien dirige la campaña.';
    }
    return owner === this.table.me() ? 'Es tuya.' : `La lleva ${this.table.nameOf(owner)}.`;
  }

  /** If it cannot be, the card has to say again what the token is like, and not what somebody wanted. */
  protected async edit(
    { id }: TokenView,
    changes: Partial<Pick<TokenView, 'name' | 'owner' | 'image' | 'size' | 'hidden'>>,
  ): Promise<void> {
    if (!(await this.table.edit(id, changes))) {
      this.refusals.update((refusals) => refusals + 1);
    }
  }

  protected rename(token: TokenView, name: string): void {
    if (name && name !== token.name) {
      void this.edit(token, { name });
    }
  }

  /** A big one goes between the squares, so it may have to move a little. */
  protected resize(token: TokenView, size: number): void {
    void this.edit(token, { size });
    const place = snap(this.table.map()!.grid, token, size);
    if (place.x !== token.x || place.y !== token.y) {
      this.table.move(token.id, place);
    }
  }

  protected duplicate(token: TokenView): void {
    const { grid } = this.table.map()!;
    const all = [...this.table.tokens().values()];
    const beside = { x: token.x + token.size * grid.size, y: token.y };
    const place = snap(grid, freePlace(grid, beside, all), token.size);
    const id = newId();
    this.table.put({ ...token, ...place, id, name: nextName(token.name, all), version: 0 });
    this.tools.choose(id);
  }
}
