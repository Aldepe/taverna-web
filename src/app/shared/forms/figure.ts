import { Component, computed, input, output } from '@angular/core';

/** A number that can be written over. What is not a number, or is out of place, changes nothing. */
@Component({
  selector: 'app-figure',
  template: `
    <input
      #box
      autocomplete="off"
      [attr.inputmode]="least() < 0 ? 'text' : 'numeric'"
      [attr.aria-label]="label()"
      [attr.size]="wide()"
      [attr.maxlength]="wide() + 1"
      [placeholder]="hint()"
      [value]="shown()"
      (change)="write(box)"
      (keydown.enter)="$event.preventDefault(); box.blur()"
      (focus)="box.select()"
    />
  `,
  styles: `
    :host {
      display: inline-block;
    }

    input {
      width: calc(var(--wide) * 1ch + 0.6em);
      min-width: 0;
      padding: 0 0.1em;
      border: 0;
      border-bottom: 1.5px dashed color-mix(in srgb, currentColor 45%, transparent);
      border-radius: 0;
      outline: 0;
      color: inherit;
      background: none;
      font: inherit;
      font-variant-numeric: lining-nums;
      text-align: center;

      &::placeholder {
        color: var(--soft);
        opacity: 1;
      }

      &:hover {
        border-bottom-color: var(--gold);
      }

      &:focus {
        border-bottom: 1.5px solid var(--blue);
        background: var(--field);
      }
    }
  `,
  host: { '[style.--wide]': 'wide()' },
})
export class Figure {
  readonly value = input.required<number | undefined>();
  readonly label = input.required<string>();
  readonly least = input(0);
  readonly most = input(99);
  /** With its sign always, as what is added to a die. */
  readonly signed = input(false);
  /** What there is when nobody has written anything. Without it, there has to be a number. */
  readonly hint = input('');
  readonly changed = output<number | undefined>();

  protected readonly wide = computed(
    () => Math.max(`${this.most()}`.length, `${this.least()}`.length) + Number(this.signed()),
  );
  protected readonly shown = computed(() => this.asText(this.value()));

  private asText(value?: number): string {
    if (value === undefined) {
      return '';
    }
    const sign = value < 0 ? '−' : this.signed() ? '+' : '';
    return `${sign}${Math.abs(value)}`;
  }

  protected write(box: HTMLInputElement): void {
    const written = box.value.trim().replace('−', '-');
    const value = Number(written);
    const isOne = /^[+-]?\d+$/.test(written) && value >= this.least() && value <= this.most();
    if (isOne) {
      box.value = this.asText(value);
      this.changed.emit(value);
    } else if (!written && this.hint()) {
      this.changed.emit(undefined);
    } else {
      box.value = this.shown();
    }
  }
}
