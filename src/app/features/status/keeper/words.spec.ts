import { whatFailed } from './words';

describe('what failed', () => {
  it.each([
    [
      'SERVER',
      'POST /api/v1/campaigns/{campaign}/token-images',
      'Añadir algo a una imagen de ficha',
    ],
    ['SERVER', 'GET /api/v1/images/{image}', 'Abrir una imagen'],
    ['SERVER', 'PUT /api/v1/campaigns/{campaign}/heroes/{hero}', 'Cambiar un personaje'],
    ['SERVER', 'DELETE /api/v1/campaigns/{campaign}/maps/{map}', 'Borrar un mapa'],
    ['SERVER', 'LIVE /app/campaigns/{id}/maps/{id}', 'Hacer algo en un mapa'],
    ['SERVER', 'The copies could not be looked after', 'The copies could not be looked after'],
    ['BROWSER', 'campanas/:id/mesa', 'En la mesa'],
    ['BROWSER', 'campanas/:id/pagina/:page', 'En una página de la campaña'],
    ['BROWSER', '', 'En el navegador'],
  ] as const)('%s %s', (side, doing, words) => {
    expect(whatFailed({ side, doing })).toBe(words);
  });
});
