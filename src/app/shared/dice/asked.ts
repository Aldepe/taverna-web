import { Component, computed, inject } from '@angular/core';
import { HeroRequestView } from '../../core/api/models';
import { Rolling } from '../../core/dice/rolling';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { whatFor } from '../../core/heroes/words';
import { Icon } from '../codex/icon';
import { Trying } from '../hero/trying';

interface Question {
  id: string;
  request: HeroRequestView;
  hero: string;
  name: string;
  what: string;
  why?: string;
}

/** The DM has asked this person for a roll. It is there until they do it, or until the DM does not want it any more. */
@Component({
  selector: 'app-asked',
  imports: [Icon],
  template: `
    @for (it of questions(); track it.id) {
      <section class="deed" role="alert">
        <app-icon name="dice" />
        <p>
          Tu DM te pide <strong>{{ it.what }}</strong>{{ it.why ? ' para ' + it.why : '' }}.
          @if (it.request.blind) {
            <small>A ciegas: solo tu DM sabrá lo que sale.</small>
          }
          @if (isSeveral()) {
            <small>Con {{ it.name }}.</small>
          }
        </p>
        <button type="button" class="small" (click)="roll(it)">Tirar</button>
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      justify-items: center;
    }

    .deed {
      display: flex;
      align-items: center;
      gap: 0.9rem;
      max-width: calc(100vw - 1.5rem);
      padding: 0.5rem 1rem;
      box-shadow:
        inset 0 0 0 3px var(--field),
        inset 0 0 0 4.5px var(--gold),
        0 8px 22px #0009;
      font-size: 1.2rem;
      line-height: 1.2;
      pointer-events: auto;
      animation: come 0.5s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    app-icon {
      flex: none;
      width: 2.1rem;
      color: var(--red);
      animation: shake 1.6s infinite;
    }

    strong {
      color: var(--red);
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1rem;
    }

    button {
      flex: none;
      min-height: 2.75rem;
    }

    // Over a small map it takes as little as it can.
    @media (max-width: 33rem) {
      .deed {
        padding: 0.35rem 0.8rem;
        font-size: 1.1rem;
      }

      app-icon {
        display: none;
      }
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: translateY(-1rem);
      }
    }

    @keyframes shake {
      10%,
      30% {
        transform: rotate(-14deg);
      }

      20%,
      40% {
        transform: rotate(14deg);
      }

      50% {
        transform: none;
      }
    }
  `,
})
export class Asked {
  private readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  private readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);

  protected readonly isSeveral = computed(() => this.heroes.mine().length > 1);
  protected readonly questions = computed<Question[]>(() => {
    const mine = new Set(this.heroes.mine().map(({ id }) => id));
    return this.heroes.requests().flatMap((request) =>
      request.waiting
        .filter((hero) => mine.has(hero))
        .map((hero) => ({
          ...{ id: `${request.id} ${hero}`, request, hero },
          name: this.characters.of(hero)?.name ?? '',
          what: whatFor(request.kind, request.key),
          why: request.label,
        })),
    );
  });

  protected roll({ request, hero, what }: Question): void {
    void this.trying.to(this.rolling.answer(request, hero, what));
  }
}
