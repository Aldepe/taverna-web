import { Component, inject, output } from '@angular/core';
import { ThemeSwitch } from '../../../core/layout/theme-switch';
import { Combat } from '../combat/combat';
import { Tools } from '../tools';
import { Icon } from '../../../shared/codex/icon';

/** From where one looks at the map, which only changes on this screen. */
@Component({
  selector: 'app-view-rail',
  imports: [Icon, ThemeSwitch],
  template: `
    <div class="zoom" role="group" aria-label="Acercar y alejar">
      <button type="button" aria-label="Acercar" title="Acercar (+)" (click)="zoomed.emit(true)">
        <app-icon name="nearer" />
      </button>
      <button type="button" aria-label="Alejar" title="Alejar (−)" (click)="zoomed.emit(false)">
        <app-icon name="farther" />
      </button>
    </div>
    <button type="button" aria-label="Ver todo el mapa" title="Ver todo (0)" (click)="all.emit()">
      <app-icon name="whole" />
    </button>
    <button type="button" class="look" (click)="tools.tilt()">
      <app-icon [name]="tools.tilted() ? 'page' : 'model'" />
      <span class="spoken">Ver como </span>{{ tools.tilted() ? 'Página' : 'Maqueta' }}
    </button>
    @if (tools.tilted() || combat.on()) {
      <app-theme-switch />
    }
  `,
  styles: `
    @use '../small' as *;

    :host {
      position: absolute;
      z-index: 2;
      right: 1.1rem;
      bottom: calc(var(--bottom) - 0.7rem);
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 4.4rem;
      padding: 0.2rem 0;
      border: 3px solid var(--gold);
      border-radius: 4px;
      outline: 1.5px solid var(--outline);
      background: linear-gradient(#24499ff2, #132c78f2);
      box-shadow: 0 4px 12px #0006;
    }

    .zoom {
      display: contents;
    }

    button {
      width: 100%;
      min-height: 2.75rem;
      padding: 0;
      border: 0;
      outline: 0;
      color: #f6dc9a;
      background: none;

      &::after {
        display: none;
      }

      &:hover {
        color: #fff8e2;
      }

      &:focus-visible {
        outline: 3px solid #ffe9a8;
        outline-offset: -3px;
      }
    }

    app-icon {
      width: 1.5rem;
    }

    .look {
      flex-direction: column;
      margin-top: 0.2rem;
      padding: 0.3rem 0 0.35rem;
      border-top: 1.5px solid #e8bb4c88;
      border-radius: 0;
      font-size: 0.95rem;
      line-height: 1.1;
    }

    :host(.tilted) {
      right: 0.9rem;
      bottom: 0.9rem;
    }

    @include small {
      :host,
      :host(.tilted) {
        right: calc(var(--right) + 0.35rem);
        bottom: calc(var(--bottom) + 0.35rem);
        flex-direction: row;
        width: auto;
        padding: 0;
        border-width: 2px;
      }

      button {
        width: 3rem;
      }

      .look {
        width: 4.2rem;
        margin: 0;
        padding: 0.15rem 0;
        border-top: 0;
        border-left: 1.5px solid #e8bb4c88;
      }

      .zoom {
        display: none;
      }

      // They need the same place, and only for a moment.
      :host(.busy) {
        display: none;
      }
    }
  `,
  host: {
    '[class.tilted]': 'tools.tilted()',
    '[class.busy]': '!!tools.panel() || !!tools.chosen()',
  },
})
export class ViewRail {
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  /** Nearer or farther. */
  readonly zoomed = output<boolean>();
  readonly all = output();
}
