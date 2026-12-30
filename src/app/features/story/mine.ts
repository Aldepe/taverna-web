import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { classesOf } from '../../core/heroes/words';
import { Story } from '../../core/story/story';
import { Portrait } from '../../shared/codex/portrait';

/** Whoever this person plays with. In the index it goes before everything else, because it is what they look for most. */
@Component({
  selector: 'app-mine',
  imports: [Portrait, RouterLink, RouterLinkActive],
  template: `
    @if (heroes.ready() && (heroes.mine().length || !story.dm())) {
      <ul aria-label="Tus personajes">
        @for (hero of heroes.mine(); track hero.id) {
          @let creature = characters.of(hero.id);
          <li>
            <a
              [routerLink]="[...home, 'personaje', hero.id]"
              routerLinkActive="open"
              ariaCurrentWhenActive="page"
            >
              <app-portrait [of]="creature!" />
              <span>
                <b>{{ creature?.name }}</b>
                <small>{{ classesOf(hero.classes) }}</small>
              </span>
            </a>
          </li>
        } @empty {
          <li>
            <a
              [routerLink]="[...home, 'personaje-nuevo']"
              routerLinkActive="open"
              ariaCurrentWhenActive="page"
            >
              <i></i>
              <span>
                <b>Tu personaje</b>
                <small>Todavía no lo has creado</small>
              </span>
            </a>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host(:empty) {
      display: none;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    a {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      margin-left: -1.4rem;
      padding: 0.35rem 1.4rem 0.4rem;
      color: var(--ink);
      line-height: 1.1;
      text-decoration: none;

      &:hover b {
        text-decoration: underline;
        text-underline-offset: 0.15em;
      }
    }

    app-portrait,
    i {
      flex: none;
      width: 2.4rem;
      aspect-ratio: 1;
    }

    app-portrait {
      border-width: 2.5px;
    }

    i {
      border: 2px dashed currentColor;
      border-radius: 50%;
    }

    b,
    small {
      display: block;
    }

    small {
      color: var(--soft);
      font-size: 1rem;
      font-weight: 500;
    }

    // A ribbon, as over the page that is open.
    .open {
      color: #fff8e2;
      background: linear-gradient(90deg, #a01f18, #b8291f);
      clip-path: polygon(0 0, 100% 0, calc(100% - 0.7rem) 50%, 100% 100%, 0 100%);

      small {
        color: inherit;
      }
    }
  `,
})
export class Mine {
  protected readonly story = inject(Story);
  protected readonly heroes = inject(Heroes);
  protected readonly characters = inject(Characters);
  protected readonly classesOf = classesOf;
  protected readonly home = ['/campanas', this.story.campaign];
}
