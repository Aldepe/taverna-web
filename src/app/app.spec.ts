import { open, PretendServer } from '../testing/pretend-server';

describe('the addresses', () => {
  const server = () => new PretendServer().on('GET /api/v1/session', { firstAccount: false });

  it('that do not exist say so', async () => {
    const web = await open(server(), '/something/that/does/not/exist');

    expect(web.text()).toContain('Esta página está en blanco');
  });

  it('of an invitation without its secret explain what is missing', async () => {
    const web = await open(server(), '/unirse');

    expect(web.text()).toContain('A este enlace le falta el final.');
  });
});
