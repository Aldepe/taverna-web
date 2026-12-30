import { Component, effect, inject, signal, viewChild } from '@angular/core';
import { Rolling } from '../../core/dice/rolling';
import { Dialog } from '../dialog/dialog';

/** Whoever has dice on their own table rolls them, and only writes down what has come out. */
@Component({
  selector: 'app-by-hand',
  imports: [Dialog],
  template: `
    <app-dialog #dialog [title]="rolling.question()?.what ?? ''" (closed)="cancel()">
      <ng-template>
        <form (submit)="$event.preventDefault(); answer()">
          <p>Tira tus dados y escribe lo que sale, sin sumar nada más.</p>
          @for (part of rolling.question()?.parts; track $index) {
            <label>
              <span>{{ part.dice }} {{ part.type }}</span>
              <input
                #box
                class="plain"
                inputmode="numeric"
                autocomplete="off"
                maxlength="4"
                [attr.data-first]="$first ? '' : null"
                (input)="write($index, box.value)"
              />
            </label>
          }
          <button type="submit" [disabled]="!isWhole()">Apuntarlo</button>
        </form>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      font-size: 1.3rem;
      font-weight: 700;
    }

    .plain {
      width: 6rem;
      font: 800 1.7rem/1.2 var(--title-font);
      text-align: center;
    }
  `,
})
export class ByHand {
  protected readonly rolling = inject(Rolling);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly numbers = signal<readonly number[]>([]);

  constructor() {
    effect(() => {
      if (this.rolling.question()) {
        this.numbers.set([]);
        this.dialog().open();
      }
    });
  }

  protected write(place: number, text: string): void {
    const number = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
    this.numbers.update((all) => {
      const next = [...all];
      next[place] = number;
      return next;
    });
  }

  protected isWhole(): boolean {
    const parts = this.rolling.question()?.parts ?? [];
    return parts.every((_, i) => Number.isFinite(this.numbers()[i]));
  }

  protected answer(): void {
    const answered = this.rolling.question();
    if (answered && this.isWhole()) {
      answered.answer([...this.numbers()]);
      this.dialog().close();
    }
  }

  /** Closing it is not rolling. If it has already been answered, nobody is listening any more. */
  protected cancel(): void {
    this.rolling.question()?.answer();
  }
}
