import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  contentChild,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';

let dialogs = 0;

/**
 * A sheet over the page. The browser keeps the focus inside and closes it with Escape. What it shows goes in an
 * ng-template, so that it is new each time it opens. If something in it says data-first, it gets the focus.
 */
@Component({
  selector: 'app-dialog',
  imports: [NgTemplateOutlet],
  template: `
    <dialog #dialog class="deed" [attr.aria-labelledby]="id" (close)="hasClosed()">
      <h2 [id]="id">{{ title() }}</h2>
      @if (isOpen()) {
        <ng-container [ngTemplateOutlet]="content()" />
      }
    </dialog>
  `,
  styles: `
    :host {
      display: contents;
    }

    dialog {
      width: min(var(--dialog, 34rem), calc(100vw - 2rem));
      max-height: calc(100dvh - 2rem);
      color: inherit;
      overflow: auto;
    }

    dialog[open] {
      display: grid;
      gap: 0.9rem;
      animation: unroll 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    dialog::backdrop {
      background: #0b0a10a6;
      animation: darken 0.3s;
    }

    @keyframes unroll {
      from {
        opacity: 0;
        clip-path: inset(0 0 100% 0);
        transform: translateY(-1.5rem);
      }

      to {
        clip-path: inset(0);
      }
    }

    @keyframes darken {
      from {
        opacity: 0;
      }
    }
  `,
})
export class Dialog {
  readonly title = input.required<string>();
  /** It does not matter how: with a button, with Escape or because there is nothing left to do in it. */
  readonly closed = output();

  protected readonly id = `dialog-${++dialogs}`;
  protected readonly isOpen = signal(false);
  protected readonly content = contentChild.required<TemplateRef<unknown>>(TemplateRef);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.isOpen.set(true);
    const { nativeElement } = this.dialog();
    nativeElement.showModal();
    // What is inside is new, and the browser has already looked for something to give the focus to.
    afterNextRender(() => nativeElement.querySelector<HTMLElement>('[data-first]')?.focus(), {
      injector: this.injector,
    });
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected hasClosed(): void {
    this.isOpen.set(false);
    this.closed.emit();
  }
}
