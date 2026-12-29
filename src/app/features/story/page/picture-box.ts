import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { CoverView } from '../../../core/api/models';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { address } from '../../../shared/images/address';
import { preparePicture, readImage } from '../../../shared/images/prepare-image';
import { Menu } from '../../../shared/menu';
import { Notice } from '../notice';

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-2, 0],
  ArrowRight: [2, 0],
  ArrowUp: [0, -2],
  ArrowDown: [0, 2],
};

/** The picture on top of a page. The DM says which point of it has to stay in sight when it does not fit. */
@Component({
  selector: 'app-picture-box',
  imports: [Confirmation, Dialog, Icon, Menu],
  template: `
    @let it = cover();
    <input
      #file
      type="file"
      class="spoken"
      tabindex="-1"
      accept="image/png,image/jpeg,image/webp"
      aria-label="Elegir una imagen"
      (change)="choose(file.files); file.value = ''"
    />
    @if (it.picture; as picture) {
      <figure>
        <div class="window" #window>
          <img
            [src]="address(picture)"
            [alt]="'Imagen de ' + it.title"
            [style.object-position]="at().x + '% ' + at().y + '%'"
          />
        </div>
        <button
          type="button"
          class="focus"
          aria-label="Lo que no se debe cortar. Con las flechas se mueve."
          title="Lo que no se debe cortar en una pantalla estrecha"
          [style.left.%]="at().x"
          [style.top.%]="at().y"
          (pointerdown)="grab($event)"
          (keydown)="nudge($event)"
          (blur)="keep()"
        ></button>
        <app-menu label="Opciones de la imagen">
          <ng-template let-close="close">
            <button type="button" class="choice" (click)="close(); file.click()">
              <app-icon name="picture" /> Poner otra
            </button>
            <button type="button" class="choice danger" (click)="close(); removal.open()">
              <app-icon name="close" /> Quitarla…
            </button>
          </ng-template>
        </app-menu>
      </figure>
    } @else {
      <button
        type="button"
        class="empty"
        [class.over]="over()"
        [disabled]="busy()"
        (click)="file.click()"
        (dragover)="$event.preventDefault(); over.set(true)"
        (dragleave)="over.set(false)"
        (drop)="drop($event)"
      >
        <app-icon name="picture" />
        {{ busy() ? 'Subiendo la imagen…' : 'Poner una imagen' }}
      </button>
    }

    <app-dialog #removal title="¿Quitar la imagen?">
      <ng-template>
        <app-confirmation action="Quitarla" [confirm]="remove" (cancelled)="removal.close()">
          Se borra de Taverna, también para los jugadores que ya la hubieran visto.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: block;
      margin: 1.3rem 0.35rem 0.4rem;
    }

    figure {
      position: relative;
      margin: 0;
    }

    .window {
      border: 2px solid var(--outline);
      outline: 3px solid var(--gold);
      box-shadow: 0 0 0 5px var(--outline);
      overflow: hidden;
    }

    img {
      display: block;
      width: 100%;
      aspect-ratio: 21 / 9;
      object-fit: cover;
    }

    .focus {
      position: absolute;
      width: 2.2rem;
      min-height: 2.2rem;
      padding: 0;
      border: 3px solid #fff8e2;
      border-radius: 50%;
      outline: 2px solid #1f1a14;
      background: radial-gradient(circle, #a01f18 0 22%, transparent 24%);
      cursor: move;
      opacity: 0;
      touch-action: none;
      transform: translate(-50%, -50%);
      transition: opacity 0.2s;

      &::after {
        display: none;
      }

      &:focus-visible {
        outline: 3px solid var(--red);
      }
    }

    figure:hover .focus,
    .focus:focus {
      opacity: 1;
    }

    app-menu {
      position: absolute;
      top: 0.4rem;
      right: 0.4rem;
      border-radius: 3px;
      background: var(--field);
    }

    .empty {
      gap: 0.7rem;
      width: 100%;
      min-height: 4.5rem;
      border: 2px dashed var(--soft);
      outline: 0;
      color: var(--soft);
      background: none;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:hover,
      &.over {
        color: var(--blue);
        border-color: var(--blue);
      }

      app-icon {
        width: 1.6rem;
      }
    }
  `,
})
export class PictureBox {
  readonly cover = input.required<CoverView>();

  private readonly story = inject(Story);
  private readonly notice = inject(Notice);
  private readonly window = viewChild<ElementRef<HTMLElement>>('window');
  private readonly removal = viewChild.required<Dialog>('removal');

  protected readonly address = address;
  protected readonly over = signal(false);
  protected readonly busy = signal(false);
  /** While somebody moves it, it is only here. */
  private readonly moving = signal<{ x: number; y: number } | undefined>(undefined);
  protected readonly at = computed(() => this.moving() ?? this.cover().focus);

  protected async choose(files?: FileList | null): Promise<void> {
    if (!files?.length) {
      return;
    }
    this.busy.set(true);
    await this.notice.try(this.upload(files[0]));
    this.busy.set(false);
  }

  private async upload(file: File): Promise<void> {
    const image = await readImage(file);
    await this.story.uploadPicture(this.cover().id, await preparePicture(image));
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    void this.choose(event.dataTransfer?.files);
  }

  protected readonly remove = async (): Promise<void> => {
    await this.story.removePicture(this.cover().id);
    this.removal().close();
  };

  protected grab(event: PointerEvent): void {
    const handle = event.currentTarget as HTMLElement;
    const { left, top, width, height } = this.window()!.nativeElement.getBoundingClientRect();
    const part = (value: number, whole: number) =>
      Math.round(Math.min(100, Math.max(0, (value / whole) * 100)));
    handle.setPointerCapture(event.pointerId);
    const stop = new AbortController();
    const { signal } = stop;
    const move = ({ clientX, clientY }: PointerEvent) =>
      this.moving.set({ x: part(clientX - left, width), y: part(clientY - top, height) });
    const end = () => {
      stop.abort();
      void this.keep();
    };
    handle.addEventListener('pointermove', move, { signal });
    handle.addEventListener('pointerup', end, { signal });
    handle.addEventListener('pointercancel', end, { signal });
  }

  protected nudge(event: KeyboardEvent): void {
    const way = ARROWS[event.key];
    if (way) {
      event.preventDefault();
      const { x, y } = this.at();
      const inside = (value: number) => Math.min(100, Math.max(0, value));
      this.moving.set({ x: inside(x + way[0]), y: inside(y + way[1]) });
    }
  }

  protected async keep(): Promise<void> {
    const focus = this.moving();
    if (focus) {
      await this.notice.try(this.story.edit(this.cover().id, { focus }));
      this.moving.set(undefined);
    }
  }
}
