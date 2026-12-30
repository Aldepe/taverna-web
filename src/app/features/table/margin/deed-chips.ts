import { Component, input, output } from '@angular/core';
import { Deed } from '../../../core/catalogue/deeds';

/** The numbers of something that a monster can do. Each one of them is a button that rolls it. */
@Component({
  selector: 'app-deed-chips',
  template: `
    @let it = deed();
    <ul [attr.aria-label]="name() + ', en números'">
      @if (it.hit) {
        <li>
          <button
            type="button"
            class="hit"
            [attr.aria-label]="'Atacar con ' + name() + ', ' + it.hit"
            (click)="attacked.emit()"
          >
            {{ it.hit }}
          </button>
        </li>
      }
      @if (it.save; as save) {
        <li>
          <button type="button" class="dc" title="Pedir que lo resistan" (click)="resisted.emit()">
            CD {{ save.dc }} {{ save.ability.slice(0, 3) }}
          </button>
        </li>
      }
      @for (harm of it.damage; track $index) {
        <li>
          <button
            type="button"
            class="hurt"
            [attr.aria-label]="
              harm.average + (harm.dice ? ' ' + harm.dice : '') + ', daño de ' + name()
            "
            (click)="hurt.emit()"
          >
            {{ harm.average }}
            @if (harm.dice) {
              <i>{{ harm.dice }}</i>
            }
          </button>
          {{ harm.type }}
        </li>
      }
      @if (it.reach) {
        <li>{{ it.reach }}</li>
      }
    </ul>
  `,
  styles: `
    @use '../../../shared/hero/hero' as *;

    ul {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.25rem 0.6rem;
      margin: 0.2rem 0 0;
      padding: 0;
      color: var(--soft);
      font-size: 1.05rem;
      list-style: none;
    }

    button {
      @include bare;

      gap: 0.35rem;
      padding: 0.05rem 0.55rem 0.1rem;
      border-radius: 4px;
      color: #fff8e2;
      font: 750 1.2rem/1.3 var(--title-font);
      font-variant-numeric: lining-nums;

      &:not(:disabled):hover {
        filter: brightness(1.3);
      }
    }

    .hit,
    .hit:not(:disabled):hover {
      background: #1e3f90;
    }

    .dc,
    .dc:not(:disabled):hover {
      background: #5a2b74;
    }

    .hurt,
    .hurt:not(:disabled):hover {
      background: #a01f18;
    }

    i {
      font: 600 0.95rem/1 var(--text-font);
    }
  `,
})
export class DeedChips {
  readonly name = input.required<string>();
  readonly deed = input.required<Deed>();
  readonly attacked = output();
  readonly resisted = output();
  readonly hurt = output();
}
