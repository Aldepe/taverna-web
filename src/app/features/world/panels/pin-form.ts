import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Mark } from '../../../core/api/models';
import { MARKS, sourceOf } from '../../../shared/world/marks';
import { guessMark, Placing, World } from '../world';
import { Slip } from './slip';

const SIZES = ['Pequeño', 'Mediano', 'Grande'];
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es');

/** Puts a place on the map, which can be one of the story or a new one, or changes how it looks. */
@Component({
  selector: 'app-pin-form',
  imports: [Slip],
  template: `
    <app-slip [title]="old() ? world.nameOf(old()!.place) : 'Poner un lugar aquí'">
      <form (submit)="$event.preventDefault(); save()">
        @if (!old()) {
          <label for="pin-name">Qué lugar es</label>
          <input
            #box
            id="pin-name"
            class="plain"
            autocomplete="off"
            maxlength="120"
            list="pin-places"
            placeholder="Su nombre, o uno nuevo…"
            [value]="name()"
            (input)="name.set(box.value)"
          />
          <datalist id="pin-places">
            @for (each of others(); track each.id) {
              <option [value]="each.title"></option>
            }
          </datalist>
          <p class="hint" role="status">
            @if (name().trim()) {
              {{ page() ? 'Ya tiene su página.' : 'Se creará su página en la campaña.' }}
            } @else {
              Escribe el de una página que ya tengas, o uno nuevo.
            }
          </p>
        }
        <fieldset>
          <legend>Cómo se dibuja</legend>
          <div class="marks">
            @for (each of marks; track each) {
              <label [title]="names[each]">
                <input
                  type="radio"
                  name="mark"
                  [value]="each"
                  [checked]="mark() === each"
                  (change)="chosen.set(each)"
                />
                <img [src]="sourceOf(each)" [alt]="names[each]" draggable="false" />
              </label>
            }
          </div>
        </fieldset>
        <fieldset>
          <legend>Tamaño</legend>
          <div class="choices">
            @for (each of sizes; track each; let i = $index) {
              <label>
                <input
                  type="radio"
                  name="size"
                  [checked]="size() === i + 1"
                  (change)="size.set(i + 1)"
                />
                <span>{{ each }}</span>
              </label>
            }
          </div>
        </fieldset>
        @if (mark() === 'REGION') {
          <label for="pin-turn">Girar el nombre: {{ turn() }}°</label>
          <input
            #angle
            id="pin-turn"
            type="range"
            min="-90"
            max="90"
            step="5"
            [value]="turn()"
            (input)="turn.set(angle.valueAsNumber)"
          />
        }
        <div class="actions">
          <button type="submit" [disabled]="busy() || (!old() && !name().trim())">
            {{ old() ? 'Guardar' : 'Ponerlo' }}
          </button>
          @if (old()) {
            <button type="button" class="quiet" (click)="takeOut()">Quitarlo del mapa</button>
          }
        </div>
      </form>
    </app-slip>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.6rem;
    }

    label,
    legend {
      font-weight: 700;
    }

    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
    }

    .hint {
      margin-top: -0.3rem;
      color: var(--soft);
      font-size: 1.05rem;
    }

    .marks {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 0.2rem;
      margin-top: 0.3rem;

      label {
        display: grid;
        place-items: center;
        min-height: 2.75rem;
        border: 2px solid transparent;
        cursor: pointer;

        &:hover {
          background: color-mix(in srgb, var(--gold) 22%, transparent);
        }

        &:has(:checked) {
          border-color: var(--red);
          background: color-mix(in srgb, var(--gold) 32%, transparent);
        }

        &:has(:focus-visible) {
          outline: 3px solid var(--red);
        }
      }

      input {
        position: absolute;
        opacity: 0;
      }

      img {
        width: 2.5rem;
        border-radius: 4px;
        background: light-dark(transparent, #e6d7b0);
      }
    }

    .choices {
      display: flex;
      gap: 0.9rem;
      margin-top: 0.2rem;

      label {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        min-height: 2rem;
        font-weight: 600;
      }
    }

    input[type='range'] {
      width: 100%;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      margin-top: 0.4rem;
    }
  `,
})
export class PinForm {
  readonly of = input.required<Placing>();
  protected readonly world = inject(World);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  protected readonly marks = Object.keys(MARKS) as Mark[];
  protected readonly names = MARKS;
  protected readonly sizes = SIZES;
  protected readonly sourceOf = sourceOf;
  protected readonly busy = signal(false);

  protected readonly old = computed(() => this.world.map()?.pins.get(this.of().place ?? ''));
  protected readonly name = signal('');
  /** Until somebody chooses one, the drawing is the one that its name suggests. */
  protected readonly chosen = linkedSignal<Mark | undefined>(() => this.old()?.mark);
  protected readonly mark = computed(() => this.chosen() ?? guessMark(this.name()));
  protected readonly size = linkedSignal(() => this.old()?.size ?? 2);
  protected readonly turn = linkedSignal(() => this.old()?.turn ?? 0);

  /** The places of the story that are not on this map yet. */
  protected readonly others = computed(() => {
    const { pins, place } = this.world.map()!;
    return this.world.story
      .covers()
      .filter(({ id, kind }) => kind === 'PLACE' && !pins.has(id) && id !== place)
      .sort((a, b) => a.title.localeCompare(b.title, 'es'));
  });
  protected readonly page = computed(() =>
    this.others().find(({ title }) => plain(title) === plain(this.name())),
  );

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus({ preventScroll: true }));
  }

  protected async save(): Promise<void> {
    const { world } = this;
    const map = world.map()!;
    const { at } = this.of();
    this.busy.set(true);
    const work = async () => {
      const place =
        this.old()?.place ??
        this.page()?.id ??
        // What is on the map of a place is inside it.
        (await world.story.add('PLACE', this.name().trim(), map.place));
      await world.atlas.putPin(map.id, {
        ...{ place, x: at.x, y: at.y, mark: this.mark(), size: this.size() },
        turn: this.mark() === 'REGION' ? this.turn() : 0,
      });
    };
    if (await world.try(work())) {
      world.placing.set(undefined);
    }
    this.busy.set(false);
  }

  protected takeOut(): void {
    const { world } = this;
    const map = world.map()!;
    void world.try(world.atlas.takePinOut(map.id, this.of().place!));
    world.placing.set(undefined);
  }
}
