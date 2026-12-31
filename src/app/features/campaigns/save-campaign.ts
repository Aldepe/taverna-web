import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { ReadyFileResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { Tome } from '../../shared/codex/tome';
import { sizeInWords } from '../../shared/size';
import { MovingCampaigns } from './moving';
import { contentsOf, Pace } from './pace';

/** The whole campaign in a file: its book goes back to the first page, closes, is tied and is sealed. */
@Component({
  selector: 'app-save-campaign',
  imports: [Tome],
  template: `
    <dialog #dialog class="stage" aria-labelledby="saving" (close)="pace.stop()">
      <div class="scene"><app-tome [name]="name()" [how]="how()" /></div>
      <div class="says">
        <h2 id="saving">{{ title() }}</h2>
        @if (problem()) {
          <p role="alert">{{ problem() }}</p>
          <div class="actions">
            <button type="button" (click)="save()">Volver a intentarlo</button>
            <button type="button" class="quiet" (click)="dialog.close()">Cerrar</button>
          </div>
        } @else if (saved(); as file) {
          <p>
            <strong>{{ file.name }}</strong>
          </p>
          <p>
            {{ size(file.bytes) }}, en tus descargas. Dentro van también tus secretos, así que
            guárdala tú.
          </p>
          <div class="actions">
            <button type="button" (click)="dialog.close()">Cerrar</button>
            <button type="button" class="quiet" (click)="moving.take(file)">
              Descargarla otra vez
            </button>
          </div>
        } @else {
          <p role="status">{{ words() }}</p>
        }
      </div>
    </dialog>
  `,
  styleUrl: './stage.scss',
})
export class SaveCampaign {
  readonly campaign = input.required<string>();
  readonly name = input.required<string>();

  protected readonly moving = inject(MovingCampaigns);
  protected readonly pace = new Pace();
  protected readonly size = sizeInWords;
  protected readonly how = signal('open');
  protected readonly title = signal('');
  protected readonly words = signal('');
  protected readonly saved = signal<ReadyFileResponse | undefined>(undefined);
  protected readonly problem = signal('');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.dialog().nativeElement.showModal();
    void this.save();
  }

  protected async save(): Promise<void> {
    const wait = this.pace.start();
    this.problem.set('');
    this.saved.set(undefined);
    this.title.set('Guardando la campaña');
    this.words.set('Pasando las páginas…');
    this.how.set('open');
    try {
      const asked = this.moving.save(this.campaign());
      // The page that says what is wrong is another one, and until then somebody has to be waiting for it.
      asked.catch(() => undefined);
      await wait(600);
      this.how.set('open turning');
      const file = await asked;
      for (const words of contentsOf(file.contents)) {
        this.words.set(words);
        await wait(750);
      }
      this.how.set('open turning shut');
      await wait(1000);
      this.how.set('open turning shut tied');
      await wait(850);
      this.how.set('open turning shut tied sealed');
      await wait(450);
      this.title.set('Está guardada');
      this.saved.set(file);
      this.moving.take(file);
    } catch (error) {
      if (!Pace.isOver(error)) {
        this.how.set('open');
        this.title.set('No se ha podido guardar');
        this.problem.set(explain(error));
      }
    }
  }
}
