import { openIn } from '../../../testing/campaign';
import { ALDRIC, LIA } from '../../../testing/pretend-party';
import { refuses } from '../../../testing/pretend-server';
import {
  CastSpellRequest,
  HeroRollRequest,
  PlayHeroRequest,
  WriteHeroRequest,
} from '../../core/api/models';

const sheet = (me = 'jon', hero = ALDRIC) =>
  openIn(`/personaje/${hero}`, {
    me,
    prepare: ({ party }) => party.with(ALDRIC, 'jon').with(LIA, 'lucia'),
  });

const told = (page: HTMLElement) =>
  page.querySelector('app-dice-overlay .told')?.textContent.replace(/\s+/g, ' ').trim();

beforeEach(() => localStorage.clear());

describe('the sheet of a character', () => {
  it('has all the numbers that the server has worked out', async () => {
    const web = await sheet();

    expect(web.find('h1').textContent.trim()).toBe('Sir Aldric');
    expect(web.text()).toContain('Paladín 5, Juramento de entrega');
    expect(web.find('app-hero-facts').textContent.replace(/\s+/g, ' ')).toMatch(/19\s?CA/);
    expect(web.has('Atacar con Espada larga, +7')).toBe(true);
    expect(web.text()).toContain('Nivel 1');
    expect(document.title).toBe('Sir Aldric · Taverna');
  });

  it('is rolled by touching it, and the server throws the dice', async () => {
    const web = await sheet();
    web.party.luck = [14];

    await web.press('Fuerza, +4');
    const [roll] = web.sent(`POST /heroes/${ALDRIC}/rolls`) as HeroRollRequest[];

    expect(roll).toMatchObject({ kind: 'ABILITY', key: 'STRENGTH', edge: 'NONE' });
    await vi.waitFor(() => expect(told(web.page)).toContain('Fuerza'));
    expect(told(web.page)).toMatch(/Sir Aldric\s*Fuerza/);
  });

  it('spends a slot with the spell, and says who is resisting it', async () => {
    const web = await sheet('lucia', LIA);

    await web.click(
      web
        .all('app-hero-spells .spells button')
        .find((it) => it.textContent.includes('Bola de fuego'))!,
    );
    await web.click(web.all('app-spell-card .ways button')[0]);
    const [cast] = web.sent(`POST /heroes/${LIA}/casts`) as CastSpellRequest[];

    expect(cast).toMatchObject({ payment: 'SLOT', slot: 3 });
    expect(
      web.all('app-candles[aria-label="Espacios de nivel 3"] [aria-pressed=true]'),
    ).toHaveLength(1);
  });

  it('counts what can only be done a few times', async () => {
    const web = await sheet();

    await web.press('Canalizar divinidad, uso 1 de 2');
    const [change] = web.sent(`PATCH /heroes/${ALDRIC}/play`) as PlayHeroRequest[];

    expect(change).toEqual({ used: { 'Canalizar divinidad': 1 } });
    expect(
      web.find('[aria-label="Canalizar divinidad, uso 1 de 2"]').getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('gets everything back with a long rest', async () => {
    const web = await sheet();
    await web.press('Canalizar divinidad, uso 1 de 2');

    await web.press('Descansar');
    await web.press('Descanso largo');

    expect(web.sent(`POST /heroes/${ALDRIC}/rests`)).toEqual([{ kind: 'LONG' }]);
    expect(web.party.whole(ALDRIC).play.used).toEqual({});
  });

  it('says where a number comes from, and it can be corrected by hand', async () => {
    const web = await sheet();

    await web.press('Cambiar');
    await web.click('app-hero-facts li button');
    expect(web.find('app-number-card').textContent).toContain('Cota de malla');

    await web.fill('Cuánto se suma', '+2');
    await web.fill('Por qué', 'Una bendición');
    await web.press('Guardar');
    const [written] = web.sent(`PUT /heroes/${ALDRIC}`) as WriteHeroRequest[];

    expect(written.build.adjustments).toEqual([
      { figure: 'ARMOR_CLASS', amount: 2, exact: false, why: 'Una bendición' },
    ]);
  });

  it('asks for what is left to choose, and keeps it', async () => {
    const web = await sheet();
    expect(web.text()).toContain('Queda algo por elegir');

    await web.press('Elegir ahora');
    await web.press('Naipes');
    const written = (web.sent(`PUT /heroes/${ALDRIC}`) as WriteHeroRequest[]).at(-1)!;

    expect(
      Object.entries(written.build.picks).find(([path]) => path.endsWith('/tools'))?.[1],
    ).toEqual(['Naipes']);
  });

  it('writes over what somebody has changed in another window', async () => {
    const web = await sheet();
    web.party.whole(ALDRIC).version = 7;

    await web.press('Cambiar');
    await web.fill('Su nombre', 'Aldric el Seco');
    document.dispatchEvent(new Event('visibilitychange'));
    web
      .find<HTMLTextAreaElement>('textarea[aria-label="Su nombre"]')
      .dispatchEvent(new Event('blur'));
    await web.settle();
    const versions = (web.sent(`PUT /heroes/${ALDRIC}`) as WriteHeroRequest[]).map(
      ({ version }) => version,
    );

    expect(versions.at(-1)).toBe(7);
    expect(web.party.characters.get(ALDRIC)!.name).toBe('Aldric el Seco');
  });

  it('tells the others only who it is', async () => {
    const web = await sheet('jon', LIA);

    expect(web.text()).toContain('Lía');
    expect(web.text()).toContain('Mago 5');
    expect(web.text()).toContain('Su ficha solo la ven quien lo lleva y tu DM');
    expect(web.find('app-hero-facts')).toBeNull();
  });

  it('can turn into an animal, and come back', async () => {
    const web = await openIn('/personaje/tea', {
      me: 'nerea',
      prepare: ({ party }) => party.with('tea'),
    });

    await web.press('Elegir un animal');
    await web.click(
      web.all('app-beast-list button').find((it) => it.textContent.includes('Lobo'))!,
    );
    expect(web.sent('PUT /heroes/tea/form')).toEqual([{ beast: 'wolf' }]);
    expect(web.text()).toContain('Volver a su forma');

    await web.press('Volver a su forma');
    expect(web.party.whole('tea').play.form).toBeUndefined();
  });

  it('says why something could not be done', async () => {
    const web = await sheet();
    web.server.on(
      `PATCH /api/v1/campaigns/7/heroes/${ALDRIC}/play`,
      refuses(404, 'HERO_NOT_FOUND'),
    );

    await web.press('Canalizar divinidad, uso 1 de 2');

    expect(web.find('.notice').textContent.trim()).not.toBe('');
  });
});

describe('what the DM asks for', () => {
  it('is in front of the player until they roll it', async () => {
    const web = await sheet();
    web.party.ask({
      ...{ id: 'r', kind: 'SKILL', key: 'PERCEPTION', label: 'ver quién sube', blind: true },
      ...{ characters: [ALDRIC], tokens: [] },
    });
    await web.settle();
    expect(web.find('app-asked').textContent.replace(/\s+/g, ' ')).toContain(
      'Tu DM te pide Percepción para ver quién sube.',
    );

    await web.click('app-asked button');

    expect(web.sent('POST /roll-requests/r/answers')).toMatchObject([
      { hero: ALDRIC, edge: 'NONE' },
    ]);
    expect(web.find('app-asked section')).toBeNull();
    await vi.waitFor(() => expect(told(web.page)).toContain('Solo tu DM sabe qué ha salido'));
  });
});

describe('something that somebody gives them', () => {
  it('is shown to whoever gets it', async () => {
    const web = await sheet();
    const thing = {
      id: 't',
      name: 'Llave de hueso',
      count: 1,
      inUse: false,
      attuned: false,
      bonus: 0,
    };
    const purse = { platinum: 0, gold: 12, electrum: 0, silver: 0, copper: 0 };

    web.server.live.says({ type: 'GIFT', hero: ALDRIC, things: [thing], purse });
    await web.settle();

    const notice = web.find('app-gift-notice').textContent.replace(/\s+/g, ' ');
    expect(notice).toContain('Sir Aldric recibe');
    expect(notice).toContain('Llave de hueso');
    expect(notice).toContain('12 po');
    await web.press('Cerrar');
    expect(web.find('app-gift-notice .deed')).toBeNull();
  });
});
