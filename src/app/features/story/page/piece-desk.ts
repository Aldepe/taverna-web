import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CoverView, PieceView, ReadersView } from '../../../core/api/models';
import { explain, reasonOf } from '../../../core/problems/problems';
import { KINDS } from '../../../core/story/kinds';
import { Story, Writing } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { Icon } from '../../../shared/codex/icon';
import { Wax } from '../../../shared/codex/wax';
import { Line } from '../../../shared/forms/line';
import { address } from '../../../shared/images/address';
import { Menu } from '../../../shared/menu';
import { Emblem } from '../../../shared/story/emblem';
import { ShowButton } from '../../../shared/story/show-button';
import { Draft } from '../../../shared/writing/draft';
import { Editor, Named } from '../../../shared/writing/editor';
import { Marked } from '../../../shared/writing/marked';
import { Notice } from '../notice';
import { Clash } from './clash';

/** How each piece is called when somebody listens to the page. */
const NAMES: Record<PieceView['kind'], string> = {
  TEXT: 'Texto para los jugadores',
  NOTE: 'Nota tuya',
  SECRET: 'Secreto',
  PICTURE: 'Imagen',
  LINK: 'Enlace',
  GOAL: 'Objetivo',
  TASK: 'Tarea',
};

/** A part of a page while the DM prepares it. Everything in it is saved while it is written. */
@Component({
  selector: 'app-piece-desk',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Clash,
    Editor,
    Emblem,
    Icon,
    Line,
    Marked,
    Menu,
    ShowButton,
    Wax,
  ],
  templateUrl: './piece-desk.html',
  styleUrl: './piece-desk.scss',
  host: {
    '[class]': 'piece().kind',
    '[class.shown]': 'isShown()',
    '[class.done]': 'piece().done',
    role: 'group',
    '[attr.aria-label]': 'name()',
  },
})
export class PieceDesk {
  readonly piece = input.required<PieceView>();
  readonly page = input.required<CoverView>();
  /** Who can be mentioned, as the DM knows them and as the players do. */
  readonly names = input.required<{ mine: readonly Named[]; theirs: readonly Named[] }>();
  readonly isFirst = input(false);
  readonly isLast = input(false);
  /** One place up or down. */
  readonly moved = output<1 | -1>();
  readonly deleted = output();

  protected readonly story = inject(Story);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);

  protected readonly address = address;
  protected readonly theirTitle = titleForThePlayers;
  protected readonly name = computed(() => NAMES[this.piece().kind]);
  protected readonly isShown = computed(() => {
    const { readers } = this.piece().backstage ?? {};
    return !!readers && (readers.everybody || readers.players.length > 0);
  });
  /** What a link leads to. */
  protected readonly other = computed(() => this.story.known().get(this.piece().link ?? ''));
  protected readonly kindOfOther = computed(() => KINDS[this.other()?.kind ?? 'LORE']);
  protected readonly canBeShown = computed(() => {
    const { kind } = this.piece();
    const isForTheDm = kind === 'NOTE' || kind === 'TASK' || this.other()?.kind === 'ENCOUNTER';
    return !isForTheDm && this.page().kind !== 'SESSION';
  });
  protected readonly people = computed(() =>
    this.piece().kind === 'NOTE' ? this.names().mine : this.names().theirs,
  );

  private now: Writing = { title: '', cue: '', text: '' };
  protected readonly draft = new Draft<Writing>((writing, version) => this.send(writing, version));

  constructor() {
    effect(() => {
      const { title, text, backstage } = this.piece();
      if (!this.draft.isDirty) {
        this.now = { title, text, cue: backstage?.cue ?? '' };
      }
      this.draft.rest(backstage?.version ?? 0);
    });
    inject(DestroyRef).onDestroy(() => {
      const { id } = this.piece();
      void this.draft.flush().finally(() => this.story.forget(id));
    });
  }

  protected readonly writeTitle = (title: string) => this.write({ title });
  protected readonly writeCue = (cue: string) => this.write({ cue });
  protected readonly writeText = (text: string) => this.write({ text });

  private write(change: Partial<Writing>): void {
    this.now = { ...this.now, ...change };
    this.draft.write(this.now);
  }

  private async send(writing: Writing, version: number): Promise<'done' | 'clash' | 'failed'> {
    try {
      await this.story.write(this.page().id, this.piece().id, writing, version);
      return 'done';
    } catch (problem) {
      if (reasonOf(problem) === 'PIECE_CHANGED') {
        return 'clash';
      }
      this.notice.say(explain(problem));
      return 'failed';
    }
  }

  protected takeTheirs(): void {
    this.draft.keepTheirs(this.piece().backstage?.version ?? 0);
    this.story.forget(this.piece().id);
  }

  protected show(readers: ReadersView): void {
    void this.notice.try(this.story.showPiece(this.page().id, this.piece(), readers));
  }

  protected tick(done: boolean): void {
    void this.notice.try(this.story.tick(this.page().id, this.piece().id, done));
  }

  protected visit(page: string): void {
    const way = this.story.way(page);
    if (way) {
      void this.router.navigate(way);
    }
  }
}
