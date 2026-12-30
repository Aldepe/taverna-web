import { Component, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { CoverView } from '../../core/api/models';
import { CampaignInfo } from '../../core/story/campaign-info';
import { statusName } from '../../core/story/kinds';
import { Story } from '../../core/story/story';
import { scenesInOrder } from '../../core/story/story-state';
import { Icon } from '../../shared/codex/icon';
import { Initial } from '../../shared/codex/initial';
import { Emblem } from '../../shared/story/emblem';
import { plain } from '../../shared/writing/marks';
import { longDay, today } from './days';
import { Notes } from './notes/notes';
import { Notice } from './notice';

const MOST = 6;
const EXCERPT = 140;

/** The front page of a campaign: what comes next, and what is not finished. */
@Component({
  selector: 'app-summary-page',
  imports: [RouterLink, Emblem, Icon, Initial],
  templateUrl: './summary-page.html',
  styleUrl: './summary-page.scss',
})
export class SummaryPage {
  protected readonly story = inject(Story);
  protected readonly info = inject(CampaignInfo);
  private readonly notes = inject(Notes);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);

  protected readonly home = ['/campanas', this.story.campaign];
  protected readonly longDay = longDay;
  protected readonly statusName = statusName;

  private of(kind: CoverView['kind']): CoverView[] {
    return this.story.covers().filter((cover) => cover.kind === kind);
  }

  /** The one that is being played, or the first one that is not over. A day that has gone by is not the next one. */
  protected readonly session = computed(() => {
    const open = this.story.known().get(this.story.stage().session ?? '');
    const pending = this.of('SESSION').filter(({ status }) => status !== 'DONE');
    const withDay = pending
      .filter(({ heldOn }) => heldOn && heldOn >= today())
      .sort((one, other) => one.heldOn!.localeCompare(other.heldOn!));
    return open ?? withDay[0] ?? pending.find(({ heldOn }) => !heldOn);
  });
  protected readonly isPlaying = computed(() => this.session()?.id === this.story.stage().session);
  protected readonly plan = computed(() => {
    const pieces = this.story.page(this.session()?.id ?? '')?.page.pieces ?? [];
    return pieces.flatMap(({ link }) => this.story.known().get(link ?? '') ?? []);
  });
  protected readonly drafts = computed(() =>
    scenesInOrder(this.story.covers())
      .filter(({ status }) => status === 'DRAFT')
      .slice(0, MOST),
  );
  protected readonly quests = computed(() =>
    this.of('QUEST').filter(({ status }) => status === 'OPEN'),
  );
  /** For a player: what they have been shown the last. */
  protected readonly last = computed(() =>
    [...this.story.covers()]
      .filter(({ kind, since }) => since && kind !== 'SESSION')
      .sort((one, other) => other.since!.localeCompare(one.since!))
      .slice(0, MOST),
  );
  /** For the DM: what the players have written the last. */
  protected readonly written = computed(() =>
    this.notes
      .all()
      .filter((note) => !this.notes.isMine(note) && plain(note.text).trim())
      .slice(0, 3)
      .map((note) => ({
        id: note.id,
        author: this.story.nameOf(note.author),
        page: this.story.known().get(note.page ?? ''),
        text: excerpt(plain(note.text)),
      })),
  );
  protected readonly isEmpty = computed(() => !this.story.covers().length);

  constructor() {
    const title = inject(Title);
    effect(() => {
      if (this.info.name()) {
        title.setTitle(`${this.info.name()} · Taverna`);
      }
    });
    // Its plan is inside the page.
    effect(() => {
      const session = this.session();
      if (session && this.story.dm()) {
        this.story.open(session.id);
      }
    });
  }

  protected async prepare(): Promise<void> {
    const adding = this.story.add('SESSION', `Sesión ${this.of('SESSION').length + 1}`);
    if (await this.notice.try(adding)) {
      await this.router.navigate([...this.home, 'pagina', await adding], {
        state: { isNew: true },
      });
    }
  }

  protected async begin(): Promise<void> {
    const adding = this.story.add('SCENE', 'Escena nueva');
    if (await this.notice.try(adding)) {
      await this.router.navigate([...this.home, 'pagina', await adding], {
        state: { isNew: true },
      });
    }
  }
}

const excerpt = (text: string): string =>
  text.length > EXCERPT ? `${text.slice(0, EXCERPT).trimEnd()}…` : text;
