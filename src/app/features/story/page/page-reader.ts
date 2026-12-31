import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoverView, PageResponse, PieceView } from '../../../core/api/models';
import { Atlas } from '../../../core/atlas/atlas';
import { KINDS, statusName } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Evening } from '../../../shared/dice/evening';
import { Shield } from '../../../shared/codex/shield';
import { Wax } from '../../../shared/codex/wax';
import { address } from '../../../shared/images/address';
import { Emblem } from '../../../shared/story/emblem';
import { Marked } from '../../../shared/writing/marked';
import { PageNotes } from '../notes/page-notes';
import { PageTies } from '../../../shared/ties/page-ties';
import { longDay } from '../days';
import { EntryOfPage } from './entry-of-page';

/** A page in the diary of a player: what they have been shown of it, and what they write about it. */
@Component({
  selector: 'app-page-reader',
  imports: [
    ...[RouterLink, Emblem, EntryOfPage, Evening, Icon, Marked, PageNotes, PageTies, Shield, Wax],
  ],
  templateUrl: './page-reader.html',
  styleUrl: './page-reader.scss',
})
export class PageReader {
  readonly cover = input.required<CoverView>();
  readonly answer = input<PageResponse>();

  protected readonly story = inject(Story);
  private readonly atlas = inject(Atlas);
  protected readonly onMaps = computed(() => this.atlas.where(this.cover().id));
  protected readonly address = address;
  protected readonly longDay = longDay;
  protected readonly statusName = statusName;
  protected readonly kind = computed(() => KINDS[this.cover().kind]);
  protected readonly parent = computed(() => this.story.known().get(this.cover().parent ?? ''));
  protected readonly inside = computed(() =>
    this.story.covers().filter(({ parent }) => parent === this.cover().id),
  );
  private readonly pieces = computed(() => this.answer()?.page.pieces ?? []);
  protected readonly goals = computed(() => this.pieces().filter(({ kind }) => kind === 'GOAL'));
  protected readonly rest = computed(() => this.pieces().filter(({ kind }) => kind !== 'GOAL'));
  protected readonly mentions = computed(() =>
    (this.answer()?.mentionedIn ?? []).flatMap((id) => this.story.known().get(id) ?? []),
  );

  protected other({ link }: PieceView): CoverView | undefined {
    return this.story.known().get(link ?? '');
  }

  protected readonly kinds = KINDS;
}
