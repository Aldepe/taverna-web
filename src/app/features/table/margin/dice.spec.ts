import { wordsOf } from '../../../../testing/campaign';
import { ALDRIC, LIA } from '../../../../testing/pretend-party';
import { pretendToken } from '../../../../testing/pretend-token';
import { fighting, monster, sit } from '../../../../testing/table';
import {
  AskForRollsRequest,
  CombatView,
  HeroRollRequest,
  SettleRollRequest,
  TokenRollRequest,
} from '../../../core/api/models';

/** Sir Aldric and Lía with their sheets, and a monster. */
const table = (me = 'jon', combat?: CombatView) =>
  sit({
    ...{ me, combat },
    tokens: [
      pretendToken('token of aldric', 'Sir Aldric', { x: 150, y: 250, id: ALDRIC, owner: 'jon' }),
      pretendToken('token of lia', 'Lía', { x: 350, y: 250, id: LIA, owner: 'lucia' }),
      monster('merrow', 'Merrow', 900),
    ],
    prepare: ({ party }) => party.with(ALDRIC, 'jon').with(LIA, 'lucia'),
  });

type Table = Awaited<ReturnType<typeof table>>;

const ribbon = (web: Table) => {
  const told = web.find('app-dice-overlay .told');
  return told ? wordsOf(told) : '';
};
/** They arrive one after another, because each one has to be read. */
const reads = (web: Table, text: string) =>
  vi.waitFor(() => expect(ribbon(web)).toContain(text), { timeout: 4_000 });

beforeEach(() => localStorage.clear());

describe('the sheet of a player, next to the map', () => {
  it('attacks whoever they say, and what it hurts comes after that', async () => {
    const web = await table();
    await web.margin('Ficha');
    expect(web.find('app-hero-margin h2').textContent).toBe('Sir Aldric');
    web.party.luck = [15, 6];

    await web.press('A Merrow');
    await web.press('Atacar con Espada larga, +7');
    await reads(web, 'Acierta a Merrow');
    expect(web.sent(`POST /heroes/${ALDRIC}/rolls`)[0]).toMatchObject({
      ...{ kind: 'ATTACK', target: 'merrow' },
    });

    await web.press('Tirar el daño');
    await reads(web, 'Espada larga, daño');
    const [, hurt] = web.sent(`POST /heroes/${ALDRIC}/rolls`) as HeroRollRequest[];
    expect(hurt).toMatchObject({ kind: 'DAMAGE', target: 'merrow', critical: false });
    // Only the DM decides how much of it gets there.
    expect(web.has('Todo')).toBe(false);
  });

  it('does twice as much damage after a twenty', async () => {
    const web = await table();
    await web.margin('Ficha');
    web.party.luck = [20];

    await web.press('A Merrow');
    await web.press('Atacar con Espada larga, +7');
    await reads(web, 'Acierta a Merrow');
    await web.press('Tirar el daño');

    expect(web.sent(`POST /heroes/${ALDRIC}/rolls`)[1]).toMatchObject({ critical: true });
  });

  it('rolls a skill for nobody in particular, with the advantage that they have said', async () => {
    const web = await table();
    await web.margin('Ficha');
    await web.press('A Merrow');

    await web.press('Ventaja');
    await web.click(
      web.all('app-hero-abilities .skill').find((it) => it.textContent.includes('Sigilo'))!,
    );

    const [roll] = web.sent(`POST /heroes/${ALDRIC}/rolls`) as HeroRollRequest[];
    expect(roll).toMatchObject({ kind: 'SKILL', key: 'STEALTH', edge: 'ADVANTAGE' });
    expect(roll.target).toBeUndefined();
    expect(web.find('app-dice-tray [aria-pressed=true]')).toBeNull();
  });

  it('is where the initiative is rolled from', async () => {
    const combat = { round: 0, fighters: [{ token: 'token of aldric' }] };
    const web = await table('jon', combat);

    await web.press('Que tire Taverna');

    expect(web.sent(`POST /heroes/${ALDRIC}/rolls`)).toMatchObject([{ kind: 'INITIATIVE' }]);
    expect(web.asked('ROLL_INITIATIVE')).toHaveLength(0);
  });

  it('is the one of whoever they do not have yet', async () => {
    const web = await sit({ me: 'jon' });
    await web.margin('Ficha');

    expect(web.find('app-my-sheet').textContent).toContain('Todavía no tienes personaje');
  });
});

describe('the dice of the DM', () => {
  it('hurt whoever has been hit, all of it or half', async () => {
    const web = await table('nerea');
    web.party.rollFor(ALDRIC, {
      ...{ id: 'hurt', kind: 'DAMAGE', edge: 'NONE', target: 'merrow' },
      key: web.party.whole(ALDRIC).numbers.attacks[0].key,
    });
    await reads(web, 'Para Merrow');

    await web.press('Mitad');

    expect(web.sent('PUT /rolls/hurt/portion') as SettleRollRequest[]).toEqual([
      { portion: 'HALF' },
    ]);
    await web.margin('Tiradas');
    expect(wordsOf(web.find('app-rolls-log ol'))).toContain('Para Merrow recibe la mitad');
  });

  it('roll with the numbers that are inside of the texts of the bestiary', async () => {
    const web = await table('nerea');
    await web.margin('Ficha');
    await web.press('Merrow');
    web.party.luck = [18];

    await web.press('A Sir Aldric');
    await web.click('app-deed-chips .hit');
    const attack = web.sent('POST /maps/coast/tokens/merrow/rolls')[0] as TokenRollRequest;
    expect(attack).toMatchObject({ kind: 'ATTACK', target: 'token of aldric', secret: false });
    expect(attack.bonus).toBeGreaterThan(0);

    await reads(web, 'Acierta a Sir Aldric');
    await web.press('Tirar el daño');
    const [, hurt] = web.sent('POST /maps/coast/tokens/merrow/rolls') as TokenRollRequest[];
    expect(hurt).toMatchObject({ kind: 'DAMAGE', label: attack.label, target: 'token of aldric' });
    expect(hurt.pieces![0].formula).toMatch(/^\d+d\d+\+\d+$/);
  });

  it('also show the sheet of a character, when it is their turn', async () => {
    const combat = fighting();
    combat.fighters[0].token = 'token of aldric';
    combat.fighters = combat.fighters.filter(({ token }) => token !== 'aboleth');
    const web = await table('nerea', { ...combat, playing: 'token of aldric' });
    await web.margin('Ficha');

    expect(web.find('app-hero-margin h2').textContent).toBe('Sir Aldric');
    expect(web.has('Atacar con Espada larga, +7')).toBe(true);
  });
});

describe('the turn of a character', () => {
  const combat: CombatView = {
    ...{ round: 1, playing: 'token of aldric' },
    fighters: [
      { token: 'token of aldric', initiative: 20 },
      { token: 'merrow', initiative: 9 },
    ],
  };
  const spent = (web: Table) =>
    web
      .all('app-turn-parts [aria-pressed=true]')
      .map((part) => part.textContent.trim())
      .join();

  it('has an action, a bonus action and a reaction, and what has been done goes out', async () => {
    const web = await table('jon', combat);
    await web.margin('Ficha');
    expect(web.all('app-turn-parts button').map(wordsOf)).toEqual([
      ...['Acción', 'Adicional', 'Reacción'],
    ]);

    await web.press('Reacción');
    expect(spent(web)).toBe('Reacción');
    await web.press('Reacción');
    expect(spent(web)).toBe('');
    expect(web.sent(`PATCH /heroes/${ALDRIC}/play`)).toEqual([
      { used: { 'turn/reaction': 1 } },
      { used: { 'turn/reaction': 0 } },
    ]);
  });

  it('is only counted while they fight', async () => {
    const web = await table();
    await web.margin('Ficha');
    expect(web.all('app-turn-parts button')).toHaveLength(0);
  });
});

describe('what the DM asks somebody for', () => {
  it('waits until they put down what they are reading', async () => {
    const web = await table();
    const isAsked = () => !!web.find('app-asked section');
    web.story.add('DOCUMENT', 'letter', 'La carta');
    web.story.show('letter');
    await vi.waitFor(() => expect(web.has('Dejarlo')).toBe(true));

    const whom = { characters: [ALDRIC], tokens: [], blind: false };
    web.party.ask({ id: 'read', kind: 'SKILL', key: 'ARCANA', ...whom });
    await web.settle();
    expect(isAsked()).toBe(false);

    await web.press('Dejarlo');
    expect(isAsked()).toBe(true);
  });
});

describe('a spell that several can resist', () => {
  it('is asked to the ones that the DM says, and then each one gets their part', async () => {
    const web = await table('nerea');
    const { spells } = web.party.whole(LIA).numbers;
    const fireball = spells.find(({ name }) => name === 'Bola de fuego')!;
    web.party.luck = [28];
    web.party.rollFor(LIA, { id: 'fire', kind: 'DAMAGE', edge: 'NONE', key: fireball.key });
    await reads(web, 'Bola de fuego');

    await web.press('Pedir salvaciones');
    expect(wordsOf(web.find('app-several-panel'))).toContain(
      '28 de fuego, o la mitad si lo resisten',
    );
    for (const share of web.all('app-several-panel .shares button:first-child')) {
      await web.click(share);
    }
    await web.press('Pedir salvación de Destreza, CD 14');

    const [asked] = web.sent('POST /roll-requests') as AskForRollsRequest[];
    expect(asked).toMatchObject({
      ...{ kind: 'SAVE', key: 'DEXTERITY', difficulty: 14, label: 'Bola de fuego' },
      damage: { amount: 28, type: 'fuego', half: true, roll: 'fire' },
    });
    expect(asked.tokens.sort()).toEqual(['merrow', 'token of aldric', 'token of lia']);
    expect(web.has('Falta alguien')).toBe(true);

    web.party.passes(asked.id, ALDRIC, 17);
    web.party.passes(asked.id, LIA, 3);
    await web.settle();
    await web.press('Aplicarlo');

    const [strike] = web.asked('STRIKE') as unknown as {
      amount: number;
      targets: { token: string; half: boolean }[];
    }[];
    expect(strike.amount).toBe(28);
    expect(strike.targets.map(({ token, half }) => [token, half]).sort()).toEqual([
      ['merrow', false],
      ['token of aldric', true],
      ['token of lia', false],
    ]);
    expect(web.sent(`DELETE /roll-requests/${asked.id}`)).toHaveLength(1);
  });
});

describe('the panel of somebody with a sheet', () => {
  it('only shows the numbers, because they are changed in the sheet', async () => {
    const web = await table('nerea');
    await web.press(
      web
        .all('button.token')
        .map((it) => it.getAttribute('aria-label')!)
        .find((name) => name.startsWith('Sir Aldric'))!,
    );
    web.all('button.token')[0].dispatchEvent(new Event('focus'));
    await web.settle();

    const panel = web.find('app-creature-sheet');
    expect(wordsOf(panel)).toContain('Paladín 5. La lleva Jon.');
    expect(panel.querySelector<HTMLInputElement>('.armor input')!.readOnly).toBe(true);

    await web.press('Abrir su ficha');
    expect(web.find('app-hero-margin h2').textContent).toBe('Sir Aldric');
  });
});
