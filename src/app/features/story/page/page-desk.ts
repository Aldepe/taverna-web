import { Location, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CoverView,
  PageKind,
  PageResponse,
  PageStatus,
  PieceKind,
  PieceView,
  ReadersView,
  Weather,
} from '../../../core/api/models';
import { KINDS, statusName, statusesOf, WEATHERS } from '../../../core/story/kinds';
import { Atlas } from '../../../core/atlas/atlas';
import { CoverChange, Story } from '../../../core/story/story';
import { rowOf, titleForThePlayers } from '../../../core/story/story-state';
import { Icon } from '../../../shared/codex/icon';
import { Evening } from '../../../shared/dice/evening';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Line } from '../../../shared/forms/line';
import { smallAddress } from '../../../shared/images/address';
import { preparePicture, readImage } from '../../../shared/images/prepare-image';
import { Menu } from '../../../shared/menu';
import { Sort, Sorted } from '../../../shared/sort';
import { Emblem } from '../../../shared/story/emblem';
import { ShowButton } from '../../../shared/story/show-button';
import { type Named } from '../../../shared/writing/editor';
import { EncounterDesk } from '../encounter/encounter-desk';
import { FightingSheet } from '../encounter/fighting-sheet';
import { FromTheTable } from '../from-the-table';
import { Notice } from '../notice';
import { PageTies } from '../../../shared/ties/page-ties';
import { PageNotes } from '../notes/page-notes';
import { EntryOfPage } from './entry-of-page';
import { FaceChooser } from './face-chooser';
import { LinkPicker } from './link-picker';
import { PictureBox } from './picture-box';
import { PieceDesk } from './piece-desk';
import { inRows } from './rows';
import { SessionBar } from './session-bar';
import { Tags } from './tags';

/** What can be added at the end of a page, besides what a kind of page has on its own. */
const ADDITIONS: readonly { kind: PieceKind; name: string }[] = [
  { kind: 'TEXT', name: 'Texto' },
  { kind: 'NOTE', name: 'Nota' },
  { kind: 'SECRET', name: 'Secreto' },
  { kind: 'PICTURE', name: 'Imagen' },
  { kind: 'LINK', name: 'Enlace' },
];

/** A page while the DM prepares it: what the players will see, and in the margin what only the DM reads. */
@Component({
  selector: 'app-page-desk',
  imports: [
    ...[NgTemplateOutlet, RouterLink, Confirmation, Dialog, Emblem, Icon, Line, Menu, ShowButton],
    ...[FaceChooser, LinkPicker, PageNotes, PageTies, PictureBox, PieceDesk, SessionBar, Sort],
    ...[EncounterDesk, EntryOfPage, Evening, FightingSheet, Tags],
  ],
  templateUrl: './page-desk.html',
  styleUrl: './page-desk.scss',
})
export class PageDesk {
  readonly cover = input.required<CoverView>();
  readonly answer = input<PageResponse>();

  protected readonly story = inject(Story);
  private readonly atlas = inject(Atlas);
  /** The maps of the world where this place is. */
  protected readonly onMaps = computed(() => this.atlas.where(this.cover().id));
  protected readonly table = inject(FromTheTable);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  private readonly title = viewChild.required<Line>('title');
  private readonly removal = viewChild.required<Dialog>('removal');
  private readonly deletion = viewChild.required<Dialog>('deletion');
  private readonly links = viewChild.required<Dialog>('links');
  private readonly faces = viewChild.required<Dialog>('faces');

  protected readonly small = smallAddress;
  protected readonly statusName = statusName;
  protected readonly weathers = Object.entries(WEATHERS) as [Weather, string][];
  protected readonly additions = ADDITIONS;
  protected readonly kind = computed(() => KINDS[this.cover().kind]);
  /** The ones with a medal have their image in it, and nobody is going to see the one of an encounter. */
  protected readonly hasPicture = computed(
    () => !['PERSON', 'CREATURE', 'ENCOUNTER'].includes(this.cover().kind),
  );
  protected readonly possible = computed(() => statusesOf(this.cover().kind));
  protected readonly parent = computed(() => this.story.known().get(this.cover().parent ?? ''));
  protected readonly pieces = computed(() => this.answer()?.page.pieces ?? []);
  /** The goals, the tasks and the plan of a session go together above the rest. */
  protected readonly goals = computed(() => this.of('GOAL'));
  protected readonly tasks = computed(() => this.of('TASK'));
  protected readonly plan = computed(() =>
    this.cover().kind === 'SESSION' ? this.of('LINK') : [],
  );
  protected readonly rows = computed(() => {
    const apart = new Set([...this.goals(), ...this.tasks(), ...this.plan()]);
    return inRows(this.pieces().filter((piece) => !apart.has(piece)));
  });
  /** The same ones, one behind the other. */
  protected readonly flat = computed(() =>
    this.rows().flatMap(({ piece, notes }) => [piece, ...notes]),
  );
  protected readonly linked = computed(() => this.of('LINK').map(({ link }) => link!));
  protected readonly map = computed(() =>
    this.table.maps.value()?.find(({ id }) => id === this.cover().backstage?.map),
  );
  /** The row of the page among its sisters, to go up and down with the keyboard too. */
  protected readonly row = computed(() =>
    rowOf(this.story.covers(), this.cover().kind, this.cover().parent),
  );
  protected readonly place = computed(() =>
    this.row().findIndex(({ id }) => id === this.cover().id),
  );
  protected readonly hasOrder = computed(() =>
    ['ACT', 'CHAPTER', 'SCENE'].includes(this.cover().kind),
  );
  /** Where it can be: the acts for a chapter, the chapters for a scene, and other places for a place. */
  protected readonly homes = computed(() => {
    const kind = { CHAPTER: 'ACT', SCENE: 'CHAPTER', PLACE: 'PLACE' }[this.cover().kind as string];
    return this.story.covers().filter((each) => each.kind === kind && !this.isInside(each));
  });
  protected readonly mentions = computed(() =>
    (this.answer()?.mentionedIn ?? []).flatMap((id) => this.story.known().get(id) ?? []),
  );
  protected readonly names = computed(() => {
    type Name = (cover: CoverView) => string;
    const named = (how: Name, other: Name, without?: PageKind): Named[] =>
      this.story
        .covers()
        .filter(({ id, kind }) => id !== this.cover().id && !!KINDS[kind].path && kind !== without)
        .map((cover) => ({
          page: cover.id,
          name: how(cover),
          also: other(cover) === how(cover) ? undefined : other(cover),
          icon: KINDS[cover.kind].icon,
          colour: KINDS[cover.kind].colour,
          kind: KINDS[cover.kind].one,
        }));
    return {
      mine: named(({ title }) => title, titleForThePlayers),
      // They never get to know an encounter.
      theirs: named(titleForThePlayers, ({ title }) => title, 'ENCOUNTER'),
    };
  });

  protected readonly leaving = signal<PieceView | undefined>(undefined);
  protected readonly uploading = signal(false);

  constructor() {
    const state = inject(Location).getState() as { isNew?: boolean } | null;
    afterNextRender(() => {
      if (state?.isNew) {
        this.title().begin();
      }
    });
  }

  private of(kind: PieceKind): PieceView[] {
    return this.pieces().filter((piece) => piece.kind === kind);
  }

  private isInside(other: CoverView): boolean {
    for (let up: CoverView | undefined = other; up; up = this.story.known().get(up.parent ?? '')) {
      if (up.id === this.cover().id) {
        return true;
      }
    }
    return false;
  }

  // The cover

  protected readonly writeTitle = (title: string) => this.edit({ title });
  protected readonly writePlayersTitle = (playersTitle: string) => this.edit({ playersTitle });
  protected readonly writeTags = (tags: string[]) => this.edit({ tags });

  protected edit(change: CoverChange): void {
    void this.notice.try(this.story.edit(this.cover().id, change));
  }

  protected readonly asStatus = (status: string) => status as PageStatus;
  protected readonly asWeather = (weather: string) => weather as Weather;

  protected show(readers: ReadersView): void {
    void this.notice.try(this.story.show(this.cover().id, readers));
  }

  protected go(step: 1 | -1): void {
    const row = this.row().map(({ id }) => id);
    const after = step > 0 ? row[this.place() + 1] : row[this.place() - 2];
    void this.notice.try(this.story.move(this.cover().id, this.cover().parent, after));
  }

  protected moveTo(parent: string): void {
    const row = rowOf(this.story.covers(), this.cover().kind, parent || undefined);
    const last = row.at(-1)?.id;
    void this.notice.try(this.story.move(this.cover().id, parent || undefined, last));
  }

  protected readonly deletePage = async (): Promise<void> => {
    const { kind } = this.cover();
    const way = this.parent() ? this.story.way(this.parent()!.id) : undefined;
    const { path } = KINDS[kind];
    await this.story.delete(this.cover().id);
    await this.router.navigate(way ?? ['/campanas', this.story.campaign, ...(path ? [path] : [])]);
  };

  protected readonly chooseFace = async (image: string): Promise<void> => {
    await this.story.chooseFace(this.cover().id, image);
    this.faces().close();
  };

  // The pieces

  protected async add(kind: PieceKind): Promise<void> {
    if (kind === 'LINK') {
      this.links().open();
      return;
    }
    const adding = this.story.addPiece(this.cover().id, { kind });
    if (await this.notice.try(adding)) {
      this.goTo(await adding);
    }
  }

  protected async link(page: string): Promise<void> {
    this.links().close();
    await this.notice.try(this.story.addPiece(this.cover().id, { kind: 'LINK', link: page }));
  }

  protected async addPicture(files?: FileList | null): Promise<void> {
    if (files?.length) {
      this.uploading.set(true);
      const upload = async () =>
        this.story.addPicture(this.cover().id, '', await preparePicture(await readImage(files[0])));
      await this.notice.try(upload());
      this.uploading.set(false);
    }
  }

  /** The new one is ready to write in it, wherever it is. */
  private goTo(piece: string): void {
    let tries = 0;
    const look = () => {
      const box = document.querySelector<HTMLElement>(
        `[data-sort='${piece}'] :is([contenteditable], .title textarea)`,
      );
      if (box) {
        box.focus();
        box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else if (tries++ < 40) {
        setTimeout(look, 50);
      }
    };
    look();
  }

  protected sort({ id, after }: Sorted): void {
    void this.notice.try(this.story.movePiece(this.cover().id, id, after));
  }

  /** One place up or down among the ones that are with it. */
  protected step(piece: PieceView, group: readonly PieceView[], step: 1 | -1): void {
    const [all, other] = [this.pieces(), group[group.indexOf(piece) + step]];
    const after = step > 0 ? other : all[all.indexOf(other) - 1];
    this.sort({ id: piece.id, list: '', after: after?.id });
  }

  protected askToDelete(piece: PieceView): void {
    this.leaving.set(piece);
    const isEmpty = !piece.text && !piece.title && !piece.picture;
    if (isEmpty || piece.kind === 'LINK') {
      void this.notice.try(this.deletePiece());
    } else {
      this.deletion().open();
    }
  }

  protected readonly deletePiece = async (): Promise<void> => {
    await this.story.deletePiece(this.cover().id, this.leaving()!.id);
    this.deletion().close();
  };
}
