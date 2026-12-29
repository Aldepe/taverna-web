import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { FormProblem } from '../forms/form-problem';
import { sendingForm } from '../forms/sending-form';
import { TextField } from '../forms/text-field';
import { FileButton } from './file-button';
import { nameOf } from './file-name';
import { Cut, prepareToken, readImage } from './prepare-image';

/** How big the round window is on the screen, in pixels. */
const WINDOW = 240;
const NEAREST = 6;

/** Chooses which part of an image goes on a medal, which is what a token and the portrait of somebody are. */
@Component({
  selector: 'app-new-medal',
  imports: [FormRoot, FormField, TextField, FormProblem, FileButton],
  template: `
    @if (image()) {
      <form [formRoot]="form">
        <div class="cut">
          <canvas
            #canvas
            tabindex="0"
            role="img"
            aria-label="Lo que se verá en la ficha. Con las flechas se mueve la imagen."
            [width]="size"
            [height]="size"
            (pointerdown)="grab($event)"
            (pointermove)="drag($event)"
            (keydown)="nudge($event)"
          ></canvas>
          <label>
            Tamaño
            <input
              #near
              type="range"
              min="1"
              [max]="nearest"
              step="0.02"
              [value]="nearer()"
              (input)="zoom(near.valueAsNumber)"
            />
          </label>
        </div>
        @if (!name()) {
          <app-text-field label="Nombre" [formField]="form.name" />
        }
        <app-form-problem [of]="form" />
        <div class="actions">
          <button type="submit" [disabled]="form().submitting()">
            {{ form().submitting() ? 'Guardando…' : 'Guardar' }}
          </button>
          <button type="button" class="quiet" (click)="cancelled.emit()">Mejor no</button>
        </div>
      </form>
    } @else {
      <p>Una imagen PNG, JPEG o WebP. Después eliges qué parte se ve.</p>
      <app-file-button [problem]="problem()" (chosen)="read($event)" />
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    .cut {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 1rem 1.6rem;
    }

    canvas {
      width: 15rem;
      height: 15rem;
      border: 5px solid var(--gold);
      border-radius: 50%;
      outline: 1.5px solid var(--outline);
      background: #fffdf5;
      cursor: move;
      touch-action: none;

      &:focus-visible {
        outline: 3px solid var(--red);
        outline-offset: 2px;
      }
    }

    label {
      display: grid;
      font-weight: 700;
    }

    input {
      width: 11rem;
      height: 2.75rem;
      margin: 0;
      accent-color: var(--lapis);
    }
  `,
})
export class NewMedal {
  /** Whose it is. Without it, it is asked for, and the name of the file is a good beginning. */
  readonly name = input<string>();
  readonly save = input.required<(name: string, image: Blob) => Promise<void>>();
  readonly cancelled = output();

  protected readonly size = WINDOW;
  protected readonly nearest = NEAREST;
  protected readonly image = signal<ImageBitmap | undefined>(undefined);
  protected readonly problem = signal('');
  protected readonly nearer = signal(1);
  /** The middle of what is seen, in pixels of the image. */
  private readonly middle = signal({ x: 0, y: 0 });
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private last?: { x: number; y: number };

  private readonly cut = computed<Cut>(() => {
    const { width, height } = this.image()!;
    const side = Math.min(width, height) / this.nearer();
    const fit = (value: number, whole: number) =>
      Math.min(whole - side / 2, Math.max(side / 2, value)) - side / 2;
    return { x: fit(this.middle().x, width), y: fit(this.middle().y, height), side };
  });

  protected readonly form = sendingForm(
    signal({ name: '' }),
    (path) => {
      required(path.name, { message: 'Ponle un nombre.' });
      maxLength(path.name, 40, { message: 'Puede tener hasta 40 letras.' });
    },
    async ({ name }) => {
      await this.save()(name.trim(), await prepareToken(this.image()!, this.cut()));
    },
  );

  constructor() {
    afterRenderEffect(() => {
      const [image, pen] = [this.image(), this.canvas()?.nativeElement.getContext('2d')];
      if (image && pen) {
        const { x, y, side } = this.cut();
        pen.imageSmoothingQuality = 'high';
        pen.clearRect(0, 0, WINDOW, WINDOW);
        pen.drawImage(image, x, y, side, side, 0, 0, WINDOW, WINDOW);
      }
    });
  }

  protected async read(file: File): Promise<void> {
    try {
      const image = await readImage(file);
      const { width, height } = image;
      // Portraits usually have the face near the top.
      this.middle.set({ x: width / 2, y: height > width ? width / 2 : height / 2 });
      this.form.name().value.set((this.name() ?? nameOf(file.name)).slice(0, 40));
      this.image.set(image);
    } catch (problem) {
      this.problem.set((problem as Error).message);
    }
  }

  protected zoom(nearer: number): void {
    this.keep();
    this.nearer.set(nearer);
  }

  protected grab(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.last = { x: event.clientX, y: event.clientY };
  }

  protected drag({ buttons, clientX: x, clientY: y }: PointerEvent): void {
    if (buttons && this.last) {
      this.move(this.last.x - x, this.last.y - y);
      this.last = { x, y };
    }
  }

  protected nudge(event: KeyboardEvent): void {
    const step = 8;
    const ways: Record<string, [number, number]> = {
      ...{
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      },
    };
    const way = ways[event.key];
    if (way) {
      event.preventDefault();
      this.move(...way);
    }
  }

  private move(x: number, y: number): void {
    this.keep();
    const scale = this.cut().side / WINDOW;
    this.middle.update((middle) => ({ x: middle.x + x * scale, y: middle.y + y * scale }));
  }

  /** If it had stopped at the edge, it starts from there. */
  private keep(): void {
    const { x, y, side } = this.cut();
    this.middle.set({ x: x + side / 2, y: y + side / 2 });
  }
}
