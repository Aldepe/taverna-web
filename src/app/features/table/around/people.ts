import { Component, inject } from '@angular/core';
import { Shield } from '../../../shared/codex/shield';
import { Table } from '../table';
import { Tools } from '../tools';

/** Who is in the campaign, and who has it open now. */
@Component({
  selector: 'app-people',
  imports: [Shield],
  template: `
    <ul aria-label="En la campaña">
      @for (person of table.people(); track person.account) {
        <li
          [class.away]="!person.here"
          [title]="person.name + (person.here ? ', en la mesa' : ', sin conexión')"
        >
          <app-shield [name]="person.name" [seed]="person.account" />
          <span class="name">{{ person.name }}</span>
          <span class="spoken">
            {{ person.dm ? ', dirige la campaña,' : ',' }}
            {{ person.here ? 'está en la mesa' : 'sin conexión' }}
          </span>
        </li>
      }
    </ul>
  `,
  styles: `
    @use '../small' as *;

    :host {
      position: absolute;
      z-index: 2;
      top: var(--top);
      right: 1.1rem;
      max-height: calc(100dvh - var(--top) - 15.2rem);
      padding-bottom: 1rem;
      overflow: hidden auto;
      scrollbar-width: none;
      // If there are more, it is seen that the list goes on.
      mask-image: linear-gradient(#000 calc(100% - 1.2rem), transparent);
    }

    ul {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      position: relative;
      width: 4.4rem;
      text-align: center;
      animation: arrive 0.5s backwards;
      transition: opacity 0.6s;

      &::after {
        content: '';
        position: absolute;
        top: 1.95rem;
        right: 0.75rem;
        width: 0.85rem;
        height: 0.85rem;
        border: 2px solid var(--outline);
        border-radius: 50%;
        background: #58b368;
        transition: background 0.4s;
      }
    }

    app-shield {
      width: 2.4rem;
      margin: 0 auto 0.15rem;
      filter: drop-shadow(0 2px 3px #0006);
      transition: filter 0.6s;
    }

    .name {
      display: block;
      overflow: hidden;
      font-size: 1rem;
      font-weight: 700;
      line-height: 1.15;
      text-overflow: ellipsis;
    }

    .away {
      &::after {
        background: #9a938a;
      }

      app-shield {
        filter: grayscale(0.85) opacity(0.6);
      }

      .name {
        color: var(--soft);
      }
    }

    :host(.tilted) {
      top: 0.9rem;
      right: 0.3rem;
      max-height: calc(100dvh - 18.5rem);
      color: #fff3d2;
      text-shadow:
        0 1px 3px #000,
        0 0 6px #000;

      .away .name {
        color: #d8cbb0;
      }
    }

    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateY(-0.6rem);
      }
    }

    // In a low window there is only room for the shields. The name comes out over them.
    @media (max-height: 47rem) {
      ul {
        gap: 0.5rem;
      }

      .name {
        display: none;
      }
    }

    @include small {
      :host,
      :host(.tilted) {
        position: static;
        flex: none;
        max-width: 48%;
        max-height: none;
        padding: 0;
        overflow: auto hidden;
        mask-image: none;
      }

      ul {
        display: flex;
        gap: 0.25rem;
      }

      li {
        width: 2.2rem;
        flex: none;

        &::after {
          top: 1.55rem;
          right: 0;
          width: 0.7rem;
          height: 0.7rem;
        }
      }

      app-shield {
        width: 1.95rem;
      }

      .name {
        position: absolute;
        width: 1px;
        height: 1px;
        clip-path: inset(50%);
      }
    }
  `,
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class People {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
}
