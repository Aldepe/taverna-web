import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { TokenImageResponse } from '../../../core/api/models';
import { explain } from '../../../core/problems/problems';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Icon } from '../around/icon';
import { address } from '../board/table-images';
import { Place } from '../geometry/grid';
import { TokenImages } from '../token-images';
import { NewTokenImage } from './new-token-image';
import { Panel } from './panel';

/** What is on its way to the map: an image of the bag, or a token that only has its letter. */
export interface Pick {
  name: string;
  image?: string;
  /** Where it has been let go, in the window. Without it, it goes to the middle. */
  at?: Place;
}

const LETTER = { name: 'Ficha' };
/** How far it has to go to be taken out and not only touched, in pixels. */
const OUT = 8;

/** The tokens that the DM can put on the map. */
@Component({
  selector: 'app-bag-panel',
  imports: [Panel, Dialog, Confirmation, Icon, NewTokenImage],
  template: `
    <app-panel title="Fichas">
      <p class="hint">Arrastra una al mapa, o tócala para dejarla en el centro.</p>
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
    </app-panel>

    @if (carried(); as it) {
      <div
        class="coin ghost"
        [class.letter]="!it.image"
        [style.left.px]="it.at!.x"
        [style.top.px]="it.at!.y"
      >
        @if (it.image) {
          <img [src]="address(it.image)" alt="" />
        } @else {
          <span>A</span>
        }
      </div>
    }

    <app-dialog #addition title="Una ficha nueva">
      <ng-template>
        <app-new-token-image (done)="addition.close()" />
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
  `,
  styles: `
    @use '../small' as *;

    .hint {
      color: var(--soft);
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
  readonly picked = output<Pick>();

  protected readonly explain = explain;
  protected readonly address = address;
  protected readonly letter = LETTER;
  protected readonly leaving = signal<TokenImageResponse | undefined>(undefined);
  protected readonly carried = signal<Pick | undefined>(undefined);
  private readonly removal = viewChild.required<Dialog>('removal');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  /** The click that comes after letting go of it is not another one. */
  private justLetGo = false;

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

  protected readonly remove = async (): Promise<void> => {
    await this.images.delete(this.leaving()!.id);
    this.removal().close();
  };

  /** Whoever changes their mind puts it back. */
  private isOverTheBag({ x, y }: Place): boolean {
    const bag = this.list().nativeElement.closest('section')!.getBoundingClientRect();
    return x > bag.left && x < bag.right && y > bag.top && y < bag.bottom;
  }
}
