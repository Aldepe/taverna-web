import { Component, computed, inject } from '@angular/core';
import { signed } from '../../core/catalogue/words';
import { ABILITY_KEYS, ABILITY_NAMES, metres } from '../../core/heroes/words';
import { Portrait } from '../../shared/codex/portrait';
import { Making } from './making';

/** What there is of them until now. Each answer writes something more in it. */
@Component({
  selector: 'app-forming',
  imports: [Portrait],
  template: `
    <h2>Tu ficha</h2>
    @if (making.heroClass()) {
      <app-portrait [of]="{ name: making.name(), emblem: making.emblem() }" />
    } @else {
      <i class="nobody"></i>
    }
    <strong>{{ making.name() || 'Sin nombre' }}</strong>
    <p>{{ line() }}</p>
    <ul class="facts">
      @for (it of facts(); track it.name) {
        <li>
          <b [attr.data-is]="it.value">{{ it.value }}</b> <span>{{ it.name }}</span>
        </li>
      }
    </ul>
    <ul class="scores">
      @for (it of scores(); track it.key) {
        <li>
          <span>{{ it.short }}</span>
          <b>{{ it.score }}</b>
          <i>{{ it.modifier }}</i>
        </li>
      }
    </ul>
    <p class="tags">
      @for (name of features(); track name) {
        <span class="written">{{ name }}</span>
      }
    </p>
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      align-content: start;
      gap: 0.6rem;
      padding: 1.2rem 1rem 2rem;
      overflow: auto;
      border-left: 2px solid var(--gold);
      background: color-mix(in srgb, var(--gold) 14%, transparent);
      font-variant-numeric: lining-nums;
      text-align: center;
      scrollbar-width: thin;
    }

    h2 {
      color: var(--soft);
      font-size: 1.1rem;
    }

    app-portrait,
    .nobody {
      width: 5rem;
      aspect-ratio: 1;
    }

    app-portrait {
      border-width: 4px;
      animation: come 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
    }

    .nobody {
      border: 2.5px dashed color-mix(in srgb, var(--gold) 80%, transparent);
      border-radius: 50%;
    }

    strong {
      font: 750 1.45rem/1.1 var(--title-font);
      overflow-wrap: anywhere;
    }

    p {
      color: var(--soft);
      font-size: 1.05rem;
      font-style: italic;
      line-height: 1.2;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.35rem;
      width: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      justify-items: center;
      line-height: 1.12;
    }

    .facts li {
      padding: 0.25rem;
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 80%, transparent);
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--gold) 55%, transparent);
    }

    .facts b {
      font: 750 1.35rem/1.1 var(--title-font);
    }

    span {
      color: var(--soft);
      font-size: 0.95rem;
    }

    .scores li {
      padding: 0.15rem 0 0.25rem;
      border-top: 3px solid var(--red);
      background: color-mix(in srgb, var(--gold) 16%, transparent);

      span {
        color: var(--red);
        font-weight: 700;
      }

      b {
        font: 750 1.2rem/1.1 var(--title-font);
      }

      i {
        font-style: normal;
        font-weight: 700;
      }
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.35rem;

      span {
        padding: 0 0.65rem;
        border: 1.5px solid color-mix(in srgb, var(--gold) 75%, transparent);
        border-radius: 99px;
        color: var(--ink);
        background: color-mix(in srgb, var(--field) 70%, transparent);
        font-size: 1rem;
        font-style: normal;
      }
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: scale(0.4) rotate(-30deg);
      }
    }
  `,
})
export class Forming {
  protected readonly making = inject(Making);

  private readonly numbers = this.making.numbers;
  protected readonly line = computed(
    () =>
      [this.making.heroClass(), this.making.species(), this.making.background()]
        .flatMap((entry) => entry?.name ?? [])
        .join(' · ') || 'Todavía no es nadie',
  );
  protected readonly facts = computed(() => {
    const it = this.making.heroClass() ? this.numbers() : undefined;
    return [
      { name: 'PG', value: it?.hitPoints.total ?? '·' },
      { name: 'CA', value: it?.armorClass.total ?? '·' },
      { name: 'Velocidad', value: it ? metres(it.speed.total) : '·' },
    ];
  });
  protected readonly scores = computed(() => {
    const isAny = Object.keys(this.making.build().scores).length > 0;
    const all = new Map(this.numbers()?.abilities.map((it) => [it.ability, it]));
    return ABILITY_KEYS.map((key) => {
      const it = isAny ? all.get(key) : undefined;
      return {
        ...{ key, short: ABILITY_NAMES[key].short, score: it?.score.total ?? '·' },
        modifier: it ? signed(it.modifier) : '',
      };
    });
  });
  protected readonly features = computed(() => [
    ...new Set((this.numbers()?.features ?? []).map(({ name }) => name)),
  ]);
}
