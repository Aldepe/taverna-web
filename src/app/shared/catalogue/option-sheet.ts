import { Component, computed, effect, inject, input } from '@angular/core';
import {
  CastingView,
  ChoiceView,
  EntryView,
  HeroClassView,
  OptionView,
  TraitView,
} from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { subtitleOf } from '../../core/catalogue/words';
import {
  ABILITY_NAMES,
  AbilityKey,
  listed,
  metres,
  SKILL_NAMES,
  SkillKey,
  TRAINING,
} from '../../core/heroes/words';
import { Portrait } from '../codex/portrait';
import { RulesText } from './rules-text';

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
const LEVELS = Array.from({ length: 20 }, (_, i) => i);

const abilities = (some: readonly AbilityKey[]) =>
  listed(some.map((each) => ABILITY_NAMES[each].name));
const skills = (some: readonly SkillKey[]) => listed(some.map((each) => SKILL_NAMES[each]));
const training = (some: readonly string[]) =>
  some.length ? listed(some.map((each) => TRAINING[each] ?? each)) : 'ninguna';

/** All that somebody can choose from inside of a feature, also what is inside of what is chosen. */
const optionsOf = (choices: readonly ChoiceView[] = []): OptionView[] =>
  choices.flatMap(({ options = [] }) => options);

/** One of the things that a character is made of, as in the book: a class, a subclass, a species... */
@Component({
  selector: 'app-option-sheet',
  imports: [Portrait, RulesText],
  template: `
    @let it = entry();
    @if (titled()) {
      <header>
        <app-portrait [of]="{ name: it.name, emblem: emblem() }" />
        <div>
          <h2>{{ it.name }}</h2>
          <p class="kind">{{ subtitle() }}</p>
        </div>
      </header>
    }
    @if (lines().length) {
      <dl>
        @for (line of lines(); track line[0]) {
          <div>
            <dt>{{ line[0] }}</dt>
            <dd>{{ line[1] }}</dd>
          </div>
        }
      </dl>
    }
    @if (intro()) {
      <app-rules-text class="intro" [text]="intro()" />
    }
    @if (table(); as table) {
      <div class="table" tabindex="0" role="region" [attr.aria-label]="'Tabla de ' + it.name">
        <table>
          <thead>
            <tr>
              @for (head of table.heads; track $index) {
                <th scope="col">{{ head }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of table.rows; track $index) {
              <tr>
                @for (cell of row; track $index) {
                  <td>{{ cell }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
    <div class="flow">
      @for (feature of features(); track feature.key) {
        <section>
          <h3>
            {{ feature.name }}
            @if (hasLevels()) {
              <small>nivel {{ feature.level }}</small>
            }
          </h3>
          <app-rules-text [text]="feature.text" />
          @for (option of optionsOf(feature.choices); track option.key) {
            <details>
              <summary>{{ option.name }}</summary>
              <app-rules-text [text]="option.text" />
              @for (inner of optionsOf(option.choices); track inner.key) {
                <app-rules-text [lead]="inner.name" [text]="inner.text" />
              }
            </details>
          }
        </section>
      }
    </div>
  `,
  styles: `
    @use './sheet' as *;

    :host {
      display: block;
    }

    header {
      @include head;
    }

    .kind {
      @include kind;
    }

    dl {
      @include lines;

      margin-top: 1rem;
      font-size: 1.15rem;
      line-height: 1.35;
    }

    .intro {
      margin-top: 1rem;
      font-size: 1.2rem;
      line-height: 1.38;
    }

    .flow {
      @include flow;

      max-width: 44rem;
    }

    h3 small {
      margin-left: auto;
      color: var(--soft);
      font: italic 500 1rem/1 var(--text-font);
    }

    .table {
      margin-top: 1rem;
      overflow-x: auto;
      scrollbar-width: thin;
    }

    table {
      min-width: 100%;
      border-collapse: collapse;
      font-size: 1.02rem;
      line-height: 1.2;
      font-variant-numeric: lining-nums;
    }

    th,
    td {
      padding: 0.2rem 0.55rem 0.25rem 0.4rem;
      text-align: left;
      vertical-align: top;
    }

    th {
      border-bottom: 2px solid var(--gold);
      color: var(--red);
      vertical-align: bottom;
    }

    tbody tr:nth-child(odd) {
      background: color-mix(in srgb, var(--gold) 14%, transparent);
    }

    td:nth-child(2) {
      min-width: 14rem;
    }

    details {
      margin-top: 0.4rem;
      padding-left: 0.8rem;
      border-left: 3px solid color-mix(in srgb, var(--gold) 60%, transparent);
    }

    summary {
      font-weight: 700;
      cursor: pointer;
    }
  `,
})
export class OptionSheet {
  readonly entry = input.required<EntryView>();
  /** Its name may already be somewhere else. */
  readonly titled = input(true);

  private readonly catalogue = inject(Catalogue);
  protected readonly optionsOf = optionsOf;
  protected readonly emblem = computed(() => emblemOf(this.entry()));
  protected readonly hasLevels = computed(
    () => !!(this.entry().heroClass ?? this.entry().subclass),
  );
  protected readonly subtitle = computed(() => {
    const entry = this.entry();
    const ofClass = this.catalogue.entry(entry.subclass?.class ?? '')?.name;
    return ofClass ? `Subclase de ${ofClass.toLowerCase()}` : subtitleOf(entry);
  });

  protected readonly intro = computed(
    () => this.entry().subclass?.text ?? this.entry().feat?.text ?? '',
  );
  protected readonly features = computed<readonly TraitView[]>(() => {
    const { heroClass, subclass, species, background, feat } = this.entry();
    const own = (heroClass ?? subclass ?? species ?? background)?.features ?? [];
    // All of a feat is only one, and its text is already told. What is left is what there is to choose.
    const choices = optionsOf(feat?.choices);
    return choices.length
      ? [{ key: 'feat', level: 1, name: 'A elegir', text: '', choices: feat!.choices }]
      : own;
  });

  protected readonly lines = computed<(readonly [string, string])[]>(() => {
    const { heroClass, species, background, feat } = this.entry();
    if (heroClass) {
      return linesOfClass(heroClass);
    }
    if (species) {
      return [
        ['Tipo de criatura', species.creatureType],
        ['Tamaño', species.size],
        ['Velocidad', metres(species.speed)],
      ];
    }
    const lines: [string, string][] = [];
    if (background) {
      const feature = this.catalogue.entry(background.feat ?? '')?.name;
      lines.push(['Puede aumentar', abilities(background.abilities) || 'la que quieras']);
      lines.push(['Dote', feature ?? (background.feat ? '…' : 'una de origen, la que quieras')]);
      lines.push(['Habilidades', skills(background.skills)]);
      lines.push(['Herramientas', background.tools]);
      lines.push(['Equipo', background.equipment]);
    }
    if (feat?.requirements) {
      lines.push(['Hace falta', feat.requirements]);
    }
    return lines.filter(([, text]) => text);
  });

  protected readonly table = computed(() => {
    const { heroClass } = this.entry();
    return heroClass && tableOf(heroClass);
  });

  constructor() {
    effect(() => {
      this.catalogue.bring(this.entry().subclass?.class);
      this.catalogue.bring(this.entry().background?.feat);
    });
  }
}

function linesOfClass(it: HeroClassView): (readonly [string, string])[] {
  const { count, from } = it.skills;
  return (
    [
      ['Característica principal', abilities(it.primary)],
      ['Dado de golpe', `1d${it.die} por nivel`],
      ['Salvaciones', abilities(it.saves)],
      ['Habilidades', `${count} de ${from.length ? skills(from) : 'las que quieras'}`],
      ['Armas', training(it.weapons)],
      ['Armaduras', training(it.armor)],
      ['Herramientas', it.tools],
      ['Para empezar', it.equipment],
      ['Dificultad', it.complexity.toLowerCase()],
    ] as const
  ).filter(([, text]) => text);
}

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

/** What it gives in each level, in one look. */
function tableOf(it: HeroClassView): { heads: string[]; rows: string[][] } {
  const columns = [
    ...Object.entries(it.columns).map(([key, values]) => [COLUMNS[key] ?? key, values] as const),
    ...(it.casting ? magicOf(it.casting) : []),
  ];
  return {
    heads: ['Nivel', 'Rasgos', ...columns.map(([name]) => name)],
    rows: LEVELS.map((place) => [
      `${place + 1}`,
      it.features
        .filter(({ level }) => level === place + 1)
        .map(({ name }) => name)
        .join(', ') || '—',
      ...columns.map(([, values]) => `${values[place] || '—'}`),
    ]),
  };
}
