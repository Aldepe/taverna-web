import { DOCUMENT, inject } from '@angular/core';
import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

/** The order of the pages in the codex. Going to an earlier one turns the page back. */
const ORDER = [
  'entrar',
  'contrasena',
  'unirse',
  'cuenta-nueva',
  'campanas',
  'campanas/:id',
  'campanas/:id/mesa',
  'cuenta',
];

/** Tells the styles in which direction the page turns. */
export function turnThePage({ transition, from, to }: ViewTransitionInfo): void {
  const root = inject(DOCUMENT).documentElement;
  root.dataset['turn'] = placeOf(to) < placeOf(from) ? 'back' : 'forward';
  const done = () => delete root.dataset['turn'];
  transition.finished.then(done, done);
}

function placeOf(route: ActivatedRouteSnapshot): number {
  let last = route;
  while (last.firstChild) {
    last = last.firstChild;
  }
  return ORDER.indexOf(last.routeConfig?.path ?? '');
}
