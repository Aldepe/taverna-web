import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NoteView, WriteNoteRequest } from '../../../core/api/models';
import { explain, reasonOf } from '../../../core/problems/problems';
import { KINDS } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Shield } from '../../../shared/codex/shield';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Line } from '../../../shared/forms/line';
import { Menu } from '../../../shared/menu';
import { Draft } from '../../../shared/writing/draft';
import { Editor, Named } from '../../../shared/writing/editor';
import { Marked } from '../../../shared/writing/marked';
import { Notice } from '../notice';
import { Clash } from '../page/clash';
import { Notes } from './notes';

type Body = Omit<WriteNoteRequest, 'version'>;

/** A note. It always says who can read it, because the DM reads all of them. */
@Component({
  selector: 'app-note-card',
  imports: [
    ...[DatePipe, RouterLink, Clash, Confirmation, Dialog, Editor, Icon, Line, Marked, Menu],
    Shield,
  ],
  template: `
    @let it = note();
    <header>
      <app-shield [name]="author()" [seed]="it.author" />
      <div>
        @if (withTitle()) {
          <h3>
            @if (canWrite()) {
              <app-line
                label="Título de la nota"
                hint="Sin título"
                [most]="120"
                [value]="it.title"
                [save]="writeTitle"
              />
            } @else {
              {{ it.title || 'Sin título' }}
            }
          </h3>
        }
        <p class="about">
          {{ notes.isMine(it) ? 'Tuya' : 'De ' + author() }} ·
          <span class="who">{{ readers() }}</span>
          @if (withTitle() && about(); as page) {
            · Sobre <a [routerLink]="story.way(page.id)">{{ page.title }}</a>
          }
        </p>
      </div>
      @if (notes.isMine(it) || notes.canDelete(it)) {
        <app-menu label="Más opciones de la nota">
          <ng-template let-close="close">
            @if (notes.isMine(it)) {
              <button type="button" class="choice" (click)="share(!it.shared); close()">
                <app-icon [name]="it.shared ? 'shut' : 'eye'" />
                {{ it.shared ? 'Dejar de compartirla' : 'Compartirla con la mesa' }}
              </button>
            }
            <button type="button" class="choice danger" (click)="close(); removal.open()">
              <app-icon name="close" /> Borrar…
            </button>
          </ng-template>
        </app-menu>
      }
    </header>
    @if (canWrite()) {
      @defer (on immediate) {
        <app-editor
          label="Nota"
          hint="Escribe aquí. Con @ nombras a alguien…"
          [text]="it.text"
          [names]="names()"
          (written)="writeText($event)"
          (finished)="draft.flush()"
          (visited)="visit($event)"
        />
      } @placeholder {
        <app-marked [text]="it.text" [way]="story.way" />
      }
    } @else {
      <app-marked [text]="it.text" [way]="story.way" />
    }
    @if (draft.clash()) {
      <app-clash (mine)="draft.keepMine(it.version)" (theirs)="takeTheirs()">
        {{ changer() }} ha cambiado esta nota mientras escribías.
      </app-clash>
    }
    @if (it.shared && it.changedBy && it.changedBy !== it.author) {
      <p class="last">
        {{ changer() }} la cambió el {{ it.changedAt | date: "d 'de' MMMM, H:mm" }}
      </p>
    }

    <app-dialog #removal title="¿Borrar la nota?">
      <ng-template>
        <app-confirmation action="Borrarla" [confirm]="remove" (cancelled)="removal.close()">
          {{ it.shared ? 'Desaparece para todos.' : 'Desaparece.' }} Se queda 30 días en la
          papelera.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: block;
      padding: 0.7rem 1rem 0.9rem;
      border: 1.5px solid color-mix(in srgb, var(--ink) 35%, transparent);
      background: color-mix(in srgb, var(--field) 80%, transparent);
    }

    :host(.wanted) {
      animation: wanted 2.4s;
    }

    @keyframes wanted {
      0%,
      60% {
        border-color: var(--gold);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--gold) 55%, transparent);
      }
    }

    header {
      display: flex;
      align-items: flex-start;
      gap: 0.7rem;

      > div {
        flex: 1;
        min-width: 0;
      }
    }

    app-shield {
      flex: none;
      width: 1.8rem;
      margin-top: 0.15rem;
    }

    h3 {
      font-size: 1.35rem;

      app-line {
        width: 100%;
      }
    }

    .about,
    .last {
      color: var(--soft);
      font-size: 1.05rem;
      line-height: 1.3;
    }

    .who {
      font-weight: 700;
    }

    app-editor,
    app-marked {
      margin-top: 0.4rem;
    }

    .last {
      margin-top: 0.5rem;
      font-style: italic;
    }
  `,
  host: { '[attr.id]': 'anchor()', '[class.wanted]': 'isWanted()' },
})
export class NoteCard {
  readonly note = input.required<NoteView>();
  readonly withTitle = input(true);

  protected readonly anchor = computed(() => `note-${this.note().id}`);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);
  /** Somebody has looked for it. */
  protected readonly isWanted = computed(() => this.fragment() === this.anchor());

  protected readonly story = inject(Story);
  protected readonly notes = inject(Notes);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  private readonly removal = viewChild.required<Dialog>('removal');

  protected readonly author = computed(() => this.nameOf(this.note().author));
  protected readonly changer = computed(() => this.nameOf(this.note().changedBy));
  protected readonly canWrite = computed(() => this.notes.canWrite(this.note()));
  protected readonly about = computed(() => this.story.known().get(this.note().page ?? ''));
  /** For a player it is the most important thing that a note can say. */
  protected readonly readers = computed(() => {
    const { shared, author } = this.note();
    const isOfTheDm = this.story.people().some((person) => person.dm && person.account === author);
    return shared
      ? 'La lee y la cambia toda la mesa'
      : this.story.dm()
        ? isOfTheDm
          ? 'Solo la lees tú'
          : 'No la ha compartido'
        : 'La leéis tú y tu DM';
  });
  protected readonly names = computed<Named[]>(() =>
    this.story
      .covers()
      .filter(({ kind }) => !!KINDS[kind].path)
      .map(({ id, kind, title }) => ({
        ...{ page: id, name: title, kind: KINDS[kind].one },
        ...{ icon: KINDS[kind].icon, colour: KINDS[kind].colour },
      })),
  );

  private now: Body = { title: '', text: '', shared: false };
  protected readonly draft = new Draft<Body>((body, version) => this.send(body, version));

  constructor() {
    const { nativeElement } = inject<ElementRef<HTMLElement>>(ElementRef);
    effect(() => {
      if (this.isWanted()) {
        nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
    effect(() => {
      const { title, text, shared, version } = this.note();
      if (!this.draft.isDirty) {
        this.now = { title, text, shared };
      }
      this.draft.rest(version);
    });
    inject(DestroyRef).onDestroy(() => {
      const { id } = this.note();
      void this.draft.flush().finally(() => this.story.forget(id));
    });
  }

  private nameOf(account?: string): string {
    const known = this.story.people().find((person) => person.account === account);
    return known?.name ?? 'Alguien que ya no está';
  }

  protected readonly writeTitle = (title: string) => this.write({ title });
  protected readonly writeText = (text: string) => this.write({ text });

  protected takeTheirs(): void {
    this.draft.keepTheirs(this.note().version);
    this.story.forget(this.note().id);
  }

  protected share(shared: boolean): void {
    this.write({ shared });
    void this.draft.flush();
  }

  private write(change: Partial<Body>): void {
    this.now = { ...this.now, ...change };
    this.draft.write(this.now);
  }

  private async send(body: Body, version: number): Promise<'done' | 'clash' | 'failed'> {
    try {
      await this.notes.write(this.note().id, { ...body, version });
      return 'done';
    } catch (problem) {
      if (reasonOf(problem) === 'NOTE_CHANGED') {
        return 'clash';
      }
      this.notice.say(explain(problem));
      return 'failed';
    }
  }

  protected readonly remove = async (): Promise<void> => {
    await this.notes.delete(this.note().id);
    this.removal().close();
  };

  protected visit(page: string): void {
    const way = this.story.way(page);
    if (way) {
      void this.router.navigate(way);
    }
  }
}
