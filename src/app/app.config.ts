import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import spanish from '@angular/common/locales/es';
import {
  ApplicationConfig,
  inject,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideRouter,
  RedirectCommand,
  Router,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withRouterConfig,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { provideApiConfiguration } from './core/api/api-configuration';
import { turnThePage } from './core/layout/page-turn';
import { notForever } from './core/problems/not-forever';
import { sessionEnded } from './core/session/session-ended';

registerLocaleData(spanish);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es' },
    provideRouter(
      routes,
      withComponentInputBinding(),
      // The pages of a campaign need to know which campaign it is.
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: turnThePage }),
      // When the server cannot even say who is signed in, the page about the server explains why.
      withNavigationErrorHandler(({ error }) => {
        // If it is anything else, somebody will want to know what it was.
        console.error(error);
        return new RedirectCommand(inject(Router).parseUrl('/estado'), {
          skipLocationChange: true,
        });
      }),
    ),
    provideHttpClient(withInterceptors([sessionEnded, notForever])),
    // The paths already start with a slash. With the default they would become //api, which is another host.
    provideApiConfiguration(''),
  ],
};
