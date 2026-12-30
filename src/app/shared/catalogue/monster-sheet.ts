import { Component, computed, input } from '@angular/core';
import { MonsterView } from '../../core/api/models';
import {
  challengeOf,
  descriptionOf,
  DETAILS,
  legendaryOf,
  SECTIONS,
  signed,
  titleOf,
} from '../../core/catalogue/words';
import { Portrait } from '../codex/portrait';
import { Challenge } from './challenge';
import { RulesText } from './rules-text';
import { Scores } from './scores';

/** Everything about a monster, as in the book. */
@Component({
  selector: 'app-monster-sheet',
  imports: [Challenge, Portrait, RulesText, Scores],
  template: `
    @let it = monster();
    <header>
      <app-portrait [of]="{ name: name(), image: face(), emblem: it.emblem }" />
      <div>
        <h2>{{ name() }}</h2>
        <p class="kind">{{ description() }}</p>
      </div>
      <app-challenge [of]="it.challenge" />
    </header>
    <ul class="facts">
      <li>
        <b>{{ it.armorClass }}</b> <span>CA</span>
      </li>
      <li>
        <b>{{ it.hitPoints }}</b> <span>PG{{ it.hitDice && ' (' + it.hitDice + ')' }}</span>
      </li>
      <li>
        <b>{{ signed(it.initiative) }}</b> <span>Iniciativa</span>
      </li>
      <li class="wide">
        <b>{{ it.speed }}</b> <span>Velocidad</span>
      </li>
    </ul>
    <app-scores [of]="it.abilities" />
    <div class="flow">
      <dl>
        @for (line of lines(); track line[0]) {
          <div>
            <dt>{{ line[0] }}</dt>
            <dd>{{ line[1] }}</dd>
          </div>
        }
      </dl>
      @for (section of sections(); track section.name) {
        <section>
          <h3>{{ section.name }}</h3>
          @if (section.intro) {
            <p class="intro">{{ section.intro }}</p>
          }
          @for (feature of section.features; track $index) {
            <app-rules-text [lead]="titleOf(feature)" [text]="feature.text" />
          }
        </section>
      }
    </div>
  `,
  styleUrl: './monster-sheet.scss',
})
export class MonsterSheet {
  readonly name = input.required<string>();
  readonly monster = input.required<MonsterView>();
  /** Its own image, if it has one. */
  readonly face = input<string>();

  protected readonly signed = signed;
  protected readonly titleOf = titleOf;
  protected readonly description = computed(() => descriptionOf(this.monster()));
  protected readonly lines = computed(() => {
    const { details } = this.monster();
    return [
      ...DETAILS.flatMap(([detail, name]) => {
        const text = details[detail];
        return text ? [[name, text] as const] : [];
      }),
      ['Desafío', challengeOf(this.monster())] as const,
    ];
  });
  protected readonly sections = computed(() =>
    SECTIONS.flatMap(([section, name]) => {
      const features = this.monster()[section] ?? [];
      const intro = section === 'legendaryActions' ? legendaryOf(this.monster()) : '';
      return features.length ? [{ name, features, intro }] : [];
    }),
  );
}
