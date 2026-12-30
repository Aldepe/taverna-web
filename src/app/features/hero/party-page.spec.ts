import { openIn, wordsOf } from '../../../testing/campaign';
import { ALDRIC, LIA, TEA } from '../../../testing/pretend-party';
import { AskForRollsRequest, GiftRequest } from '../../core/api/models';

const group = (me = 'nerea') =>
  openIn('/grupo', {
    me,
    prepare: ({ party }) => party.with(ALDRIC, 'jon').with(LIA, 'lucia').with(TEA),
  });

beforeEach(() => localStorage.clear());

describe('the group', () => {
  it('has the numbers of everybody for the DM', async () => {
    const web = await group();
    const [lia, aldric, tea] = web.all('.party > li').map(wordsOf);

    expect(lia).toContain('Lía');
    expect(aldric).toMatch(/Sir Aldric Paladín 5 · Jon 44 de 44 CA 19 Perc\. pasiva 14/);
    expect(tea).toContain('Druida 5');
  });

  it('is only who goes with them for a player', async () => {
    const web = await group('jon');
    const text = wordsOf(web.find('.party'));

    expect(text).toContain('Lía Mago 5 · Lucía Ileso');
    expect(text).not.toContain('CA');
    expect(web.has('Repartirlo')).toBe(false);
    expect(web.find('[aria-label="El nivel del grupo"]')).toBeNull();
  });

  it('goes up a level when the DM says so, all of them or only one', async () => {
    const web = await group();

    await web.press('Subirlos al 6');
    expect(web.sent('PUT /heroes/level')).toEqual([{ level: 6 }]);
    expect(web.text()).toContain('Puede subir al 6.');

    await web.press('Un nivel menos');
    await web.click(web.all('.granted button')[0]);
    expect(web.sent(`PUT /heroes/${LIA}/level`)).toEqual([{ level: 6 }]);
  });

  it('shares out the coins, and each thing is for one of them', async () => {
    const web = await group();

    await web.press('+ Algo inventado');
    const box = web.find<HTMLInputElement>('#thing-name');
    box.value = 'Llave de hueso';
    box.dispatchEvent(new Event('input'));
    await web.settle();
    box.closest('form')!.dispatchEvent(new Event('submit'));
    await web.settle();
    await web.fill('Piezas de oro', '100');
    expect(web.find('app-gift-form').textContent).toContain(
      'A cada uno le tocan 33 po. Sobran 1 po.',
    );

    await web.press('Repartirlo');

    const gifts = [ALDRIC, LIA, TEA].map(
      (id) => web.sent(`POST /heroes/${id}/gifts`)[0] as GiftRequest,
    );
    expect(gifts.map(({ purse }) => purse.gold)).toEqual([33, 33, 33]);
    expect(gifts.flatMap(({ things }) => things.map(({ name }) => name))).toEqual([
      'Llave de hueso',
    ]);
    expect(web.find<HTMLInputElement>('[aria-label="Piezas de oro"]').value).toBe('1');
  });
});

describe('asking for a roll', () => {
  it('goes to whoever the DM says, and tells how it went', async () => {
    const web = await group();

    await web.press('Pedir una tirada');
    await web.fill('Dificultad', '15');
    await web.click(web.all('app-ask-form .who button').find((it) => it.title === 'Lía')!);
    await web.press('Pedirla');

    const [asked] = web.sent('POST /roll-requests') as AskForRollsRequest[];
    expect(asked).toMatchObject({
      ...{ kind: 'SKILL', key: 'PERCEPTION', difficulty: 15, blind: false },
      characters: [ALDRIC, TEA],
    });
    const card = () => wordsOf(web.find('app-request-card'));
    // Nobody plays with Téa, so the server has rolled for her.
    expect(card()).toMatch(/Percepción CD 15 Sir Aldric aún no ha tirado Téa 9 no lo consigue/);

    web.party.passes(asked.id, ALDRIC, 17);
    await web.settle();
    expect(card()).toContain('Sir Aldric 17 lo consigue');

    await web.press('Dejar de pedir Percepción');
    expect(web.find('app-request-card')).toBeNull();
  });
});

describe('the dice', () => {
  it('can be thrown for nothing in particular', async () => {
    const web = await group('jon');

    await web.press('Ventaja');
    await web.press('Tirar un dado de 20 caras');
    expect(web.sent('POST /rolls')).toMatchObject([{ formula: '2d20kh1', secret: false }]);

    await web.fill('Qué dados tiras', '2d6 + 3');
    await web.press('Tirar');
    expect(web.sent('POST /rolls').at(-1)).toMatchObject({ formula: '2d6+3' });
    await vi.waitFor(() => expect(web.all('app-rolls-log ol li')).toHaveLength(2));
  });

  it('can be secret only for the DM', async () => {
    const web = await group();
    await web.press('En secreto');
    await web.press('Tirar un dado de 6 caras');

    expect(web.sent('POST /rolls')).toMatchObject([{ formula: '1d6', secret: true }]);
  });

  it('can be real ones, and then somebody says what has come out', async () => {
    const web = await group('jon');
    await web.press('Mis dados');
    await web.click('app-rolls-log input[type=checkbox]');
    web.find('app-rolls-log input[type=checkbox]').dispatchEvent(new Event('change'));

    await web.press('Tirar un dado de 8 caras');
    expect(web.sent('POST /rolls')).toHaveLength(0);
    const box = web.find<HTMLInputElement>('app-by-hand input');
    box.value = '6';
    box.dispatchEvent(new Event('input'));
    await web.settle();
    await web.press('Apuntarlo');

    expect(web.sent('POST /rolls')).toMatchObject([{ formula: '1d8', byHand: 6 }]);
  });

  it('have the colour that each one likes', async () => {
    const web = await group('jon');
    await web.press('Mis dados');
    expect(web.find('app-rolls-log .enamels [aria-pressed=true]').title).toBe('Turquesa');

    await web.press('Morado');
    expect(web.server.received('PUT /api/v1/account/dice')).toEqual([{ enamel: 'PURPLE' }]);
  });
});
