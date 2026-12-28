import { Routes } from '@angular/router';

/** Each feature is a separate file that the browser only downloads when it is opened. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Server status · Taverna',
    loadComponent: () => import('./features/status/status-page').then((m) => m.StatusPage),
  },
  { path: '**', redirectTo: '' },
];
