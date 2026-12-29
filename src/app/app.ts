import { Component, DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { Gold } from './shared/codex/gold';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Gold],
  template: `
    <app-gold />
    <router-outlet />
  `,
})
export class App {
  constructor() {
    const document = inject(DOCUMENT);
    // A screen reader does not notice that the page has changed unless the focus goes to its title.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        setTimeout(() => {
          // Somebody may be writing already, as in a page that they have just created.
          if (document.activeElement?.matches('input, textarea, [contenteditable]')) {
            return;
          }
          const title = document.querySelector<HTMLElement>('h1');
          title?.setAttribute('tabindex', '-1');
          title?.focus({ preventScroll: true });
        });
      });
  }
}
