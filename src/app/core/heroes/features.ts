import {
  ChoiceView,
  DecisionView,
  EntryView,
  HeroFeatureView,
  OptionView,
  TraitView,
  WholeHeroView,
} from '../api/models';
import { ABILITY_NAMES, AbilityKey } from './words';

/** All the features of an entry, whatever it is. A feat is only one. */
export function featuresOf(entry: EntryView | undefined): readonly TraitView[] {
  const { heroClass, subclass, species, background, feat, name = '' } = entry ?? {};
  if (feat) {
    return [{ key: '', level: 1, name, text: feat.text, choices: feat.choices }];
  }
  return (heroClass ?? subclass ?? species ?? background)?.features ?? [];
}

const within = (choices: readonly ChoiceView[] = []): OptionView[] =>
  choices
    .flatMap(({ options = [] }) => options)
    .flatMap((option) => [option, ...within(option.choices)]);

/** What changes a character the most goes first, and their languages and their size last. */
const WEIGHT: readonly DecisionView['of'][] = [
  ...(['SUBCLASS', 'FEAT', 'OPTION', 'INCREASE', 'SPELL', 'ABILITY', 'EXPERTISE'] as const),
  ...(['SKILL', 'SKILL_OR_TOOL', 'MASTERY', 'TOOL', 'BEAST', 'LANGUAGE', 'SIZE'] as const),
];

export const byWeight = <T extends DecisionView>(decisions: readonly T[]): T[] =>
  [...decisions].sort((one, other) => WEIGHT.indexOf(one.of) - WEIGHT.indexOf(other.of));

/** What somebody has picked inside of a feature, with its text. */
export interface Picked {
  key: string;
  name: string;
  text: string;
}

/** A feature as it is read, with what has been chosen in it before what the book says. */
export interface Told {
  key: string;
  name: string;
  from: string;
  text: string;
  picked: readonly Picked[];
}

const isLearnt = ({ kind }: HeroFeatureView) => kind === 'CLASS' || kind === 'SUBCLASS';

/** What is only a way to choose a feat is not worth reading once the feat is there. */
function wayTo(
  { entry, key }: HeroFeatureView,
  decisions: readonly DecisionView[],
): DecisionView | undefined {
  const start = `${entry}/${key}/`;
  return decisions.find(
    ({ of, path, picked }) =>
      of === 'FEAT' && picked.length && path.startsWith(start) && !path.includes('/', start.length),
  );
}

/** The options that they have picked in a feature, and the points that they have shared out. */
function pickedIn(
  { entry, key = '' }: HeroFeatureView,
  trait: TraitView | undefined,
  decisions: readonly DecisionView[],
): Picked[] {
  const options = new Map(within(trait?.choices).map((option) => [option.key, option]));
  const inside = decisions.filter(({ path }) =>
    path.includes(key ? `${entry}/${key}/` : `${entry}/`),
  );
  const chosen = inside
    .filter(({ of }) => of === 'OPTION')
    .flatMap(({ picked }) => picked)
    .flatMap((each) => options.get(each) ?? []);
  const points = inside.filter(({ of }) => of === 'INCREASE').flatMap(({ picked }) => picked);
  const name = [...new Set(points)]
    .map((each) => {
      const amount = points.filter((other) => other === each).length;
      return `+${amount} de ${ABILITY_NAMES[each as AbilityKey]?.name ?? each}`;
    })
    .join(' y ');
  return [...(name ? [{ key: 'points', name, text: '' }] : []), ...new Set(chosen)];
}

/**
 * The features of a character, from what they have learnt last to what they were born with. Their texts are in the
 * catalogue and not in the sheet, so they come when they come.
 */
export function outline(
  { numbers, build }: WholeHeroView,
  entryOf: (id: string) => EntryView | undefined,
): Told[] {
  const { features, decisions, background } = numbers;
  const ways = new Map(features.map((it) => [it, wayTo(it, decisions)]));
  const parentOf = (feat: HeroFeatureView) =>
    features.find((it) => it !== feat && ways.get(it)?.picked.includes(feat.entry ?? ''));
  return features
    .filter((it) => !ways.get(it))
    .map((it) => {
      const parent = it.kind === 'FEAT' ? parentOf(it) : undefined;
      const { kind, source, level } = parent ?? it;
      const where = isLearnt({ ...it, kind }) ? `${source} ${level}` : source;
      const trait = featuresOf(entryOf(it.entry ?? '')).find(({ key }) => key === (it.key ?? ''));
      const own = build.traits.find(({ id }) => id === it.key);
      const rank = isLearnt({ ...it, kind }) ? 100 + level : kind === 'OWN' ? 50 : 0;
      return {
        rank: rank + (kind === 'SUBCLASS' ? 0.5 : kind === 'FEAT' ? 10 : 0),
        key: [it.entry, it.key, it.source, it.name].join('/'),
        name: it.name,
        from:
          kind === 'OWN'
            ? ''
            : kind === 'FEAT'
              ? (background ?? 'Dote')
              : parent && parent.name !== it.name
                ? `${parent.name}, ${where}`
                : where,
        text: own?.text ?? trait?.text ?? '',
        picked: it.entry ? pickedIn(it, trait, decisions) : [],
      };
    })
    .sort((one, other) => other.rank - one.rank)
    .map(({ key, name, from, text, picked }) => ({ key, name, from, text, picked }));
}
