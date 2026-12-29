import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { reasonOf } from '../problems/problems';
import { Arrival } from './arrival';
import { Session } from './session';

/** The session may end while a page is open, for example from another device. Then it is time to sign in again. */
export const sessionEnded: HttpInterceptorFn = (request, next) => {
  const session = inject(Session);
  const router = inject(Router);
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        // A wrong password is also a 401, but that one says its reason.
        if (error instanceof HttpErrorResponse && error.status === 401 && !reasonOf(error)) {
          session.forget();
          const comingFrom: Arrival = { returnTo: router.url };
          void router.navigateByUrl('/entrar', { state: comingFrom });
        }
      },
    }),
  );
};
