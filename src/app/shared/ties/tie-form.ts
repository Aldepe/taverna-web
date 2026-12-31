import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ReadersView, TieKind } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { NOBODY, Story } from '../../core/story/story';
import { endOf, Thing, Things } from '../../core/story/things';
import { idOf, TIE_KINDS, Ties } from '../../core/story/ties';
import { ShowButton } from '../story/show-button';
import { ThingDisc } from '../story/thing-disc';
import { Thread } from './threads';

/** What people usually write, with how it reads the other way round. */
const USUAL: Record<TieKind, readonly [string, string][]> = {
  FAMILY: [
    ['es el padre de', 'es hija de'],
    ['es la madre de', 'es hijo de'],
    ['es hermana de', 'es hermano de'],
    ['está casada con', 'está casado con'],
  ],
  COMMAND: [
    ['pertenece a', 'cuenta con'],
    ['manda en', 'está en manos de'],
    ['sirve a', 'tiene a su servicio a'],
    ['cuida de', 'está al cuidado de'],
  ],
  DEBT: [
    ['debe dinero a', 'espera el dinero de'],
    ['guarda un secreto de', 'tiene un secreto que sabe'],
    ['chantajea a', 'está en manos de'],
  ],
  FRIENDSHIP: [
    ['es amigo de', 'es amiga de'],
    ['confía en', 'tiene la confianza de'],
    ['debe la vida a', 'salvó a'],
  ],
  ENMITY: [
    ['odia a', 'es odiado por'],
    ['busca a', 'huye de'],
    ['desconfía de', 'no gusta a'],
  ],
  WHERE: [
    ['vive en', 'es la casa de'],
    ['está en', 'esconde'],
    ['nació en', 'vio nacer a'],
  ],
  STORY: [
    ['trata de', 'sale en'],
    ['encarga', 'es un encargo de'],
    ['abre', 'se abre con'],
  ],
};
const KINDS = Object.keys(TIE_KINDS) as TieKind[];
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es');

/** Writes what two things have to do with each other, as it reads from both sides. */
@Component({
  selector: 'app-tie-form',
  imports: [ShowButton, ThingDisc],
  template: `
    <form (submit)="$event.preventDefault(); save()">
      <fieldset class="kinds">
        <legend class="spoken">De qué tipo es</legend>
        @for (each of kinds; track each) {
          <label [style.--tone]="'light-dark(' + tones[each].day + ', ' + tones[each].night + ')'">
            <input
              type="radio"
              name="tie-kind"
              [checked]="kind() === each"
              (change)="kind.set(each)"
            />
            {{ tones[each].name }}
          </label>
        }
      </fieldset>

      <div class="line">
        <app-thing-disc [of]="from()" />
        <b>{{ from().name }}</b>
        <input
          #one
          data-first
          class="plain"
          list="tie-words"
          maxlength="60"
          autocomplete="off"
          placeholder="es el padre de…"
          [attr.aria-label]="'Qué tiene que ver ' + from().name + ' con lo otro'"
          [value]="words()"
          (input)="write(one.value)"
        />
        @if (to(); as other) {
          <app-thing-disc [of]="other" />
          <b>{{ other.name }}</b>
          @if (!old()) {
            <button type="button" class="quiet" (click)="other_.set('')">Otro</button>
          }
        } @else {
          <input
            #who
            class="plain"
            list="tie-things"
            maxlength="120"
            autocomplete="off"
            placeholder="quién o qué…"
            aria-label="Con quién o con qué"
            [value]="other_()"
            (input)="other_.set(who.value)"
          />
        }
      </div>
      <datalist id="tie-words">
        @for (each of usual(); track each[0]) {
          <option [value]="each[0]"></option>
        }
      </datalist>
      <datalist id="tie-things">
        @for (each of others(); track each.id) {
          <option [value]="each.name">{{ each.what }}</option>
        }
      </datalist>

      @if (to(); as other) {
        <label class="line back">
          <span
            >Al revés: <b>{{ other.name }}</b></span
          >
          <input
            #two
            class="plain"
            maxlength="60"
            autocomplete="off"
            [placeholder]="words() || 'es hija de…'"
            [value]="back()"
            (input)="back.set(two.value)"
          />
          <b>{{ from().name }}</b>
        </label>
        <p class="hint">Si lo dejas vacío, se lee igual desde los dos lados.</p>
      }

      @if (story.dm()) {
        <app-show-button
          what="esta relación"
          [readers]="readers()"
          [players]="story.players()"
          (changed)="readers.set($event)"
        />
      } @else {
        <label class="check">
          <input
            #all
            type="checkbox"
            [checked]="readers().everybody"
            (change)="readers.set({ everybody: all.checked, players: [] })"
          />
          Que lo sepan los demás jugadores
        </label>
        @if (!readers().everybody) {
          <p class="hint">Así solo lo sabéis tu DM y tú.</p>
        }
      }

      @if (problem()) {
        <p role="alert">{{ problem() }}</p>
      }
      <div class="actions">
        <button type="submit" [disabled]="busy() || !to() || !words().trim()">Guardar</button>
        @if (old()) {
          <button type="button" class="quiet danger" [disabled]="busy()" (click)="remove()">
            Borrarla
          </button>
        }
        <button type="button" class="quiet" (click)="done.emit()">Mejor no</button>
      </div>
    </form>
  `,
  styles: `
    .kinds {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 0.5rem;
      margin: 0;
      padding: 0;
      border: 0;

      label {
        padding: 0.15rem 0.8rem 0.25rem;
        border: 2px solid var(--tone);
        border-radius: 1rem;
        color: var(--tone);
        font-weight: 700;
        cursor: pointer;

        &:has(:checked) {
          color: var(--page);
          background: var(--tone);
        }

        &:has(:focus-visible) {
          outline: 3px solid var(--red);
          outline-offset: 2px;
        }
      }

      input {
        position: absolute;
        opacity: 0;
      }
    }

    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.7rem;

      app-thing-disc {
        --disc: 2.6rem;
      }

      .plain {
        flex: 1 1 10rem;
        min-width: 9rem;
      }
    }

    .back {
      font-weight: 400;
    }

    .hint {
      margin-top: -0.6rem;
      color: var(--soft);
      font-size: 1.05rem;
    }

    app-show-button {
      justify-self: start;
    }

    [role='alert'] {
      color: var(--red);
      font-weight: 700;
    }
  `,
})
export class TieForm {
  /** From whom it is written. */
  readonly of = input.required<Thing>();
  /** The one that is being changed, or nothing for a new one. */
  readonly thread = input<Thread>();
  readonly done = output();

  protected readonly story = inject(Story);
  private readonly ties = inject(Ties);
  private readonly things = inject(Things);

  protected readonly kinds = KINDS;
  protected readonly tones = TIE_KINDS;
  protected readonly busy = signal(false);
  protected readonly problem = signal('');

  protected readonly old = computed(() => this.thread()?.tie);
  protected readonly from = computed(() => {
    const old = this.old();
    return this.things.of(old ? idOf(old.from) : undefined) ?? this.of();
  });
  protected readonly kind = linkedSignal<TieKind>(() => this.old()?.kind ?? 'FAMILY');
  protected readonly words = linkedSignal(() => this.old()?.words ?? '');
  protected readonly back = linkedSignal(() => this.old()?.back ?? '');
  protected readonly readers = linkedSignal<ReadersView>(
    () => this.old()?.backstage?.readers ?? NOBODY,
  );
  protected readonly other_ = signal('');
  protected readonly usual = computed(() => USUAL[this.kind()]);

  /** Whoever comes with another title for the players is still one of them. */
  protected readonly others = computed(() =>
    [...this.things.all().values()]
      .filter(({ id, kind }) => id !== this.from().id && kind !== 'SESSION')
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
  );
  protected readonly to = computed(() => {
    const old = this.old();
    return old
      ? this.things.of(idOf(old.to))
      : this.others().find(({ name }) => plain(name) === plain(this.other_()));
  });

  /** If it is one of the usual ones, the other side writes itself. */
  protected write(words: string): void {
    const before = this.usual().find(([there]) => there === this.words());
    const now = this.usual().find(([there]) => there === words);
    this.words.set(words);
    if (now && (!this.back() || this.back() === before?.[1])) {
      this.back.set(now[1]);
    } else if (!now && this.back() === before?.[1]) {
      this.back.set('');
    }
  }

  protected save(): Promise<void> {
    const [old, to] = [this.old(), this.to()];
    const writing = {
      ...{ kind: this.kind(), words: this.words().trim(), back: this.back().trim() },
      readers: this.readers(),
    };
    return this.do(async () => {
      if (old) {
        await this.ties.write(old, writing);
      } else if (to) {
        await this.ties.add(endOf(this.from()), endOf(to), writing);
      }
    });
  }

  protected remove(): Promise<void> {
    return this.do(() => this.ties.delete(this.old()!.id));
  }

  private async do(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.problem.set('');
    try {
      await work();
      this.done.emit();
    } catch (problem) {
      this.problem.set(explain(problem));
    }
    this.busy.set(false);
  }
}
