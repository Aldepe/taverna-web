import { Component, computed, inject, output, signal } from '@angular/core';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { ABILITY_KEYS, ABILITY_NAMES, SKILL_KEYS, SKILL_NAMES } from '../../core/heroes/words';
import { Portrait } from '../codex/portrait';
import { Figure } from '../forms/figure';
import { Trying } from '../hero/trying';

type Kind = 'SKILL' | 'SAVE' | 'ABILITY';

/** The DM asks one or several of them for a roll. */
@Component({
  selector: 'app-ask-form',
  imports: [Figure, Portrait],
  template: `
    <form (submit)="$event.preventDefault(); ask()">
      <p class="what">
        <select #what aria-label="Qué se tira" (change)="chosen.set(what.value)">
          <optgroup label="Habilidades">
            @for (key of skills; track key) {
              <option [value]="'SKILL ' + key" [selected]="chosen() === 'SKILL ' + key">
                {{ skillNames[key] }}
              </option>
            }
          </optgroup>
          <optgroup label="Salvaciones">
            @for (key of abilities; track key) {
              <option [value]="'SAVE ' + key" [selected]="chosen() === 'SAVE ' + key">
                Salvación de {{ abilityNames[key].name }}
              </option>
            }
          </optgroup>
          <optgroup label="Características">
            @for (key of abilities; track key) {
              <option [value]="'ABILITY ' + key" [selected]="chosen() === 'ABILITY ' + key">
                {{ abilityNames[key].name }}
              </option>
            }
          </optgroup>
        </select>
        <span>
          CD
          <app-figure
            label="Dificultad"
            hint="–"
            [value]="difficulty()"
            [least]="1"
            [most]="40"
            (changed)="difficulty.set($event)"
          />
        </span>
      </p>
      <input
        #why
        class="plain"
        maxlength="80"
        placeholder="Para qué, si quieres"
        aria-label="Para qué"
        [value]="reason()"
        (input)="reason.set(why.value)"
      />
      <div class="who" role="group" aria-label="A quién">
        @for (it of all(); track it.id) {
          <button
            type="button"
            [attr.aria-pressed]="has(it.id)"
            [title]="it.name"
            (click)="toggle(it.id)"
          >
            <app-portrait [of]="it" /> {{ it.name }}
          </button>
        } @empty {
          <p>Todavía nadie tiene personaje.</p>
        }
      </div>
      <label class="check">
        <input #blind type="checkbox" [checked]="isBlind()" (change)="isBlind.set(blind.checked)" />
        A ciegas: lo que sale solo lo sabes tú
      </label>
      <button type="submit" [disabled]="!asked().length">Pedirla</button>
    </form>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.6rem;
    }

    .what {
      display: flex;
      align-items: center;
      gap: 0.8rem;

      select {
        flex: 1;
        min-width: 0;
        min-height: 2.5rem;
      }

      span {
        flex: none;
        font-weight: 700;
      }

      app-figure {
        font: 750 1.3rem/1 var(--title-font);
      }
    }

    .plain {
      width: 100%;
      min-height: 2.4rem;
    }

    .who {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;

      button {
        gap: 0.4rem;
        min-height: 2.4rem;
        padding: 0 0.8rem 0 0.25rem;
        border: 1.5px solid var(--line);
        border-radius: 99px;
        outline: 0;
        color: var(--ink);
        background: var(--field);
        font-size: 1.05rem;
        text-shadow: none;

        &::after {
          display: none;
        }

        &[aria-pressed='true'] {
          color: #1f1a14;
          background: #e3b448;
        }

        &:focus-visible {
          outline: 3px solid var(--blue);
          outline-offset: 1px;
        }
      }

      app-portrait {
        width: 1.9rem;
        border-width: 2px;
      }
    }
  `,
})
export class AskForm {
  /** It has been asked for. */
  readonly done = output();

  private readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  private readonly trying = inject(Trying);
  protected readonly skills = [...SKILL_KEYS].sort((one, other) =>
    SKILL_NAMES[one].localeCompare(SKILL_NAMES[other], 'es'),
  );
  protected readonly skillNames = SKILL_NAMES;
  protected readonly abilities = ABILITY_KEYS;
  protected readonly abilityNames = ABILITY_NAMES;

  protected readonly chosen = signal('SKILL PERCEPTION');
  protected readonly difficulty = signal<number | undefined>(undefined);
  protected readonly reason = signal('');
  protected readonly isBlind = signal(false);
  /** Everybody, unless somebody has said that not. */
  private readonly left = signal<ReadonlySet<string>>(new Set());

  protected readonly all = computed(() =>
    this.heroes.all().flatMap(({ id }) => this.characters.of(id) ?? []),
  );
  protected readonly asked = computed(() =>
    this.all()
      .map(({ id }) => id)
      .filter((id) => !this.left().has(id)),
  );

  protected has(id: string): boolean {
    return !this.left().has(id);
  }

  protected toggle(id: string): void {
    this.left.update((left) => {
      const next = new Set(left);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected async ask(): Promise<void> {
    const [kind, key] = this.chosen().split(' ') as [Kind, string];
    const question = {
      ...{ kind, key, difficulty: this.difficulty(), blind: this.isBlind() },
      ...{ label: this.reason().trim() || undefined, characters: this.asked(), tokens: [] },
    };
    if (await this.trying.to(this.heroes.ask(question))) {
      this.done.emit();
    }
  }
}
