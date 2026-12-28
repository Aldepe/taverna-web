import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <header>Taverna</header>
    <main><router-outlet /></main>
  `,
  styles: `
    header,
    main {
      max-width: 60rem;
      margin-inline: auto;
      padding: 1rem;
    }

    header {
      font-weight: 700;
    }
  `,
})
export class App {}
