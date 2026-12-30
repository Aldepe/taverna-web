import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { CreatureView, TokenImageResponse } from '../../../core/api/models';
import { explain } from '../../../core/problems/problems';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Icon } from '../../../shared/codex/icon';
import { address } from '../../../shared/images/address';
import { Characters } from '../creature/characters';
import { Portrait } from '../../../shared/codex/portrait';
import { Place } from '../../../shared/geometry/grid';
import { NewMedal } from '../../../shared/images/new-medal';
import { TokenImages } from '../token-images';
import { Panel } from './panel';

/** What is on its way to the map: an image of the bag, or a token that only has its letter. */
export interface Pick {
  name: string;
  image?: string;
  /** A character of the campaign, as it is now. */
  creature?: CreatureView;
  /** Where it has been let go, in the window. Without it, it goes to the middle. */
  at?: Place;
}

const LETTER = { name: 'Ficha' };
/** How far it has to go to be taken out and not only touched, in pixels. */
const OUT = 8;

/** The tokens that the DM can put on the map. */
@Component({
  selector: 'app-bag-panel',
  imports: [Panel, Dialog, Confirmation, Icon, Portrait, NewMedal],
  template: `
    <app-panel title="Fichas">
      <p class="hint">Arrastra una al mapa, o tócala para dejarla en el centro.</p>
      @if (characters.waiting().length) {
        <h3>Personajes</h3>
        <ul>
          @for (creature of characters.waiting(); track creature.id) {
            <li>
              <button
                type="button"
                class="coin"
                [attr.aria-label]="'Poner a ' + creature.name"
                (pointerdown)="grab($event, { name: creature.name, creature })"
                (click)="take({ name: creature.name, creature })"
              >
                <app-portrait [of]="creature" />
              </button>
              <span class="name" aria-hidden="true">{{ creature.name }}</span>
              <button
                type="button"
                class="quiet delete"
                [attr.aria-label]="'Borrar a ' + creature.name"
                (click)="dismissed.set(creature); dismissal.open()"
              >
                <app-icon name="close" />
              </button>
            </li>
          }
        </ul>
        <h3>Nuevas</h3>
      }
      <ul #list>
        <li>
          <button
            type="button"
            class="coin letter"
            (pointerdown)="grab($event, letter)"
            (click)="take(letter)"
          >
            <span aria-hidden="true">A</span
            ><span class="spoken">Poner una ficha con su letra</span>
          </button>
          <span class="name" aria-hidden="true">Con su letra</span>
        </li>
        @for (image of images.all.value() ?? []; track image.id) {
          <li>
            <button
              type="button"
              class="coin"
              [attr.aria-label]="'Poner ' + image.name"
              (pointerdown)="grab($event, asPick(image))"
              (click)="take(asPick(image))"
            >
              <img [src]="address(image.id)" alt="" draggable="false" loading="lazy" />
            </button>
            <span class="name" aria-hidden="true">{{ image.name }}</span>
            <button
              type="button"
              class="quiet delete"
              [attr.aria-label]="'Borrar la imagen ' + image.name"
              (click)="leaving.set(image); removal.open()"
            >
              <app-icon name="close" />
            </button>
          </li>
        }
      </ul>
      @if (images.all.error(); as error) {
        <p role="alert">{{ explain(error) }}</p>
      }
      <button type="button" (click)="addition.open()">Subir una imagen</button>
      <button type="button" class="quiet ambush" (click)="ambushed.emit()">
        <app-icon name="combat" /> Sacar un encuentro
      </button>
    </app-panel>

    @if (carried(); as it) {
      <div
        class="coin ghost"
        [class.letter]="!it.image && !it.creature"
        [style.left.px]="it.at!.x"
        [style.top.px]="it.at!.y"
      >
        @if (it.creature) {
          <app-portrait [of]="it.creature" />
        } @else if (it.image) {
          <img [src]="address(it.image)" alt="" />
        } @else {
          <span>A</span>
        }
      </div>
    }

    <app-dialog #addition title="Una ficha nueva">
      <ng-template>
        <app-new-medal [save]="add" (cancelled)="addition.close()" />
      </ng-template>
    </app-dialog>

    <app-dialog #removal title="¿Borrar esta imagen?">
      <ng-template>
        <app-confirmation action="Borrarla" [confirm]="remove" (cancelled)="removal.close()">
          Las fichas que usan <strong>{{ leaving()?.name }}</strong> se quedan en los mapas, pero
          con su letra.
        </app-confirmation>
      </ng-template>
    </app-dialog>

    <app-dialog #dismissal title="¿Borrar este personaje?">
      <ng-template>
        <app-confirmation action="Borrarlo" [confirm]="dismiss" (cancelled)="dismissal.close()">
          <strong>{{ dismissed()?.name }}</strong> desaparece de todos los mapas, con su vida y con
          lo que hayas apuntado. No se puede deshacer.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    @use '../small' as *;

    .hint {
      color: var(--soft);
    }

    .ambush {
      gap: 0.5rem;
      justify-content: flex-start;

      app-icon {
        flex: none;
        width: 1.4rem;
      }
    }

    h3 {
      margin-bottom: -0.4rem;
      font-size: 1.2rem;
    }

    app-portrait {
      width: 100%;
      border: 0;
      box-shadow: none;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.7rem 0.4rem;
      margin: 0;
      padding: 0.2rem 0;
      list-style: none;
    }

    li {
      position: relative;
      display: grid;
      justify-items: center;
      min-width: 0;
    }

    .coin {
      display: grid;
      place-items: center;
      width: 4rem;
      height: 4rem;
      min-height: 0;
      padding: 0;
      border: 3px solid var(--gold);
      border-radius: 50%;
      outline: 1.5px solid var(--outline);
      color: #1f1a14;
      background: #fffdf5;
      cursor: grab;
      // The finger can still go up and down the list.
      touch-action: pan-y;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;

      &::after {
        display: none;
      }

      &:hover {
        transform: rotate(-5deg) scale(1.05);
      }
    }

    .coin:focus-visible {
      outline: 3px solid var(--red);
      outline-offset: 2px;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      -webkit-user-drag: none;
    }

    .letter {
      font: 800 1.9rem/1 var(--title-font);
      text-shadow: none;
    }

    .ghost {
      position: fixed;
      z-index: 9;
      overflow: hidden;
      box-shadow: 0 10px 18px #0009;
      pointer-events: none;
      transform: translate(-50%, -60%) scale(1.08);
    }

    .name {
      max-width: 100%;
      margin-top: 0.2rem;
      overflow: hidden;
      font-size: 1rem;
      line-height: 1.2;
      text-align: center;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .delete {
      position: absolute;
      top: -0.35rem;
      right: 0;
      width: 1.6rem;
      min-height: 1.6rem;
      margin: 0;
      border-radius: 50%;
      color: var(--red);
      background: var(--field);
      opacity: 0;

      app-icon {
        width: 1rem;
      }
    }

    li:hover .delete,
    .delete:focus-visible {
      opacity: 1;
    }

    // There is nothing to hover with.
    @media (hover: none) {
      .delete {
        opacity: 1;
      }
    }

    @include small {
      ul {
        display: flex;
        flex: none;
        overflow: auto hidden;
      }

      li {
        flex: 0 0 5rem;
      }

      .coin {
        touch-action: pan-x;
      }
    }
  `,
})
export class BagPanel {
  protected readonly images = inject(TokenImages);
  protected readonly characters = inject(Characters);
  readonly picked = output<Pick>();
  /** The DM wants the enemies of an encounter. */
  readonly ambushed = output();

  protected readonly explain = explain;
  protected readonly address = address;
  protected readonly letter = LETTER;
  protected readonly leaving = signal<TokenImageResponse | undefined>(undefined);
  protected readonly carried = signal<Pick | undefined>(undefined);
  protected readonly dismissed = signal<CreatureView | undefined>(undefined);
  private readonly addition = viewChild.required<Dialog>('addition');
  private readonly removal = viewChild.required<Dialog>('removal');
  private readonly dismissal = viewChild.required<Dialog>('dismissal');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  /** The click that comes after letting go of it is not another one. */
  private justLetGo = false;

  constructor() {
    // Somebody can have changed since the last time that the bag was open.
    this.characters.all.reload();
  }

  protected asPick({ id, name }: TokenImageResponse): Pick {
    return { image: id, name };
  }

  protected take(what: Pick): void {
    if (!this.justLetGo) {
      this.picked.emit(what);
    }
    this.justLetGo = false;
  }

  /** It goes with the finger from the bag to the map. */
  protected grab(event: PointerEvent, what: Pick): void {
    this.justLetGo = false;
    if (event.button) {
      return;
    }
    const coin = event.currentTarget as HTMLElement;
    // A quick hand is out of the coin before the first step arrives.
    coin.setPointerCapture(event.pointerId);
    const stop = new AbortController();
    const { signal } = stop;
    const end = () => {
      stop.abort();
      this.carried.set(undefined);
    };
    coin.addEventListener(
      'pointermove',
      ({ clientX: x, clientY: y }) => {
        if (this.carried() || Math.hypot(x - event.clientX, y - event.clientY) > OUT) {
          this.carried.set({ ...what, at: { x, y } });
        }
      },
      { signal },
    );
    coin.addEventListener(
      'pointerup',
      () => {
        const carried = this.carried();
        end();
        if (carried) {
          this.justLetGo = true;
          setTimeout(() => (this.justLetGo = false));
          if (!this.isOverTheBag(carried.at!)) {
            this.picked.emit(carried);
          }
        }
      },
      { signal },
    );
    coin.addEventListener('pointercancel', end, { signal });
  }

  protected readonly add = async (name: string, image: Blob): Promise<void> => {
    await this.images.add(name, image);
    this.addition().close();
  };

  protected readonly remove = async (): Promise<void> => {
    await this.images.delete(this.leaving()!.id);
    this.removal().close();
  };

  protected readonly dismiss = async (): Promise<void> => {
    await this.characters.delete(this.dismissed()!.id);
    this.dismissal().close();
  };

  /** Whoever changes their mind puts it back. */
  private isOverTheBag({ x, y }: Place): boolean {
    const bag = this.list().nativeElement.closest('section')!.getBoundingClientRect();
    return x > bag.left && x < bag.right && y > bag.top && y < bag.bottom;
  }
}
