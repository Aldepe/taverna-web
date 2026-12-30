import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitch } from '../../../core/layout/theme-switch';
import { Tools } from '../tools';

/** The usual header, a little lower. On the table there is none. */
@Component({
  selector: 'app-heading',
  imports: [RouterLink, ThemeSwitch],
  template: `
    <header>
      <a class="logo" routerLink="/">Taverna</a>
      <app-theme-switch />
    </header>
  `,
  styles: `
    @use '../small' as *;

    header {
      position: absolute;
      z-index: 1;
      inset: 0 0 auto var(--margin, 0rem);
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 4rem;
      padding: 0 1.4rem;
      border-bottom: 6px solid var(--gold);
      background: var(--stars), linear-gradient(#24499f, var(--lapis-deep));
      box-shadow:
        0 1.5px 0 var(--outline),
        inset 0 -1.5px 0 var(--outline);
      // The clear sky around the letters must not paint over the gold line.
      overflow: clip;
      transition:
        transform 0.6s cubic-bezier(0.6, 0, 0.3, 1),
        visibility 0.6s;

      @starting-style {
        transform: translateY(-110%);
      }
    }

    :focus-visible {
      outline-color: #ffe9a8;
    }

    // A clear bit of sky, so that no star gets in the way.
    .logo,
    app-theme-switch {
      border-radius: 8px;
      background: #1c3b8b;
      box-shadow: 0 0 12px 12px #1c3b8b;
    }

    .logo {
      color: #ffe9a8;
      font: 750 2rem/1.2 var(--title-font);
      text-decoration: none;
      text-shadow: 0 2px 0 #0f2464;
    }

    :host(.tilted) header {
      visibility: hidden;
      transform: translateY(-110%);
    }

    @include small {
      header {
        height: 3.4rem;
        padding: 0 0.9rem;
      }
    }
  `,
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class Heading {
  protected readonly tools = inject(Tools);
}
