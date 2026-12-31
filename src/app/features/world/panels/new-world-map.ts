import { Component, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { FormProblem } from '../../../shared/forms/form-problem';
import { sendingForm } from '../../../shared/forms/sending-form';
import { TextField } from '../../../shared/forms/text-field';
import { FileButton } from '../../../shared/images/file-button';
import { nameOf } from '../../../shared/images/file-name';
import { prepareMap, PreparedMap, readImage } from '../../../shared/images/prepare-image';
import { World } from '../world';

/** Uploads a map of the world, or the one of a place that is on another map. */
@Component({
  selector: 'app-new-world-map',
  imports: [FileButton, FormField, FormProblem, FormRoot, TextField],
  template: `
    @if (image()) {
      <form [formRoot]="form">
        <app-text-field label="Nombre" [formField]="form.name" />
        <app-form-problem [of]="form" />
        <div class="actions">
          <button type="submit" [disabled]="form().submitting()">
            {{ form().submitting() ? 'Subiendo…' : 'Subir el mapa' }}
          </button>
          <button type="button" class="quiet" (click)="image.set(undefined)">Otra imagen</button>
        </div>
      </form>
    } @else {
      <p>Una imagen PNG, JPEG o WebP. Los jugadores no la ven hasta que tú se la enseñes.</p>
      <app-file-button [problem]="problem()" (chosen)="read($event)" />
    }
  `,
  styles: `
    :host,
    form {
      display: grid;
      gap: 0.8rem;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
    }
  `,
})
export class NewWorldMap {
  private readonly world = inject(World);
  /** When it is the one of a place. */
  readonly place = input<string>();
  readonly done = output<string>();

  protected readonly image = signal<ImageBitmap | undefined>(undefined);
  protected readonly problem = signal('');
  private prepared?: Promise<PreparedMap>;

  private readonly model = signal({ name: '' });
  protected readonly form = sendingForm(
    this.model,
    (path) => {
      required(path.name, { message: 'Ponle un nombre.' });
      maxLength(path.name, 80, { message: 'Puede tener hasta 80 letras.' });
    },
    async ({ name }) => {
      this.prepared ??= prepareMap(this.image()!);
      const id = await this.world.atlas.add(name.trim(), this.place(), await this.prepared);
      this.done.emit(id);
    },
  );

  protected async read(file: File): Promise<void> {
    try {
      this.image.set(await readImage(file));
      this.model.set({ name: nameOf(file.name) });
      this.prepared = undefined;
      this.problem.set('');
    } catch (problem) {
      this.problem.set((problem as Error).message);
    }
  }
}
