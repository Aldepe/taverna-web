import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';

/** How long somebody has to stop before it is saved, in milliseconds. */
const PAUSE = 700;

/**
 * A line that can be written over, and until then it looks like any other text. It has as many lines as it needs, but
 * it is only one. It is saved by itself after a pause, and when somebody goes away.
 */
@Component({
  selector: 'app-line',
  template: `
    <textarea
      #box
      rows="1"
      [value]="shown()"
      [placeholder]="hint()"
      [attr.aria-label]="label()"
      [attr.maxlength]="most()"
      (input)="write(box.value)"
      (keydown.enter)="$event.preventDefault(); box.blur()"
      (blur)="finish()"
    ></textarea>
    <!-- The same text decides how tall the box is. What goes after it has no width, and gives a line to an empty one. -->
    <span aria-hidden="true">{{ shown() || hint() }}&#8203;</span>
  `,
  styles: `
    :host {
      display: inline-grid;
      max-width: calc(100% + 0.3em);
      margin-inline: -0.15em;
      vertical-align: top;
    }

    textarea,
    span {
      grid-area: 1 / 1;
      min-width: 0;
      margin: 0;
      // The tails of the letters need some room below.
      padding: 0 0.15em 0.12em;
      border: 0;
      font: inherit;
      letter-spacing: inherit;
      text-align: inherit;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    textarea {
      width: 100%;
      height: 100%;
      overflow: hidden;
      border-radius: 2px;
      color: inherit;
      background: none;
      resize: none;
      box-shadow: 0 1.5px 0 transparent;
      transition:
        background 0.2s,
        box-shadow 0.2s;

      &::placeholder {
        color: var(--hint, var(--soft));
        opacity: 1;
      }

      &:hover {
        box-shadow: 0 1.5px 0 var(--gold);
      }

      &:focus {
        outline: 0;
        background: var(--field);
        box-shadow: 0 2px 0 var(--blue);
      }
    }

    span {
      visibility: hidden;
    }
  `,
})
export class Line {
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly most = input(200);
  readonly save = input.required<(text: string) => void>();
  /** What is left when somebody deletes everything, if it cannot be empty. */
  readonly needed = input(false);

  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');
  protected readonly shown = linkedSignal(() => this.value());
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.finish());
  }

  /** Ready to write something else in its place. */
  begin(): void {
    const box = this.box().nativeElement;
    box.focus();
    box.select();
  }

  protected write(text: string): void {
    this.shown.set(text.replace(/\n/g, ' '));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.send(), PAUSE);
  }

  protected finish(): void {
    if (this.needed() && !this.shown().trim()) {
      this.shown.set(this.value());
      this.box().nativeElement.value = this.value();
    }
    this.send();
  }

  private send(): void {
    clearTimeout(this.timer);
    const text = this.shown().trim();
    if (text !== this.value().trim() && (text || !this.needed())) {
      this.save()(text);
    }
  }
}
