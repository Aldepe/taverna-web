import { Routes } from '@angular/router';
import { sessionKnown, signedIn, signedOut } from './core/session/guards';
import { ALL_SHELVES, OWN_SHELVES, SHELVES } from './core/catalogue/shelves';
import { KINDS, SECTIONS } from './core/story/kinds';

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
    path: 'campanas/:id/mapa',
    title: 'El mapa · Taverna',
    canActivate: [signedIn],
    loadComponent: () => import('./features/world/world-page').then((m) => m.WorldPage),
  },
  {
    // The index stays where it is, and only the page changes.
    path: 'campanas/:id',
    canActivate: [signedIn],
    loadComponent: () => import('./features/story/story-shell').then((m) => m.StoryShell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Campaña · Taverna',
        loadComponent: () => import('./features/story/summary-page').then((m) => m.SummaryPage),
      },
      {
        path: 'pagina/:page',
        title: 'Campaña · Taverna',
        loadComponent: () => import('./features/story/page/open-page').then((m) => m.OpenPage),
      },
      {
        path: 'personaje-nuevo',
        title: 'Un personaje nuevo · Taverna',
        loadComponent: () => import('./features/hero/make-page').then((m) => m.MakePage),
      },
      {
        path: 'personaje/:hero',
        title: 'Un personaje · Taverna',
        loadComponent: () => import('./features/hero/hero-page').then((m) => m.HeroPage),
      },
      {
        path: 'relaciones',
        title: 'Relaciones · Taverna',
        loadComponent: () => import('./features/story/ties/ties-page').then((m) => m.TiesPage),
      },
      {
        path: 'grupo',
        title: 'El grupo · Taverna',
        loadComponent: () => import('./features/hero/party-page').then((m) => m.PartyPage),
      },
      ...SECTIONS.map((kind) => ({
        path: KINDS[kind].path,
        title: `${KINDS[kind].many} · Taverna`,
        data: { kind },
        loadComponent: () => import('./features/story/section-page').then((m) => m.SectionPage),
      })),
      ...ALL_SHELVES.map((shelf) => ({
        path: SHELVES[shelf].path,
        title: `${SHELVES[shelf].name} · Taverna`,
        data: { shelf },
        loadComponent: () => import('./features/story/shelf/shelf-page').then((m) => m.ShelfPage),
        // Going from one to another only changes the sheet, and the list stays as it was.
        children: [
          ...(OWN_SHELVES.includes(shelf)
            ? [
                {
                  path: 'escribir',
                  data: { shelf },
                  loadComponent: () =>
                    import('./features/story/shelf/write-page').then((m) => m.WritePage),
                },
              ]
            : []),
          {
            path: ':entry',
            loadComponent: () =>
              import('./features/story/shelf/open-entry').then((m) => m.OpenEntry),
          },
        ],
      })),
      {
        path: 'fuentes',
        title: 'Licencia y fuentes · Taverna',
        loadComponent: () =>
          import('./features/story/shelf/sources-page').then((m) => m.SourcesPage),
      },
      {
        path: 'secretos',
        title: 'Secretos · Taverna',
        loadComponent: () => import('./features/story/secrets-page').then((m) => m.SecretsPage),
      },
      {
        path: 'notas',
        title: 'Notas · Taverna',
        loadComponent: () => import('./features/story/notes/notes-page').then((m) => m.NotesPage),
      },
      {
        path: 'papelera',
        title: 'Papelera · Taverna',
        loadComponent: () => import('./features/campaigns/trash-page').then((m) => m.TrashPage),
      },
      {
        path: 'jugadores',
        title: 'Jugadores · Taverna',
        loadComponent: () =>
          import('./features/campaigns/campaign-page').then((m) => m.CampaignPage),
      },
    ],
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
