import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Catalogue } from '../../core/catalogue/catalogue';
import { outline } from '../../core/heroes/features';
import { OwnHero } from '../../core/heroes/heroes';
import { defencesOf, movesOf, sensesOf, TRAINING } from '../../core/heroes/words';
import { RulesText } from '../catalogue/rules-text';

/** What they can do and what they are like. Each one says a little, and all of it when somebody touches it. */
@Component({
  selector: 'app-hero-features',
  imports: [RulesText],
  template: `
    <h2>Rasgos</h2>
    @if (lines().length) {
      <p class="lines">{{ lines().join(' · ') }}</p>
    }
    @for (it of features(); track it.key) {
      <article [class.open]="open().has(it.key)">
        <button type="button" [attr.aria-expanded]="open().has(it.key)" (click)="toggle(it.key)">
          <strong>{{ it.name }}</strong> <small>{{ it.from }}</small>
        </button>
        <div [attr.inert]="open().has(it.key) ? null : ''">
          @for (each of it.picked; track each.key) {
            @if (each.text) {
              <app-rules-text [lead]="each.name" [text]="each.text" />
            } @else {
              <p class="points">{{ each.name }}</p>
            }
          }
          <app-rules-text [text]="it.text" />
        </div>
      </article>
    }
    @if (training().length) {
      <dl>
        @for (line of training(); track line[0]) {
          <div>
            <dt>{{ line[0] }}</dt>
            <dd>{{ line[1] }}</dd>
          </div>
        }
      </dl>
    }
  `,
  styles: `
    @use './hero' as *;
    @use '../catalogue/sheet' as sheet;

    :host {
      display: block;
    }

    h2 {
      @include heading;
    }

    .lines {
      margin-bottom: 0.35rem;
      color: var(--green);
      font-size: 1.05rem;
      font-weight: 600;
      line-height: 1.25;
    }

    article {
      position: relative;
      margin-bottom: 0.3rem;

      > div {
        max-height: 2.7em;
        overflow: hidden;
        font-size: 1.05rem;
        line-height: 1.25;
        mask: linear-gradient(#000 1.6em, transparent 2.7em);
      }

      &.open > div {
        max-height: none;
        padding-bottom: 0.4rem;
        overflow: visible;
        mask: none;
        animation: open 0.3s;
      }
    }

    button {
      @include bare;

      display: block;
      width: 100%;
      padding: 0;
      line-height: 1.2;

      // All of it can be touched, also the text that is cut.
      &::before {
        content: '';
        position: absolute;
        inset: 0;
      }
    }

    .open button::before {
      display: none;
    }

    strong {
      font-size: 1.1rem;
      font-style: italic;
      font-weight: 750;
    }

    small {
      margin-left: 0.35rem;
      color: var(--soft);
      font-size: 0.95rem;
    }

    .points {
      color: var(--green);
      font-weight: 600;
    }

    dl {
      @include sheet.lines;

      margin-top: 0.6rem;
      font-size: 1.05rem;
      line-height: 1.3;
    }

    @keyframes open {
      from {
        opacity: 0.3;
      }
    }
  `,
})
export class HeroFeatures {
  readonly hero = input.required<OwnHero>();

  private readonly catalogue = inject(Catalogue);
  protected readonly open = signal<ReadonlySet<string>>(new Set());

  private readonly numbers = computed(() => this.hero().whole.numbers);
  protected readonly features = computed(() =>
    outline(this.hero().whole, (id) => this.catalogue.entry(id)),
  );
  protected readonly lines = computed(() => [
    ...sensesOf(this.numbers()),
    ...movesOf(this.numbers()),
    ...defencesOf(this.numbers()),
  ]);
  protected readonly training = computed(() => {
    const { armor, weapons, tools, languages } = this.numbers().training;
    const named = (some: readonly string[]) =>
      some.map((each) => TRAINING[each] ?? this.catalogue.entry(each)?.name ?? each).join(', ');
    return (
      [
        ['Armaduras', named(armor)],
        ['Armas', named(weapons)],
        ['Herramientas', tools.join(', ')],
        ['Idiomas', ['Común', ...languages].join(', ')],
      ] as const
    ).filter(([, text]) => text);
  });

  constructor() {
    effect(() => this.numbers().features.forEach(({ entry }) => this.catalogue.bring(entry)));
  }

  protected toggle(key: string): void {
    this.open.update((open) => {
      const next = new Set(open);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }
}
