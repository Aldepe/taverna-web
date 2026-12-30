import { CastingView, HeroClassView, TraitView } from '../../core/api/models';

/** What the columns of the tables of the classes are called in the book. */
const COLUMNS: Readonly<Record<string, string>> = {
  rages: 'Furias',
  rageDamage: 'Daño por furia',
  mastery: 'Maestría con armas',
  inspiration: 'Dado de bardo',
  channel: 'Canalizar divinidad',
  wildShape: 'Forma salvaje',
  secondWind: 'Tomar aliento',
  martialArts: 'Artes marciales',
  focus: 'Puntos de concentración',
  movement: 'Movimiento sin armadura',
  favoredEnemy: 'Enemigo predilecto',
  sneakAttack: 'Ataque furtivo',
  sorcery: 'Puntos de hechicería',
  invocations: 'Invocaciones',
};
const LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Some of them come again later, to choose something else or to be used more times. */
const comesAt = ({ level: first, choices = [], changes = [] }: TraitView, now: number) => {
  const later = [...choices, ...changes].flatMap(({ level = first, amount }) => [
    level,
    ...(amount?.steps ?? []).map((step) => step.level),
  ]);
  return now === first || (now > first && later.includes(now));
};

const ofItsSubclass = ({ subclassLevels: [first, ...others] }: HeroClassView, now: number) =>
  now === first ? ['Subclase'] : others.includes(now) ? ['Rasgo de subclase'] : [];

const magicOf = ({ cantrips, prepared, slots = [] }: CastingView) => {
  const most = Math.max(0, ...slots.map((some) => some.length));
  return [
    ...(cantrips ? [['Trucos', cantrips] as const] : []),
    ...(prepared ? [['Preparados', prepared] as const] : []),
    ...Array.from(
      { length: most },
      (_, place) => [`${place + 1}`, slots.map((some) => some[place] ?? 0)] as const,
    ),
  ];
};

/** What a class gives in each level, in one look. */
export function tableOf(it: HeroClassView): { heads: string[]; rows: string[][] } {
  const columns = [
    ...Object.entries(it.columns).map(([key, values]) => [COLUMNS[key] ?? key, values] as const),
    ...(it.casting ? magicOf(it.casting) : []),
  ];
  return {
    heads: ['Nivel', 'Rasgos', ...columns.map(([name]) => name)],
    rows: LEVELS.map((level) => {
      const features = it.features.filter((each) => comesAt(each, level)).map(({ name }) => name);
      return [
        `${level}`,
        [...features, ...ofItsSubclass(it, level)].join(', ') || '—',
        ...columns.map(([, values]) => `${values[level - 1] || '—'}`),
      ];
    }),
  };
}
