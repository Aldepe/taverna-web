import { Component, inject, input } from '@angular/core';
import { Icon } from '../../../shared/codex/icon';
import { Tools } from '../tools';

let panels = 0;

/** What a tool needs, on a slip of paper next to it. */
@Component({
  selector: 'app-panel',
  imports: [Icon],
  template: `
    <section class="deed" [attr.aria-labelledby]="id">
      <header>
        <h2 [id]="id">{{ title() }}</h2>
        <button type="button" class="quiet" aria-label="Cerrar" (click)="tools.close()">
          <app-icon name="close" />
        </button>
      </header>
      <ng-content />
    </section>
  `,
  styles: `
    @use '../small' as *;

    :host {
      position: absolute;
      z-index: 1;
      top: calc(var(--top) + 0.7rem);
      left: calc(var(--left) + 0.7rem);
      display: flex;
      width: 18rem;
      max-height: calc(100dvh - var(--top) - var(--bottom) - 1.4rem);
      box-shadow: 0 8px 22px #0007;
      animation: unfold 0.35s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    section {
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
      width: 100%;
      padding: 0.8rem 1.1rem 1.1rem;
      overflow: auto;
      overscroll-behavior: contain;
      font-size: 1.15rem;
      line-height: 1.3;
    }

    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: -0.4rem;
    }

    h2 {
      font-size: 1.45rem;
    }

    .quiet {
      width: 2.75rem;
      margin-right: -0.7rem;
      color: var(--soft);
    }

    app-icon {
      width: 1.4rem;
    }

    @keyframes unfold {
      from {
        opacity: 0;
        transform: translateX(-1.2rem) rotate(-1.5deg);
      }
    }

    :host(.tilted) {
      top: calc(0.9rem + var(--over));
      left: calc(6.4rem + var(--margin, 0rem));
      max-height: calc(100dvh - 1.8rem - var(--over));
    }

    @include small {
      :host,
      :host(.tilted) {
        inset: auto 0.4rem calc(var(--bottom) + 0.2rem);
        width: auto;
        max-height: 46dvh;
        animation-name: slide;
      }

      @keyframes slide {
        from {
          opacity: 0;
          transform: translateY(1.5rem);
        }
      }
    }
  `,
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class Panel {
  protected readonly tools = inject(Tools);
  readonly title = input.required<string>();
  protected readonly id = `panel-${++panels}`;
}
