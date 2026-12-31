import { Component, inject, input, output } from '@angular/core';
import { Icon } from '../../../shared/codex/icon';
import { World } from '../world';

let slips = 0;

/** What a tool needs, on a slip of paper over the map. */
@Component({
  selector: 'app-slip',
  imports: [Icon],
  template: `
    <section class="deed" [attr.aria-labelledby]="id">
      <header>
        <h2 [id]="id">{{ title() }}</h2>
        <button type="button" class="quiet" aria-label="Cerrar" (click)="close()">
          <app-icon name="close" />
        </button>
      </header>
      <ng-content />
    </section>
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 3;
      right: 1.1rem;
      bottom: 5.6rem;
      display: flex;
      width: 20rem;
      max-height: calc(100dvh - 11rem);
      box-shadow: 0 8px 22px #0007;
      animation: rise 0.35s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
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

    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(1.2rem) rotate(1deg);
      }
    }

    @media (max-width: 54rem) {
      :host {
        right: 0.5rem;
        left: 0.5rem;
        width: auto;
        max-height: 52dvh;
      }
    }
  `,
})
export class Slip {
  private readonly world = inject(World);
  readonly title = input.required<string>();
  readonly closed = output();
  protected readonly id = `slip-${++slips}`;

  protected close(): void {
    this.world.close();
    this.closed.emit();
  }
}
