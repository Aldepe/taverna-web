import { Component, computed, inject, input, output, signal } from '@angular/core';
import { EmblemView, Enamel } from '../../core/api/models';
import { Portrait } from '../codex/portrait';
import { NewMedal } from '../images/new-medal';
import { Drawings } from './drawings';
import { ENAMEL_NAMES, ENAMELS } from './enamels';

/** What somebody has on their medal: a drawing and its colour, or an image. */
@Component({
  selector: 'app-emblem-chooser',
  imports: [NewMedal, Portrait],
  template: `
    @if (isUploading() && save(); as save) {
      <app-new-medal [name]="name()" [save]="save" (cancelled)="isUploading.set(false)" />
    } @else {
      <div class="now">
        <app-portrait [of]="{ name: name(), emblem: emblem() }" />
        <div class="enamels" role="group" aria-label="El color">
          @for (enamel of enamels; track enamel) {
            <button
              type="button"
              [attr.aria-label]="names[enamel]"
              [title]="names[enamel]"
              [attr.aria-pressed]="enamel === emblem().enamel"
              [style.background]="colours[enamel]"
              (click)="chosen.emit({ drawing: emblem().drawing, enamel })"
            ></button>
          }
        </div>
      </div>
      <div class="drawings" role="group" aria-label="El dibujo">
        @for (drawing of all(); track drawing) {
          <button
            type="button"
            [attr.aria-label]="'Dibujo: ' + drawing"
            [attr.aria-pressed]="drawing === emblem().drawing"
            (click)="chosen.emit({ drawing, enamel: emblem().enamel })"
          >
            <app-portrait [of]="{ name: '', emblem: { drawing, enamel: emblem().enamel } }" />
          </button>
        }
      </div>
      <div class="actions">
        @if (save()) {
          <button type="button" (click)="isUploading.set(true)">Subir una imagen</button>
        }
        @if (face()) {
          <button type="button" class="quiet" (click)="faceless.emit()">
            Quitar la imagen y dejar el dibujo
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    .now {
      display: flex;
      align-items: center;
      gap: 1rem;

      app-portrait {
        flex: none;
        width: 5rem;
      }
    }

    .enamels {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;

      button {
        width: 1.9rem;
        min-height: 1.9rem;
        padding: 0;
        border-width: 2px;
        border-radius: 50%;

        &[aria-pressed='true'] {
          box-shadow: 0 0 0 4px var(--red);
        }
      }
    }

    .drawings {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(3.4rem, 1fr));
      gap: 0.5rem;
      max-height: min(20rem, 45dvh);
      padding: 0.4rem;
      overflow: auto;
      scrollbar-width: thin;

      button {
        width: 3.2rem;
        min-height: 3.2rem;
        padding: 0;
        overflow: visible;
        border: 0;
        border-radius: 50%;
        outline: 0;
        background: none;
        content-visibility: auto;

        &::after {
          display: none;
        }

        &[aria-pressed='true'] {
          box-shadow: 0 0 0 4px var(--red);
        }

        &:focus-visible {
          outline: 3px solid var(--blue);
          outline-offset: 2px;
        }
      }

      app-portrait {
        width: 100%;
        border-width: 2px;
      }
    }
  `,
})
export class EmblemChooser {
  readonly name = input.required<string>();
  readonly emblem = input.required<EmblemView>();
  /** The image that it has, instead of the drawing. */
  readonly face = input<string>();
  /** Without it, there are only drawings. */
  readonly save = input<(name: string, image: Blob) => Promise<void>>();
  readonly chosen = output<EmblemView>();
  readonly faceless = output();

  private readonly drawings = inject(Drawings);
  protected readonly isUploading = signal(false);
  protected readonly all = computed(() => this.drawings.names());
  protected readonly colours = ENAMELS;
  protected readonly names = ENAMEL_NAMES;
  protected readonly enamels = Object.keys(ENAMELS) as Enamel[];
}
