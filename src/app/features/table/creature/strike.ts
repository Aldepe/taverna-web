import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { BlowKind } from '../../../core/api/models';

/** How many points, and what for. Enter is a blow, which is what is written most. */
@Component({
  selector: 'app-strike',
  template: `
    <input
      #box
      type="text"
      inputmode="numeric"
      autocomplete="off"
      maxlength="4"
      placeholder="0"
      [attr.aria-label]="'Puntos para ' + who()"
      [value]="written()"
      (input)="written.set(box.value.replace(notANumber, '')); box.value = written()"
      (keydown.enter)="$event.preventDefault(); strike('HURT')"
    />
    <button type="button" class="hurt" [disabled]="!amount()" (click)="strike('HURT')">Daño</button>
    <button type="button" class="heal" [disabled]="!amount()" (click)="strike('HEAL')">
      Curar
    </button>
    @if (temporary()) {
      <button
        type="button"
        class="temporary"
        title="Puntos de golpe temporales, en lugar de los que tenga"
        [disabled]="written() === ''"
        (click)="strike('TEMPORARY')"
      >
        Temporales
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.4rem;
    }

    input {
      flex: 0 0 3.6rem;
      min-width: 0;
      padding: 0;
      border: 2px solid var(--line);
      border-radius: 2px;
      color: var(--ink);
      background: var(--field);
      font: 800 1.45rem/1 var(--title-font);
      font-variant-numeric: lining-nums;
      text-align: center;

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 0;
      }

      &::placeholder {
        color: var(--soft);
        opacity: 0.6;
      }
    }

    button {
      flex: 1 1 auto;
      min-height: 2.75rem;
      padding: 0 0.4rem;
      font-size: 1.05rem;
    }

    .hurt {
      background: linear-gradient(#b9291f, #8f1d15);
      text-shadow: 0 1px 2px #4a0c08;
    }

    .heal {
      background: linear-gradient(#34804a, #1f5a31);
      text-shadow: 0 1px 2px #0d3018;
    }

    .temporary {
      background: linear-gradient(#24499f, #173282);
    }
  `,
})
export class Strike {
  /** For whoever listens to the page. */
  readonly who = input.required<string>();
  readonly temporary = input(true);
  readonly struck = output<{ kind: BlowKind; amount: number }>();

  protected readonly notANumber = /\D/g;
  protected readonly written = signal('');
  protected readonly amount = computed(() => Number(this.written()));
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  /** Ready to write the number. */
  focus(): void {
    this.box().nativeElement.focus({ preventScroll: true });
  }

  protected strike(kind: BlowKind): void {
    if (this.amount() || (kind === 'TEMPORARY' && this.written())) {
      this.struck.emit({ kind, amount: this.amount() });
      // Also in the box: a quick hand can do all of it before the page has written down the number.
      this.box().nativeElement.value = '';
      this.written.set('');
    }
  }
}
