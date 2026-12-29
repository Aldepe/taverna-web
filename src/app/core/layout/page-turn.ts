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
const CAMPAIGN = 'campanas/:id';
const TABLE = 'campanas/:id/mesa';

/** Tells the styles in which direction the page turns. Inside a campaign it is quick, because that happens all the time. */
export function turnThePage({ transition, from, to }: ViewTransitionInfo): void {
  const root = inject(DOCUMENT).documentElement;
  const [here, there] = [addressOf(from), addressOf(to)];
  const isInside = [here, there].every((each) => each.startsWith(CAMPAIGN) && each !== TABLE);
  const isBack = placeOf(there) < placeOf(here);
  root.dataset['turn'] = isInside ? 'inside' : isBack ? 'back' : 'forward';
  const done = () => delete root.dataset['turn'];
  transition.finished.then(done, done);
}

/** With the names of what changes in it, such as campanas/:id. */
function addressOf(route: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let part: ActivatedRouteSnapshot | null = route; part; part = part.firstChild) {
    parts.push(part.routeConfig?.path ?? '');
  }
  return parts.filter(Boolean).join('/');
}

/** Whatever is inside a campaign is in the same place as the campaign. */
const placeOf = (address: string): number =>
  ORDER.indexOf(
    ORDER.includes(address) ? address : address.startsWith(CAMPAIGN) ? CAMPAIGN : address,
  );
