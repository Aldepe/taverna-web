import { DecisionView, EntryView, HeroFeatureView, TraitView, WholeHeroView } from '../api/models';
import { byWeight, featuresOf, outline } from './features';

const trait = (key: string, name: string, more: Partial<TraitView> = {}): TraitView => ({
  ...{ key, name, level: 1, text: `Lo que dice ${name}.`, choices: [] },
  ...more,
});

const feature = (
  kind: HeroFeatureView['kind'],
  source: string,
  key: string,
  name: string,
  level = 1,
): HeroFeatureView => ({ kind, source, name, level, entry: source.toLowerCase(), key });

const decision = (of: DecisionView['of'], path: string, picked: string[]): DecisionView => ({
  ...{ of, path, picked, amount: picked.length, kind: 'CLASS', source: '' },
  ...{ options: [], which: [] },
});

const whole = (features: HeroFeatureView[], decisions: DecisionView[] = []) =>
  ({
    numbers: { features, decisions, background: 'Soldado' },
    build: { traits: [{ id: 'mine', name: 'Manco', text: 'Le falta una mano.' }] },
  }) as unknown as WholeHeroView;

const entries: Record<string, Partial<EntryView>> = {
  paladín: {
    heroClass: {
      features: [
        trait('estilo', 'Estilo de combate'),
        trait('orden', 'Orden divina', {
          choices: [
            {
              options: [
                { key: 'protector', name: 'Protector', text: 'Con más armas.', choices: [] },
                { key: 'taumaturgo', name: 'Taumaturgo', text: 'Con más trucos.', choices: [] },
              ],
            },
          ],
        } as unknown as Partial<TraitView>),
        trait('extra', 'Ataque adicional'),
      ],
    } as unknown as EntryView['heroClass'],
  },
  defensa: { name: 'Defensa', feat: { text: 'Suma 1.', choices: [] } } as unknown as EntryView,
  mejora: { name: 'Mejora', feat: { text: 'Dos puntos.', choices: [] } } as unknown as EntryView,
};
const entryOf = (id: string) => entries[id] as EntryView | undefined;

describe('the features of a character', () => {
  it('go from what they have learnt last to what they were born with', () => {
    const features = [
      feature('SPECIES', 'Humano', 'diestro', 'Diestro'),
      { ...feature('FEAT', 'Alerta', '', 'Alerta'), key: undefined },
      feature('CLASS', 'Paladín', 'estilo', 'Estilo de combate', 2),
      feature('CLASS', 'Paladín', 'extra', 'Ataque adicional', 5),
      feature('SUBCLASS', 'Entrega', 'arma', 'Arma sagrada', 3),
      { kind: 'OWN' as const, source: 'Manco', name: 'Manco', level: 1, key: 'mine' },
    ];

    expect(outline(whole(features), entryOf).map(({ name, from }) => [name, from])).toEqual([
      ['Ataque adicional', 'Paladín 5'],
      ['Arma sagrada', 'Entrega 3'],
      ['Estilo de combate', 'Paladín 2'],
      ['Manco', ''],
      ['Alerta', 'Soldado'],
      ['Diestro', 'Humano'],
    ]);
  });

  it('leave their place to the feat that has been chosen in them', () => {
    const features = [
      feature('CLASS', 'Paladín', 'estilo', 'Estilo de combate', 2),
      { ...feature('FEAT', 'Defensa', '', 'Defensa'), key: undefined },
    ];
    const picked = decision('FEAT', 'paladín/estilo/eleccion', ['defensa']);

    const [one, ...others] = outline(whole(features, [picked]), entryOf);

    expect(others).toEqual([]);
    expect(one).toMatchObject({
      ...{ name: 'Defensa', from: 'Estilo de combate, Paladín 2', text: 'Suma 1.' },
    });
  });

  it('say first what has been chosen in them', () => {
    const features = [
      feature('CLASS', 'Paladín', 'orden', 'Orden divina'),
      { ...feature('FEAT', 'Mejora', '', 'Mejora'), key: undefined },
    ];
    const decisions = [
      decision('OPTION', 'paladín/orden/eleccion', ['taumaturgo']),
      decision('INCREASE', 'x/mejora/eleccion', ['STRENGTH', 'STRENGTH', 'CHARISMA']),
    ];

    const [order, points] = outline(whole(features, decisions), entryOf);

    expect(order.picked.map(({ name, text }) => [name, text])).toEqual([
      ['Taumaturgo', 'Con más trucos.'],
    ]);
    expect(points.picked).toEqual([
      { key: 'points', name: '+2 de Fuerza y +1 de Carisma', text: '' },
    ]);
  });

  it('have no text until the catalogue brings it', () => {
    const [only] = outline(whole([feature('CLASS', 'Bardo', 'x', 'Inspiración')]), entryOf);

    expect(only.text).toBe('');
  });
});

it('a feat is only one feature', () => {
  expect(featuresOf(entries['defensa'] as EntryView).map(({ name }) => name)).toEqual(['Defensa']);
  expect(featuresOf(undefined)).toEqual([]);
});

it('what changes a character the most is asked first', () => {
  const some = (['SIZE', 'SKILL', 'FEAT', 'SUBCLASS'] as const).map((of) => ({
    ...decision(of, of, []),
  }));

  expect(byWeight(some).map(({ of }) => of)).toEqual(['SUBCLASS', 'FEAT', 'SKILL', 'SIZE']);
});
