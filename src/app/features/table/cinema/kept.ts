import { Component, inject } from '@angular/core';
import { KINDS } from '../../../core/story/kinds';
import { Icon } from '../../../shared/codex/icon';
import { Showing } from './showing';

/** What has been held up during the scene, in a corner, to look at it again. */
@Component({
  selector: 'app-kept',
  imports: [Icon],
  template: `
    @for (each of showing.kept(); track each.it.piece ?? each.it.page) {
      <li>
        <button type="button" (click)="showing.hold(each.it)">
          <app-icon [name]="each.kind === 'picture' ? 'picture' : kinds[each.kind].icon" />
          {{ each.name || 'Una imagen' }}
        </button>
      </li>
    }
  `,
  styles: `
    :host {
      position: absolute;
      top: 2.1rem;
      right: 2.2rem;
      display: grid;
      justify-items: end;
      gap: 0.5rem;
      max-height: 40cqh;
      padding: 2px;
      overflow: auto;
      list-style: none;
      scrollbar-width: none;
    }

    button {
      gap: 0.5rem;
      min-height: 2.5rem;
      padding: 0 0.9rem;
      border: 2px solid #1f1a14;
      outline: 0;
      color: #33220f;
      background: #f0dba6;
      font-size: 1.15rem;
      text-shadow: none;
      animation: appear 0.6s 0.4s both;

      &:focus-visible {
        outline: 3px solid #ffe9a8;
        outline-offset: -1px;
      }
    }

    app-icon {
      width: 1.3rem;
    }

    @container (max-width: 44rem) {
      :host {
        top: 6.2rem;
        right: 1.7rem;
      }
    }

    @container (max-height: 32rem) {
      :host {
        top: 4.6rem;
      }
    }

    @keyframes appear {
      from {
        opacity: 0;
      }
    }
  `,
  host: { role: 'list', 'aria-label': 'Lo que se ha enseñado' },
})
export class Kept {
  protected readonly showing = inject(Showing);
  protected readonly kinds = KINDS;
}
