import { Routes } from '@angular/router';
import { sessionKnown, signedIn, signedOut } from './core/session/guards';

/** Each feature is a separate file that the browser only downloads when it is opened. */
export const routes: Routes = [
  // Before the others, because an empty path would also fit in them and show a page with nothing inside.
  { path: '', pathMatch: 'full', redirectTo: 'campanas' },
  {
    path: '',
    canActivate: [sessionKnown],
    loadComponent: () => import('./core/layout/gate').then((m) => m.Gate),
    children: [
      {
        path: 'entrar',
        title: 'Entrar · Taverna',
        canActivate: [signedOut],
        loadComponent: () => import('./features/access/sign-in-page').then((m) => m.SignInPage),
      },
      {
        path: 'cuenta-nueva',
        title: 'Crear una cuenta · Taverna',
        loadComponent: () =>
          import('./features/access/new-account-page').then((m) => m.NewAccountPage),
      },
      {
        path: 'contrasena',
        title: 'Recuperar la contraseña · Taverna',
        loadComponent: () => import('./features/access/password-page').then((m) => m.PasswordPage),
      },
      {
        path: 'unirse',
        title: 'Una invitación · Taverna',
        loadComponent: () => import('./features/campaigns/join-page').then((m) => m.JoinPage),
      },
    ],
  },
  {
    // The whole window is for the map, so it is not one more page of the book.
    path: 'campanas/:id/mesa',
    title: 'La mesa · Taverna',
    canActivate: [signedIn],
    loadComponent: () => import('./features/table/table-page').then((m) => m.TablePage),
  },
  {
    path: '',
    loadComponent: () => import('./core/layout/book').then((m) => m.Book),
    children: [
      {
        path: 'campanas',
        title: 'Mis campañas · Taverna',
        canActivate: [signedIn],
        loadComponent: () =>
          import('./features/campaigns/campaigns-page').then((m) => m.CampaignsPage),
      },
      {
        path: 'campanas/:id',
        title: 'Campaña · Taverna',
        canActivate: [signedIn],
        loadComponent: () =>
          import('./features/campaigns/campaign-page').then((m) => m.CampaignPage),
      },
      {
        path: 'cuenta',
        title: 'Tu cuenta · Taverna',
        canActivate: [signedIn],
        loadComponent: () => import('./features/account/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'estado',
        title: 'Estado del servidor · Taverna',
        loadComponent: () => import('./features/status/status-page').then((m) => m.StatusPage),
      },
      {
        path: '**',
        title: 'Página en blanco · Taverna',
        loadComponent: () =>
          import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
