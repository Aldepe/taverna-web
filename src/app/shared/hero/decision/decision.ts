import { Component, computed, effect, inject, input, output, resource } from '@angular/core';
import { DecisionView, EntryRowView, HeroNumbersView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { emblemOf } from '../../../core/catalogue/emblems';
import { featuresOf } from '../../../core/heroes/features';
import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  AbilityKey,
  LANGUAGES,
  SKILL_KEYS,
  SKILL_NAMES,
  SkillKey,
  TOOLS_APART,
} from '../../../core/heroes/words';
import { Beasts } from './beasts';
import { Card, Cards } from './cards';
import { Chip, Chips } from './chips';
import { Points } from './points';
import { SpellPicker } from './spell-picker';

/** What each kind of decision asks. */
const QUESTIONS: Record<DecisionView['of'], (amount: number) => string> = {
  OPTION: (amount) => (amount > 1 ? `Elige ${amount}` : 'Elige una opción'),
  SKILL: (amount) => (amount > 1 ? `Elige ${amount} habilidades` : 'Elige una habilidad'),
  EXPERTISE: (amount) => `¿En qué es pericia? Elige ${amount}`,
  TOOL: (amount) => (amount > 1 ? `Elige ${amount} herramientas` : 'Elige una herramienta'),
  SKILL_OR_TOOL: (amount) => `Elige ${amount} entre habilidades y herramientas`,
  LANGUAGE: (amount) => (amount > 1 ? `Elige ${amount} idiomas` : 'Elige un idioma'),
  MASTERY: (amount) => `¿Qué armas domina? Elige ${amount}`,
  FEAT: (amount) => (amount > 1 ? `Elige ${amount} dotes` : 'Elige una dote'),
  SPELL: (amount) => (amount > 1 ? `Elige ${amount} conjuros` : 'Elige un conjuro'),
  ABILITY: () => '¿Con qué característica?',
  INCREASE: (amount) => (amount > 1 ? `Reparte ${amount} puntos` : 'Suma un punto'),
  SUBCLASS: () => 'Elige una subclase',
  SIZE: () => '¿De qué tamaño es?',
  BEAST: (amount) => `¿Qué animales conoce? Elige ${amount}`,
};

const TOOL_QUESTIONS = {
  GAME: (amount: number) => (amount > 1 ? `Elige ${amount} juegos` : 'Elige un juego'),
  INSTRUMENT: (amount: number) =>
    amount > 1 ? `Elige ${amount} instrumentos` : 'Elige un instrumento',
  VEHICLE: (amount: number) => (amount > 1 ? `Elige ${amount} vehículos` : 'Elige un vehículo'),
};

const SIZES: Readonly<Record<string, string>> = { SMALL: 'Pequeño', MEDIUM: 'Mediano' };

const nameOf = (skill: string) => SKILL_NAMES[skill as SkillKey] ?? skill;

/** Something that a player has to choose, whatever it is. What there is to choose from is only a suggestion. */
@Component({
  selector: 'app-decision',
  imports: [Beasts, Cards, Chips, Points, SpellPicker],
  template: `
    @let it = decision();
    <header>
      <h3>{{ question() }}</h3>
      <p>
        {{ it.trait || it.source }}{{ it.trait && it.trait !== it.source ? ', ' + it.source : '' }}
        <b [class.done]="it.picked.length >= it.amount"
          >{{ it.picked.length }} de {{ it.amount }}</b
        >
      </p>
    </header>
    @switch (it.of) {
      @case ('SPELL') {
        <app-spell-picker [decision]="it" (changed)="picked.emit($event)" />
      }
      @case ('INCREASE') {
        <app-points [decision]="it" [numbers]="numbers()" (changed)="picked.emit($event)" />
      }
      @case ('BEAST') {
        <app-beasts [decision]="it" (changed)="picked.emit($event)" />
      }
      @case ('OPTION') {
        <app-cards
          [all]="options()"
          [picked]="it.picked"
          [amount]="it.amount"
          (changed)="picked.emit($event)"
        />
      }
      @case ('FEAT') {
        <app-cards
          [all]="entries()"
          [picked]="it.picked"
          [amount]="it.amount"
          (changed)="picked.emit($event)"
        />
      }
      @case ('SUBCLASS') {
        <app-cards
          [all]="entries()"
          [picked]="it.picked"
          [amount]="it.amount"
          (changed)="picked.emit($event)"
        />
      }
      @default {
        <app-chips
          [all]="chips()"
          [picked]="it.picked"
          [amount]="it.amount"
          [own]="it.of === 'LANGUAGE' || it.of === 'TOOL'"
          (changed)="picked.emit($event)"
        />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.6rem;
    }

    header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0 1rem;
    }

    h3 {
      color: var(--title);
      font-size: 1.35rem;
    }

    p {
      color: var(--soft);
      font-size: 1.08rem;
      font-style: italic;
    }

    b {
      margin-left: 0.5rem;
      padding: 0 0.6rem;
      border-radius: 99px;
      color: #fff8e2;
      background: #a01f18;
      font-size: 1rem;
      font-style: normal;
      font-variant-numeric: lining-nums;

      &.done {
        background: #24602f;
      }
    }
  `,
})
export class Decision {
  readonly decision = input.required<DecisionView>();
  readonly numbers = input.required<HeroNumbersView>();
  readonly picked = output<string[]>();

  private readonly catalogue = inject(Catalogue);
  protected readonly question = computed(() => {
    const { of, amount, which } = this.decision();
    const [kind, other] = which;
    return of === 'TOOL' && kind in TOOL_QUESTIONS && !other
      ? TOOL_QUESTIONS[kind as keyof typeof TOOL_QUESTIONS](amount)
      : QUESTIONS[of](amount);
  });

  /** What has to be looked for in the catalogue to be able to choose. */
  private readonly wanted = computed(() => {
    const { of, category, entry } = this.decision();
    switch (of) {
      case 'FEAT':
        return { kinds: ['FEAT' as const], categories: category ? [category] : [] };
      case 'SUBCLASS':
        return { kinds: ['SUBCLASS' as const], categories: entry ? [entry] : [] };
      case 'TOOL':
      case 'SKILL_OR_TOOL':
        return { kinds: ['EQUIPMENT' as const], categories: ['ARTISAN_TOOL', 'OTHER_TOOL'] };
      case 'MASTERY':
        return {
          kinds: ['EQUIPMENT' as const],
          categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'MARTIAL_MELEE', 'MARTIAL_RANGED'],
        };
      default:
        return undefined;
    }
  });
  private readonly found = resource({
    params: () => this.wanted(),
    loader: ({ params }) => this.catalogue.look(params),
    equal: (one, other) => JSON.stringify(one) === JSON.stringify(other),
  });
  private readonly rows = computed<readonly EntryRowView[]>(() =>
    this.found.hasValue() ? this.found.value() : [],
  );

  protected readonly entries = computed<Card[]>(() =>
    this.rows().map((row) => ({
      ...{ key: row.id, name: row.name, entry: row.id, emblem: emblemOf(row) },
      detail: [
        row.feat?.category !== 'FIGHTING_STYLE' && row.feat?.requirements,
        row.ruleset === '2014' && 'de 2014',
        row.inEnglish && 'en inglés',
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  );

  /** The texts of the options are in the entry that asks for them. */
  protected readonly options = computed<Card[]>(() => {
    const { options, entry, path } = this.decision();
    const texts = new Map<string, string>();
    const read = (choices: ReturnType<typeof featuresOf>[number]['choices'] = []): void =>
      choices.forEach(({ options: some = [] }) =>
        some.forEach((option) => {
          texts.set(option.key, option.text);
          read(option.choices);
        }),
      );
    featuresOf(this.catalogue.entry(entry ?? ''))
      .filter(({ key }) => path.includes(`/${key}/`) || !key)
      .forEach(({ choices }) => read(choices));
    return options.map(({ key, name }) => ({ key, name, text: texts.get(key) ?? '' }));
  });

  protected readonly chips = computed<Chip[]>(() => {
    const { of, which, options } = this.decision();
    const known = new Set(
      this.numbers()
        .skills.filter(({ check }) => check.grade && check.grade !== 'HALF')
        .map(({ skill }) => skill as string),
    );
    const skills = (keys: readonly string[]) =>
      keys.map((key) => ({ key, name: nameOf(key), known: known.has(key) }));
    const things = this.rows().map(({ id, name }) => ({ key: id, name }));
    const tools = (kinds: readonly string[]): Chip[] => {
      const isWanted = (kind: string) => !kinds.length || kinds.includes(kind);
      const single = this.rows().filter(({ equipment, english }) =>
        equipment?.category === 'ARTISAN_TOOL'
          ? isWanted('ARTISAN')
          : !kinds.length && !/^(gaming set|musical instrument)$/i.test(english),
      );
      const apart = Object.entries(TOOLS_APART).filter(([kind]) => isWanted(kind));
      return [
        ...single.map(({ id, name }) => ({ key: id, name })),
        ...apart.flatMap(([, names]) => names).map((name) => ({ key: name, name })),
      ];
    };
    switch (of) {
      case 'SKILL':
      case 'SKILL_OR_TOOL':
        return [...skills(which.length ? which : SKILL_KEYS), ...(of === 'SKILL' ? [] : tools([]))];
      case 'EXPERTISE': {
        const some = which.length ? which : [...known];
        return skills(some).map((chip) => ({ ...chip, known: false }));
      }
      case 'LANGUAGE':
        return LANGUAGES.flat().map((name) => ({ key: name, name }));
      case 'ABILITY':
        return (which.length ? (which as AbilityKey[]) : ABILITY_KEYS).map((key) => ({
          key,
          name: ABILITY_NAMES[key].name,
        }));
      case 'SIZE':
        return which.map((key) => ({ key, name: SIZES[key] ?? key }));
      case 'MASTERY': {
        // The weapons that they have are the ones that they are going to use.
        const mine = this.numbers().attacks.map(({ name }) => name);
        return [...things].sort(
          (one, other) => Number(mine.includes(other.name)) - Number(mine.includes(one.name)),
        );
      }
      case 'TOOL':
        return tools(which);
      default:
        return options;
    }
  });

  constructor() {
    effect(() => this.catalogue.bring(this.decision().entry));
  }
}
