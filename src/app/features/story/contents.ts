import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CoverView, PageKind } from '../../core/api/models';
import { ALL_SHELVES, SHELVES } from '../../core/catalogue/shelves';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { classesOf } from '../../core/heroes/words';
import { CampaignInfo } from '../../core/story/campaign-info';
import { KINDS, roman, SECTIONS } from '../../core/story/kinds';
import { Story } from '../../core/story/story';
import { rowOf } from '../../core/story/story-state';
import { Icon } from '../../shared/codex/icon';
import { Portrait } from '../../shared/codex/portrait';
import { Sort, Sorted } from '../../shared/sort';
import { Notes } from './notes/notes';
import { Notice } from './notice';

/** Nobody writes one from nothing, so there is no list for them until there is one. */
const FROM_THE_CATALOGUE: readonly PageKind[] = ['CREATURE'];

interface Chapter {
  cover: CoverView;
  number: string;
  scenes: readonly CoverView[];
}

/** The index of a campaign. A player finds in it only what they know. */
@Component({
  selector: 'app-contents',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, Icon, Portrait, Sort],
  templateUrl: './contents.html',
  styleUrl: './contents.scss',
})
export class Contents {
  protected readonly story = inject(Story);
  protected readonly info = inject(CampaignInfo);
  protected readonly notes = inject(Notes);
  protected readonly heroes = inject(Heroes);
  protected readonly characters = inject(Characters);
  protected readonly classesOf = classesOf;
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);

  protected readonly home = ['/campanas', this.story.campaign];
  protected readonly kinds = KINDS;
  private readonly memory = `story-folded-${this.story.campaign}`;
  protected readonly folded = signal(remembered(this.memory));

  /** The chapters are numbered from the first to the last one, whatever act they are in. */
  protected readonly tree = computed(() => {
    const covers = this.story.covers();
    let number = 0;
    const chaptersIn = (act?: string): Chapter[] =>
      rowOf(covers, 'CHAPTER', act).map((cover) => ({
        cover,
        number: roman(++number),
        scenes: rowOf(covers, 'SCENE', cover.id),
      }));
    const acts = rowOf(covers, 'ACT').map((cover) => ({ cover, chapters: chaptersIn(cover.id) }));
    return { acts, chapters: chaptersIn(), scenes: rowOf(covers, 'SCENE') };
  });

  protected readonly sections = computed(() =>
    SECTIONS.map((kind) => ({
      ...KINDS[kind],
      kind,
      many: KINDS[kind].many,
      count: this.story.covers().filter((cover) => cover.kind === kind).length,
    })).filter(
      ({ kind, count }) => count || (this.story.dm() && !FROM_THE_CATALOGUE.includes(kind)),
    ),
  );
  /** The monsters are only for the DM. */
  protected readonly shelves = computed(() =>
    ALL_SHELVES.filter((shelf) => shelf !== 'MONSTERS' || this.story.dm()).map(
      (shelf) => SHELVES[shelf],
    ),
  );

  protected to(page: string): string[] {
    return [...this.home, 'pagina', page];
  }

  protected fold(chapter: string): void {
    this.folded.update((folded) => {
      const next = new Set(folded);
      if (!next.delete(chapter)) {
        next.add(chapter);
      }
      remember(this.memory, next);
      return next;
    });
  }

  protected async add(kind: PageKind, parent?: string): Promise<void> {
    const adding = this.story.add(kind, KINDS[kind].fresh, parent);
    if (await this.notice.try(adding)) {
      await this.router.navigate(this.to(await adding), { state: { isNew: true } });
    }
  }

  protected move({ id, list, after }: Sorted): void {
    void this.notice.try(this.story.move(id, list || undefined, after));
  }

  /** What only the DM needs to know about a page while preparing. */
  protected isShown({ backstage }: CoverView): boolean {
    return !!backstage && (backstage.readers.everybody || !!backstage.readers.players.length);
  }
}

function remembered(what: string): ReadonlySet<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(what) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function remember(what: string, folded: ReadonlySet<string>): void {
  try {
    localStorage.setItem(what, JSON.stringify([...folded]));
  } catch {
    // It lasts until the page is closed.
  }
}
