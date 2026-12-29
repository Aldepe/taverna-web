import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { Arrival } from './arrival';
import { Session } from './session';

/**
 * For the pages that can be opened without an account. The links of the messages lead straight to them, often in a
 * browser that has never been here, and nothing can be sent to the server before knowing the session.
 */
export const sessionKnown: CanActivateFn = async () => {
  await inject(Session).known();
  return true;
};

/** The server also checks it in every request. This only avoids showing a page that would be empty. */
export const signedIn: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const { account } = await inject(Session).known();
  const comingFrom: Arrival = { returnTo: state.url };
  return account ? true : new RedirectCommand(router.parseUrl('/entrar'), { state: comingFrom });
};

export const signedOut: CanActivateFn = async () => {
  const router = inject(Router);
  const { account, firstAccount } = await inject(Session).known();
  if (account) {
    return router.parseUrl('/campanas');
  }
  // In a new Taverna nobody has an account to sign in with.
  return firstAccount ? router.parseUrl('/cuenta-nueva') : true;
};
