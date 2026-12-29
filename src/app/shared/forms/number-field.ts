import { Component, ElementRef, input, model, output, viewChild } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

let fields = 0;

/** A number with a button at each side, for whoever has no keyboard or only wants a little more. */
@Component({
  selector: 'app-number-field',
  template: `
    <label [for]="id">{{ label() }}</label>
    <div class="box">
      <button type="button" [attr.aria-label]="'Menos ' + label()" (click)="add(-step())">−</button>
      <input
        #control
        type="number"
        step="any"
        inputmode="decimal"
        [id]="id"
        [min]="least()"
        [max]="most()"
        [value]="shown()"
        (change)="read()"
        (blur)="touch.emit()"
      />
      <button type="button" [attr.aria-label]="'Más ' + label()" (click)="add(step())">+</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    label {
      font-weight: 700;
      line-height: 1.25;
    }

    .box {
      display: flex;
      flex: none;
      width: var(--box, auto);
      margin-top: 0.15rem;
      border: 2px solid var(--line);
      border-radius: 2px;
      background: var(--field);
    }

    input {
      flex: 1;
      min-width: 0;
      min-height: 2.6rem;
      padding: 0;
      border: 0;
      color: var(--ink);
      background: none;
      font: 600 1.2rem/1.2 var(--text-font);
      text-align: center;
      appearance: textfield;

      &::-webkit-inner-spin-button {
        appearance: none;
      }
    }

    button {
      flex: 0 0 2.75rem;
      min-height: 2.6rem;
      padding: 0;
      border: 0;
      outline: 0;
      color: var(--blue);
      background: none;
      font-size: 1.5rem;
      text-shadow: none;

      &::after {
        display: none;
      }
    }

    :focus-visible {
      outline: 3px solid var(--blue);
      outline-offset: 0;
    }
  `,
})
export class NumberField implements FormValueControl<number> {
  readonly label = input.required<string>();
  readonly least = input(-Infinity);
  readonly most = input(Infinity);
  readonly step = input(1);
  readonly value = model(0);
  readonly touch = output();

  protected readonly id = `number-${++fields}`;
  private readonly control = viewChild.required<ElementRef<HTMLInputElement>>('control');

  protected shown(): string {
    return String(Math.round(this.value() * 100) / 100);
  }

  protected add(some: number): void {
    this.set(this.value() + some);
  }

  /** What is not a number changes nothing. */
  protected read(): void {
    const { nativeElement } = this.control();
    this.set(
      Number.isNaN(nativeElement.valueAsNumber) ? this.value() : nativeElement.valueAsNumber,
    );
    nativeElement.value = this.shown();
  }

  private set(value: number): void {
    this.value.set(Math.min(this.most(), Math.max(this.least(), value)));
  }
}
