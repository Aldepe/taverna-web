import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { CoverView, FoundResponse, FragmentResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { KINDS } from '../../core/story/kinds';
import { Story } from '../../core/story/story';
import { Icon } from '../../shared/codex/icon';
import { Dialog } from '../../shared/dialog/dialog';
import { Emblem } from '../../shared/story/emblem';
import { Notes } from './notes/notes';

const PAUSE = 180;

interface Result {
  id: string;
  /** What was found is a page. */
  cover?: CoverView;
  /** What was found is a note about this one. */
  page?: string;
  title: string;
  kind: string;
  words: readonly FragmentResponse[];
}

/** Finds words in everything that this person can read. */
@Component({
  selector: 'app-search-dialog',
  imports: [Dialog, Emblem, Icon],
  template: `
    <app-dialog #dialog title="Buscar en la campaña" (closed)="forget()">
      <ng-template>
        <input
          #box
          data-first
          class="plain"
          type="search"
          role="combobox"
          aria-label="Qué buscas"
          aria-controls="found"
          autocomplete="off"
          maxlength="100"
          placeholder="Una palabra, un nombre…"
          [attr.aria-expanded]="found().length > 0"
          [attr.aria-activedescendant]="found().length ? 'found-' + chosen() : null"
          (input)="ask(box.value)"
          (keydown)="choose($event)"
        />
        <ul id="found" role="listbox" aria-label="Lo que se ha encontrado">
          @for (it of found(); track it.id) {
            <!-- The keyboard stays in the box, and from there it goes up and down this list. -->
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
            <li
              role="option"
              [id]="'found-' + $index"
              [attr.aria-selected]="$index === chosen()"
              (click)="go(it)"
              (pointermove)="chosen.set($index)"
            >
              @if (it.cover; as cover) {
                <app-emblem [of]="cover" />
              } @else {
                <app-icon name="draw" />
              }
              <div>
                <p class="title">
                  {{ it.title }} <small>{{ it.kind }}</small>
                </p>
                @if (it.words.length) {
                  <p class="words">
                    @for (part of it.words; track $index) {
                      @if (part.wanted) {
                        <mark>{{ part.text }}</mark>
                      } @else {
                        <span>{{ part.text }}</span>
                      }
                    }
                  </p>
                }
              </div>
            </li>
          }
        </ul>
        <p class="nothing" role="status">
          @if (problem()) {
            {{ problem() }}
          } @else if (asked() && !busy() && !found().length) {
            No aparece en ninguna página.
          }
        </p>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    input {
      width: 100%;
      min-height: 3rem;
      font-size: 1.35rem;
    }

    ul {
      display: grid;
      max-height: min(28rem, 60dvh);
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }

    li {
      display: flex;
      align-items: flex-start;
      gap: 0.9rem;
      padding: 0.5rem 0.6rem;
      cursor: pointer;

      &[aria-selected='true'] {
        background: color-mix(in srgb, var(--gold) 26%, transparent);

        small,
        .words {
          color: inherit;
        }
      }

      > div {
        min-width: 0;
      }
    }

    app-emblem,
    li > app-icon {
      flex: none;
      width: 2.6rem;
      margin-top: 0.15rem;
    }

    app-emblem[data-look='picture'] {
      height: 2.6rem;
    }

    li > app-icon {
      padding: 0.4rem;
      border-radius: 4px;
      color: #fff8e2;
      background: #4a463c;
    }

    .title {
      font-size: 1.25rem;
      font-weight: 700;
      line-height: 1.25;

      small {
        color: var(--soft);
        font-size: 1.05rem;
        font-weight: 500;
      }
    }

    .words {
      color: var(--soft);
      font-size: 1.1rem;
      line-height: 1.3;
    }

    mark {
      border-radius: 2px;
      color: #1f1a14;
      background: #f0cf7a;
    }

    .nothing:empty {
      display: none;
    }
  `,
})
export class SearchDialog {
  private readonly story = inject(Story);
  private readonly notes = inject(Notes);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  private readonly answer = signal<readonly FoundResponse[]>([]);
  protected readonly asked = signal('');
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly chosen = signal(0);
  private timer?: ReturnType<typeof setTimeout>;
  private questions = 0;

  /** With what is already known of each page and each note. */
  protected readonly found = computed<Result[]>(() =>
    this.answer().flatMap(({ page, note, words }) => {
      const cover = this.story.known().get(page ?? '');
      if (cover) {
        return { id: cover.id, cover, title: cover.title, kind: KINDS[cover.kind].one, words };
      }
      const written = this.notes.all().find(({ id }) => id === note);
      const about = this.story.known().get(written?.page ?? '');
      const otherwise = about ? `Sobre ${about.title}` : 'Sin título';
      return written
        ? {
            ...{ id: written.id, page: about?.id, kind: 'Nota', words },
            title: written.title === '' ? otherwise : written.title,
          }
        : [];
    }),
  );

  open(): void {
    this.dialog().open();
  }

  protected forget(): void {
    clearTimeout(this.timer);
    this.questions++;
    this.answer.set([]);
    this.asked.set('');
    this.problem.set('');
    this.busy.set(false);
  }

  protected ask(words: string): void {
    clearTimeout(this.timer);
    this.asked.set(words.trim());
    const question = ++this.questions;
    if (!words.trim()) {
      this.answer.set([]);
      this.busy.set(false);
      return;
    }
    this.busy.set(true);
    this.timer = setTimeout(() => void this.look(words, question), PAUSE);
  }

  /** The answers can arrive in another order, and only the last question matters. */
  private async look(words: string, question: number): Promise<void> {
    let [answer, problem]: [FoundResponse[], string] = [[], ''];
    try {
      answer = await this.story.search(words);
    } catch (error) {
      problem = explain(error);
    }
    if (question === this.questions) {
      this.answer.set(answer);
      this.problem.set(problem);
      this.chosen.set(0);
      this.busy.set(false);
    }
  }

  protected choose(event: KeyboardEvent): void {
    const found = this.found();
    if (!found.length) {
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: found.length - 1 }[event.key];
    if (step) {
      event.preventDefault();
      this.chosen.update((now) => (now + step) % found.length);
      document.getElementById(`found-${this.chosen()}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.go(found[this.chosen()]);
    }
  }

  protected go({ id, cover, page }: Result): void {
    this.dialog().close();
    // A note about a page is read in its margin, and the others are in the notebook.
    const way = this.story.way(cover?.id ?? page ?? '');
    void this.router.navigate(way ?? ['/campanas', this.story.campaign, 'notas'], {
      fragment: cover ? undefined : `note-${id}`,
    });
  }
}
