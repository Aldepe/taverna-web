import { Component, computed, inject, input, output, signal } from '@angular/core';
import { CoverView, PageKind } from '../../../core/api/models';
import { KINDS, SECTIONS } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { scenesInOrder } from '../../../core/story/story-state';
import { Icon } from '../../../shared/codex/icon';
import { Emblem } from '../../../shared/story/emblem';
import { Notice } from '../notice';

const MOST = 8;
/** The ones that somebody usually needs in the middle of a scene go first. */
const NEW_ONES: readonly PageKind[] = [
  'PERSON',
  'PLACE',
  'DOCUMENT',
  'ITEM',
  'ENCOUNTER',
  'QUEST',
  'FACTION',
  'LORE',
];

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

/** Finds a page to put a link to it, or begins one that does not exist yet. */
@Component({
  selector: 'app-link-picker',
  imports: [Emblem, Icon],
  template: `
    <label for="link-name">{{ only() === 'SCENE' ? 'Qué escena' : 'Quién o qué' }}</label>
    <input
      #box
      id="link-name"
      data-first
      class="plain"
      autocomplete="off"
      maxlength="120"
      [placeholder]="only() === 'SCENE' ? 'Busca por el título…' : 'Un nombre…'"
      (input)="asked.set(box.value)"
      (keydown.enter)="pickFirst($event)"
    />
    <ul>
      @for (cover of found(); track cover.id) {
        <li>
          <button type="button" class="choice" (click)="picked.emit(cover.id)">
            <app-emblem [of]="cover" />
            <span>{{ cover.title }}</span>
            <small>{{ kinds[cover.kind].one }}</small>
          </button>
        </li>
      } @empty {
        <li class="none">No hay ninguna página que se llame así.</li>
      }
    </ul>
    @if (asked().trim() && !only()) {
      <p>Crear «{{ asked().trim() }}» como…</p>
      <div class="new">
        @for (kind of newOnes; track kind) {
          <button type="button" class="choice" [disabled]="busy()" (click)="create(kind)">
            <app-icon [name]="kinds[kind].icon" [style.background]="kinds[kind].colour" />
            {{ kinds[kind].one }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
    }

    label,
    p {
      font-weight: 700;
    }

    ul {
      display: grid;
      min-height: 11rem;
      margin: 0;
      padding: 0;
      align-content: start;
      list-style: none;
    }

    .choice {
      width: 100%;
      min-height: 3rem;

      span {
        flex: 1;
      }

      small {
        color: var(--soft);
        font-size: 1.05rem;
      }
    }

    app-emblem {
      flex: none;
      width: 2.2rem;
      height: 2.2rem;
    }

    .none {
      color: var(--soft);
    }

    .new {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));

      app-icon {
        width: 1.7rem;
        padding: 0.2rem;
        border-radius: 3px;
        color: #fff8e2;
      }
    }
  `,
})
export class LinkPicker {
  /** Where the link is going to be, which cannot lead to itself. */
  readonly page = input.required<string>();
  /** When it can only be of one kind. */
  readonly only = input<PageKind>();
  /** The ones that are already there. */
  readonly without = input<readonly string[]>([]);
  readonly picked = output<string>();

  private readonly story = inject(Story);
  private readonly notice = inject(Notice);

  protected readonly kinds = KINDS;
  protected readonly newOnes = NEW_ONES;
  protected readonly asked = signal('');
  protected readonly busy = signal(false);

  private readonly all = computed<readonly CoverView[]>(() => {
    const covers = this.story.covers();
    const only = this.only();
    const possible =
      only === 'SCENE'
        ? scenesInOrder(covers)
        : SECTIONS.filter((kind) => !only || kind === only)
            .flatMap((kind) => covers.filter((cover) => cover.kind === kind))
            .concat(only ? [] : scenesInOrder(covers));
    return possible.filter(({ id }) => id !== this.page() && !this.without().includes(id));
  });
  protected readonly found = computed(() => {
    const asked = plain(this.asked().trim());
    return this.all()
      .filter(({ title }) => plain(title).includes(asked))
      .slice(0, MOST);
  });

  /** The window closes, and the same key would press the button that opened it. */
  protected pickFirst(event: Event): void {
    event.preventDefault();
    const [first] = this.found();
    if (first && this.asked().trim()) {
      this.picked.emit(first.id);
    }
  }

  protected async create(kind: PageKind): Promise<void> {
    this.busy.set(true);
    const adding = this.story.add(kind, this.asked().trim());
    if (await this.notice.try(adding)) {
      this.picked.emit(await adding);
    }
    this.busy.set(false);
  }
}
