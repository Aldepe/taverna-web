import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { GridKind, GridView } from '../../../core/api/models';
import { FormProblem } from '../../../shared/forms/form-problem';
import { NumberField } from '../../../shared/forms/number-field';
import { sendingForm } from '../../../shared/forms/sending-form';
import { TextField } from '../../../shared/forms/text-field';
import { prepareMap, PreparedMap, readImage } from '../../../shared/images/prepare-image';
import { guess } from '../geometry/map-name';
import { Maps } from '../maps';
import { FileButton } from '../../../shared/images/file-button';
import { paintGrid } from './paint-grid';

/** How big the preview is, in pixels. */
const PREVIEW = 480;
const METRES = 1.5;

/** Uploads a map. The grid can be a guess, because it can be adjusted later over the map. */
@Component({
  selector: 'app-new-map',
  imports: [FormRoot, FormField, TextField, NumberField, FormProblem, FileButton],
  template: `
    @if (image(); as picture) {
      <form [formRoot]="form">
        <canvas
          #canvas
          role="img"
          aria-label="Así quedarán las casillas"
          [width]="preview().width"
          [height]="preview().height"
        ></canvas>
        <app-text-field label="Nombre" [formField]="form.name" />
        <div class="pair">
          <app-number-field
            label="Casillas a lo ancho"
            [formField]="form.columns"
            [least]="1"
            [most]="500"
          />
          <div>
            <label for="new-map-kind">Forma</label>
            <select #kind id="new-map-kind" (change)="shape.set(asKind(kind.value))">
              <option value="SQUARE">Cuadrados</option>
              <option value="HEX_ROWS">Hexágonos en filas</option>
              <option value="HEX_COLUMNS">Hexágonos en columnas</option>
            </select>
          </div>
        </div>
        <label class="check">
          <input
            #lines
            type="checkbox"
            [checked]="visible()"
            (change)="visible.set(lines.checked)"
          />
          Dibujar las casillas (quítalo si el mapa ya las trae)
        </label>
        <p class="hint">Si no encajan del todo, después puedes ajustarlas encima del mapa.</p>
        <app-form-problem [of]="form" />
        <div class="actions">
          <button type="submit" [disabled]="form().submitting()">
            {{ form().submitting() ? 'Subiendo…' : 'Subir el mapa' }}
          </button>
          <button type="button" class="quiet" (click)="done.emit()">Mejor no</button>
        </div>
      </form>
    } @else {
      <p>Una imagen PNG, JPEG o WebP. Solo tú verás el mapa hasta que lo pongas en la mesa.</p>
      <app-file-button [problem]="problem()" (chosen)="read($event)" />
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    canvas {
      justify-self: center;
      max-width: 100%;
      max-height: 34dvh;
      border: 2px solid var(--outline);
      outline: 3px solid var(--gold);
    }

    .pair {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
      align-items: end;
      gap: 1rem;
    }

    label {
      font-weight: 700;
      line-height: 1.25;
    }

    select {
      width: 100%;
      margin-top: 0.15rem;
    }

    .hint {
      color: var(--soft);
      font-size: 1.1rem;
      line-height: 1.3;
    }
  `,
})
export class NewMap {
  private readonly maps = inject(Maps);
  readonly done = output();

  protected readonly image = signal<ImageBitmap | undefined>(undefined);
  protected readonly problem = signal('');
  protected readonly shape = signal<GridKind>('SQUARE');
  protected readonly visible = signal(true);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  /** It takes a while with a big one, so it is done once, although sending it fails. */
  private prepared?: Promise<PreparedMap>;

  protected readonly preview = computed(() => {
    const { width, height } = this.image()!;
    const scale = Math.min(1, PREVIEW / Math.max(width, height));
    return { width: Math.round(width * scale), height: Math.round(height * scale) };
  });

  private readonly model = signal({ name: '', columns: 1 });
  protected readonly form = sendingForm(
    this.model,
    (path) => {
      required(path.name, { message: 'Ponle un nombre.' });
      maxLength(path.name, 80, { message: 'Puede tener hasta 80 letras.' });
    },
    async ({ name }) => {
      this.prepared ??= prepareMap(this.image()!);
      const prepared = await this.prepared;
      await this.maps.add(name.trim(), this.gridOf(prepared.width), prepared);
      this.done.emit();
    },
  );

  constructor() {
    afterRenderEffect(() => {
      const [image, pen] = [this.image(), this.canvas()?.nativeElement.getContext('2d')];
      if (image && pen) {
        const { width, height } = this.preview();
        pen.drawImage(image, 0, 0, width, height);
        paintGrid(pen, this.gridOf(width), width, height);
      }
    });
  }

  protected async read(file: File): Promise<void> {
    try {
      const image = await readImage(file);
      this.model.set(guess(file.name, image.width, image.height));
      this.prepared = undefined;
      this.image.set(image);
    } catch (problem) {
      this.problem.set((problem as Error).message);
    }
  }

  protected readonly asKind = (kind: string) => kind as GridKind;

  private gridOf(width: number): GridView {
    const size = width / this.model().columns;
    return { kind: this.shape(), size, x: 0, y: 0, metres: METRES, visible: this.visible() };
  }
}
