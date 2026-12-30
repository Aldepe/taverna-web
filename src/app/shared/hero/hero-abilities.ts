import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { AbilityView, CheckView, SkillView } from '../../core/api/models';
import { signed } from '../../core/catalogue/words';
import { Rolling } from '../../core/dice/rolling';
import { OwnHero } from '../../core/heroes/heroes';
import { ABILITY_NAMES, GRADES, SKILL_NAMES, SkillKey, whatFor } from '../../core/heroes/words';
import { Touching } from './touching';
import { Trying } from './trying';

const EDGES = { NONE: '', ADVANTAGE: 'con ventaja', DISADVANTAGE: 'con desventaja' } as const;

/** The names that do not fit in a sixth of a page. */
const SHORTER: Partial<Record<SkillKey, string>> = { ARCANA: 'C. arcano' };

/** The six abilities, each one with its saving throw and with the skills that need it. */
@Component({
  selector: 'app-hero-abilities',
  imports: [NgTemplateOutlet],
  template: `
    @if (small()) {
      <h2>Pruebas y salvaciones</h2>
      <ol class="small">
        @for (it of abilities(); track it.ability) {
          <li>
            <h3>{{ names[it.ability].short }}</h3>
            <button
              type="button"
              class="mod"
              [attr.aria-label]="names[it.ability].name + ', ' + signed(it.check.bonus.total)"
              (click)="check(it)"
            >
              {{ signed(it.modifier) }}
            </button>
            <button
              type="button"
              class="save"
              [class.good]="it.save.grade"
              [attr.aria-label]="
                'Salvación de ' + names[it.ability].name + ', ' + signed(it.save.bonus.total)
              "
              title="Salvación"
              (click)="save(it)"
            >
              <b>{{ signed(it.save.bonus.total) }}</b>
            </button>
          </li>
        }
      </ol>
      <ul class="all">
        @for (skill of skills(); track skill.skill) {
          <li><ng-container *ngTemplateOutlet="one; context: { $implicit: skill }" /></li>
        }
      </ul>
    } @else {
      <h2 class="spoken">Características y habilidades</h2>
      <ol [class.changing]="touching.isChanging()">
        @for (it of abilities(); track it.ability) {
          <li>
            <h3>{{ names[it.ability].name }}</h3>
            <button
              type="button"
              class="mod"
              [attr.aria-label]="names[it.ability].name + ', ' + signed(it.check.bonus.total)"
              (click)="check(it)"
            >
              {{ signed(it.modifier) }}
            </button>
            <button
              type="button"
              class="score"
              [attr.aria-label]="'Puntuación de ' + names[it.ability].name + ', ' + it.score.total"
              (click)="score(it)"
            >
              {{ it.score.total }}
            </button>
            <button type="button" class="save" [class.good]="it.save.grade" (click)="save(it)">
              Salvación <b>{{ signed(it.save.bonus.total) }}</b>
              @if (it.save.edge !== 'NONE') {
                <i [class.bad]="it.save.edge === 'DISADVANTAGE'" [title]="edges[it.save.edge]">{{
                  it.save.edge === 'ADVANTAGE' ? '▲' : '▼'
                }}</i>
              }
            </button>
            <ul>
              @for (skill of it.skills; track skill.skill) {
                <li><ng-container *ngTemplateOutlet="one; context: { $implicit: skill }" /></li>
              }
            </ul>
          </li>
        }
      </ol>
    }
    <ng-template #one let-skill>
      <button
        type="button"
        class="skill"
        [class.good]="skill.check.grade"
        [title]="title(skill)"
        (click)="roll(skill)"
      >
        <i class="dot" [class]="skill.check.grade ?? ''"></i>
        <span>{{ skill.name }}</span>
        @if (skill.check.edge !== 'NONE') {
          <i [class.bad]="skill.check.edge === 'DISADVANTAGE'">{{
            skill.check.edge === 'ADVANTAGE' ? '▲' : '▼'
          }}</i>
        }
        <b>{{ signed(skill.check.bonus.total) }}</b>
      </button>
    </ng-template>
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;
      container-type: inline-size;
    }

    ol {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 0.55rem;
      margin: 0;
      padding: 0;
      list-style: none;

      > li {
        display: grid;
        grid-template-columns: auto 1fr;
        align-content: start;
        column-gap: 0.5rem;
        min-width: 0;
        padding: 0.3rem 0.5rem 0.45rem;
        border: 1.5px solid var(--line);
        border-top: 5px solid var(--red);
        background: color-mix(in srgb, var(--field) 72%, transparent);
      }
    }

    h2:not(.spoken) {
      @include heading;
    }

    h3 {
      grid-column: 1 / -1;
      color: var(--red);
      font-size: 1.16rem;
      text-align: center;
    }

    button {
      @include bare;
    }

    .changing button {
      @include changing;
    }

    .mod {
      padding: 0 0.3rem;
      color: var(--title);
      font: 800 2.05rem/1.05 var(--title-font);
    }

    .score {
      justify-self: end;
      align-self: center;
      justify-content: center;
      width: 2.2rem;
      min-height: 2.2rem;
      padding: 0;
      border: 1.5px solid var(--gold);
      border-radius: 50%;
      font-weight: 700;
    }

    .save {
      grid-column: 1 / -1;
      justify-content: center;
      gap: 0.35rem;
      margin: 0.2rem 0 0.25rem;
      border-block: 1px solid color-mix(in srgb, var(--gold) 65%, transparent);
      border-radius: 0;
      font-size: 1.06rem;
      line-height: 1.5;

      b {
        font-weight: 700;
      }

      &.good {
        color: var(--green);
        font-weight: 700;
      }
    }

    ul {
      grid-column: 1 / -1;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .skill {
      gap: 0.35rem;
      width: 100%;
      font-size: 1.02rem;
      line-height: 1.35;

      span {
        flex: 1;
        min-width: 0;
      }

      b {
        font-weight: 600;
      }

      &.good b {
        color: var(--green);
        font-weight: 750;
      }
    }

    i {
      color: var(--green);
      font-size: 0.75em;
      font-style: normal;

      &.bad {
        color: var(--red);
      }
    }

    .dot {
      flex: none;
      width: 0.65rem;
      height: 0.65rem;
      border: 1.5px solid var(--soft);
      border-radius: 50%;

      &.PROFICIENT,
      &.EXPERT {
        border-color: var(--green);
        background: var(--green);
      }

      &.HALF {
        border-color: var(--green);
        background: linear-gradient(90deg, var(--green) 50%, transparent 50%);
      }

      &.EXPERT {
        box-shadow:
          0 0 0 1.5px var(--page),
          0 0 0 3px var(--green);
      }
    }

    // Next to the map: the six in a row, and all the skills under them.
    .small {
      gap: 0.3rem;

      > li {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        justify-items: stretch;
        padding: 0.1rem 0 0;
        border-top-width: 3px;
      }

      h3 {
        font-size: 0.98rem;
        line-height: 1.2;
      }

      .mod {
        justify-content: center;
        padding: 0;
        font-size: 1.35rem;
      }

      .save {
        margin: 0.1rem 0 0;
        border-bottom: 0;
        font-size: 1rem;
        line-height: 1.35;
      }
    }

    .all {
      display: grid;
      grid-auto-flow: column;
      grid-template-rows: repeat(9, auto);
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 0.7rem;
      margin-top: 0.5rem;

      .skill {
        line-height: 1.25;
      }
    }

    @container (max-width: 58rem) {
      ol:not(.small) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    @container (max-width: 26rem) {
      ol:not(.small) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class HeroAbilities {
  readonly hero = input.required<OwnHero>();
  /** Next to the map there is less room. */
  readonly small = input(false);

  protected readonly touching = inject(Touching);
  private readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly names = ABILITY_NAMES;
  protected readonly edges = EDGES;

  private readonly numbers = computed(() => this.hero().whole.numbers);
  protected readonly skills = computed(() =>
    this.numbers()
      .skills.map((skill) => ({
        ...skill,
        name: SHORTER[skill.skill] ?? SKILL_NAMES[skill.skill],
      }))
      .sort((one, other) => one.name.localeCompare(other.name, 'es')),
  );
  protected readonly abilities = computed(() =>
    this.numbers().abilities.map((it) => ({
      ...it,
      skills: this.skills().filter(({ ability }) => ability === it.ability),
    })),
  );

  protected title({ skill, check: { grade, edge } }: SkillView): string {
    return [SKILL_NAMES[skill], grade && GRADES[grade], EDGES[edge]].filter(Boolean).join(', ');
  }

  protected check({ ability, check }: AbilityView): void {
    this.touch('ABILITY', ability, check);
  }

  protected save({ ability, save }: AbilityView): void {
    this.touch('SAVE', ability, save);
  }

  protected roll({ skill, check }: SkillView): void {
    this.touch('SKILL', skill, check);
  }

  protected score({ ability, score }: AbilityView): void {
    const what = `Puntuación de ${ABILITY_NAMES[ability].name}`;
    this.touching.touch({ what, number: score, figure: 'SCORE', of: ability });
  }

  private touch(kind: 'ABILITY' | 'SAVE' | 'SKILL', key: string, { bonus }: CheckView): void {
    const what = whatFor(kind, key);
    const figure = kind === 'ABILITY' ? undefined : kind;
    this.touching.touch({ what, number: bonus, figure, of: key, as: signed }, () => {
      void this.trying.to(this.rolling.roll(this.hero().id, { kind, key }, what));
    });
  }
}
