import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Wax } from '../../shared/codex/wax';
import { Troubles } from './troubles';

/** A seal that is always in sight of whoever looks after Taverna: green, or red when something needs them. */
@Component({
  selector: 'app-care-seal',
  imports: [RouterLink, Wax],
  template: `
    @if (troubles.now(); as now) {
      <a routerLink="/estado" [attr.aria-label]="words()" [title]="words()">
        <app-wax [sign]="now.length ? 'bad' : 'good'" [class.calls]="now.length" />
      </a>
    }
  `,
  styles: `
    a {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
    }

    app-wax {
      width: 2.1rem;
      transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1);
    }

    a:hover app-wax {
      transform: rotate(-9deg) scale(1.1);
    }

    .calls {
      animation: call 2.4s infinite;
    }

    @keyframes call {
      0%,
      70%,
      100% {
        transform: none;
      }

      76% {
        transform: scale(1.18) rotate(-7deg);
      }

      84% {
        transform: scale(1.12) rotate(6deg);
      }
    }
  `,
})
export class CareSeal {
  protected readonly troubles = inject(Troubles);
  protected readonly words = computed(() =>
    this.troubles.now()?.length ? 'Taverna necesita que la mires' : 'Cómo va Taverna: todo bien',
  );
}
