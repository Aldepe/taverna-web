import {
  Component,
  computed,
  ElementRef,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormValueControl, ValidationError } from '@angular/forms/signals';

let fields = 0;

/** A box to write in, with its label, its help and what is wrong with it. */
@Component({
  selector: 'app-text-field',
  template: `
    <label [for]="id">{{ label() }}</label>
    @if (hint()) {
      <p class="hint" [id]="id + '-hint'">{{ hint() }}</p>
    }
    <div class="box">
      @if (lines() > 1) {
        <textarea
          #control
          [id]="id"
          [rows]="lines()"
          [value]="value()"
          [attr.maxlength]="maxLength()"
          [attr.aria-invalid]="problem() ? true : null"
          [attr.aria-describedby]="describedBy()"
          (input)="value.set(control.value)"
          (blur)="touch.emit()"
        ></textarea>
      } @else {
        <input
          #control
          [id]="id"
          [type]="visible() ? 'text' : type()"
          [value]="value()"
          [readOnly]="readonly()"
          [required]="required()"
          [attr.autocomplete]="autocomplete()"
          [attr.maxlength]="maxLength()"
          [attr.aria-invalid]="problem() ? true : null"
          [attr.aria-describedby]="describedBy()"
          (input)="value.set(control.value)"
          (blur)="touch.emit()"
        />
        @if (type() === 'password') {
          <button
            type="button"
            class="quiet"
            [attr.aria-pressed]="visible()"
            (click)="visible.set(!visible())"
          >
            {{ visible() ? 'Ocultar' : 'Ver' }}<span class="spoken"> la contraseña</span>
          </button>
        }
      }
    </div>
    @if (problem(); as text) {
      <p class="problem" [id]="id + '-problem'">{{ text }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    label {
      display: block;
      font-weight: 700;
    }

    .hint {
      color: var(--soft);
      font-size: 1.1rem;
      line-height: 1.3;
    }

    .box {
      position: relative;
      margin-top: 0.2rem;
    }

    input,
    textarea {
      display: block;
      width: 100%;
      min-height: 3.1rem;
      padding: 0.5rem 0.85rem;
      border: 2px solid var(--line);
      border-radius: 2px;
      color: var(--ink);
      background: var(--field);
      font: 500 1.25rem/1.4 var(--text-font);
    }

    textarea {
      resize: vertical;
    }

    input[type='password'],
    input:has(+ button) {
      padding-right: 5.4rem;
    }

    input:read-only {
      color: var(--soft);
      background: none;
      border-style: dashed;
    }

    input:focus,
    textarea:focus {
      outline: 3px solid var(--blue);
      outline-offset: 0;
    }

    [aria-invalid] {
      border-color: var(--red);
    }

    button {
      position: absolute;
      inset: 2px 0.8rem 2px auto;
      min-height: 0;
    }

    .problem {
      margin-top: 0.25rem;
      color: var(--red);
      font-weight: 700;
      line-height: 1.3;
    }
  `,
})
export class TextField implements FormValueControl<string> {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly type = input<'text' | 'email' | 'password'>('text');
  readonly autocomplete = input('off');
  readonly lines = input(1);

  // The form fills in these ones.
  readonly value = model('');
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly touched = input(false);
  readonly readonly = input(false);
  readonly required = input(false);
  readonly maxLength = input<number | undefined>(undefined);
  readonly touch = output();

  protected readonly id = `field-${++fields}`;
  protected readonly visible = signal(false);
  /** Nobody is told off for what they have not finished writing. */
  protected readonly problem = computed(() =>
    this.touched() ? this.errors()[0]?.message : undefined,
  );
  protected readonly describedBy = computed(
    () =>
      [this.hint() && `${this.id}-hint`, this.problem() && `${this.id}-problem`]
        .filter(Boolean)
        .join(' ') || null,
  );

  private readonly control =
    viewChild.required<ElementRef<HTMLInputElement | HTMLTextAreaElement>>('control');

  focus(options?: FocusOptions): void {
    this.control().nativeElement.focus(options);
  }
}
