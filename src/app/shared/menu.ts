import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  contentChild,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { Icon, IconName } from './codex/icon';

let menus = 0;

/** What cuts whatever goes out of it. */
function scroller(it: HTMLElement): HTMLElement {
  const { parentElement: around } = it;
  return !around || getComputedStyle(around).overflowY !== 'visible'
    ? (around ?? it)
    : scroller(around);
}

/** A button with something under it. It closes when somebody goes to another place, or with Escape. */
@Component({
  selector: 'app-menu',
  imports: [NgTemplateOutlet, Icon],
  template: `
    <button
      #button
      type="button"
      class="quiet"
      [attr.aria-label]="label()"
      [title]="label()"
      [attr.aria-expanded]="isOpen()"
      [attr.aria-controls]="isOpen() ? id : null"
      (click)="toggle()"
    >
      <app-icon [name]="icon()" />
    </button>
    @if (isOpen()) {
      <div #slip class="slip" [id]="id" [class.right]="goesRight()">
        <ng-container [ngTemplateOutlet]="content()" [ngTemplateOutletContext]="{ close: close }" />
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }

    .quiet {
      width: 2.4rem;
      min-height: 2.4rem;
      margin: 0;
      padding: 0.45rem;
      color: var(--soft);

      &:hover,
      &[aria-expanded='true'] {
        color: var(--red);
      }
    }

    app-icon {
      width: 100%;
    }

    .slip {
      position: absolute;
      z-index: 6;
      top: calc(100% + 0.2rem);
      right: 0;
      display: grid;
      width: max-content;
      min-width: 12rem;
      max-width: 19rem;
      padding: 0.35rem;
      border: 2px solid var(--line);
      color: var(--ink);
      background: var(--field);
      box-shadow:
        inset 0 0 0 3px var(--field),
        inset 0 0 0 4.5px var(--gold),
        0 6px 18px #0007;
      font: 500 1.15rem/1.3 var(--text-font);
      scroll-margin: 1rem;
      animation: slip 0.2s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    .right {
      right: auto;
      left: 0;
    }

    @keyframes slip {
      from {
        opacity: 0;
        transform: translateY(-0.5rem);
      }
    }
  `,
  host: {
    '(document:pointerdown)': 'leave($event)',
    '(focusout)': 'leave($event)',
    '(keydown.escape)': 'escape($event)',
  },
})
export class Menu {
  readonly label = input.required<string>();
  readonly icon = input<IconName>('more');

  protected readonly id = `menu-${++menus}`;
  protected readonly isOpen = signal(false);
  protected readonly goesRight = signal(false);
  protected readonly content = contentChild.required<TemplateRef<unknown>>(TemplateRef);
  private readonly button = viewChild.required<ElementRef<HTMLElement>>('button');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly slip = viewChild<ElementRef<HTMLElement>>('slip');

  constructor() {
    // At the end of a list that scrolls, it would be left outside.
    effect(() =>
      this.slip()?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
  }

  /** It opens towards where there is more room, which may be only a part of the screen. */
  protected toggle(): void {
    const [button, around] = [this.host, scroller(this.host)].map((it) =>
      it.getBoundingClientRect(),
    );
    this.goesRight.set(around.right - button.right > button.left - around.left);
    this.isOpen.update((open) => !open);
  }

  readonly close = () => {
    this.isOpen.set(false);
    this.button().nativeElement.focus();
  };

  /** Something else has the finger or the focus now. */
  protected leave(event: PointerEvent | FocusEvent): void {
    const next = event instanceof FocusEvent ? event.relatedTarget : event.target;
    if (this.isOpen() && next && !this.host.contains(next as Node)) {
      this.isOpen.set(false);
    }
  }

  protected escape(event: Event): void {
    if (this.isOpen()) {
      event.stopPropagation();
      this.close();
    }
  }
}
