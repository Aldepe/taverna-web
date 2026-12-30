import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { CoverView, PageKind, PageMessage, PieceView } from '../../../core/api/models';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';

/** Something that the DM holds up in front of everybody. Each one puts it down when they have seen it. */
export interface Held {
  /** Where it is, or what it is. */
  page: string;
  /** Only a part of that page. */
  piece?: string;
}

/** Something of the scene that has already been held up, to look at it again. */
export interface KeptThing {
  it: Held;
  name: string;
  kind: 'picture' | PageKind;
}

/** These ones are places of the story, or only for the DM, and not things to hold up. */
const NEVER_HELD: readonly PageKind[] = ['ACT', 'CHAPTER', 'SCENE', 'SESSION', 'ENCOUNTER'];
/**
 * A page arrives just before the link that leads to it, and a scene just before it is on the screen. Until then nobody
 * knows whether it has to be held up. In milliseconds.
 */
const MOMENT = 250;
/** Something has just been shown if it was less than this ago, because the clock of the server can be another one. */
const RECENT = 4_000;

const when = ({ since = '' }: PieceView) => since;
const isRecent = (piece: PieceView) => Math.abs(Date.now() - Date.parse(when(piece))) < RECENT;

/**
 * What the players are being shown: the scene on the screen with what is in it, and what is held up in front of them.
 * The DM sees the same as them.
 */
@Injectable()
export class Showing {
  private readonly story = inject(Story);
  private readonly inFront = signal<Held | undefined>(undefined);
  /** What has arrived while the scene was already on the screen, which comes in in front of everybody. */
  private readonly fresh = signal<ReadonlySet<string>>(new Set());
  private readonly soon = new Map<string, ReturnType<typeof setTimeout>>();

  readonly scene = computed<CoverView | undefined>(() =>
    this.story.known().get(this.story.stage().scene ?? ''),
  );
  /** The DM can take it back while somebody is looking at it. */
  readonly held = computed(() => {
    const it = this.inFront();
    const isThere =
      this.story.known().has(it?.page ?? '') &&
      (!it?.piece || this.piecesOf(it.page).some(({ id }) => id === it.piece));
    return isThere ? it : undefined;
  });

  /** In the order in which they have been shown. The DM has all of them, and here only the ones that somebody sees. */
  private readonly pieces = computed(() =>
    this.piecesOf(this.scene()?.id ?? '').sort((one, other) =>
      when(one).localeCompare(when(other)),
    ),
  );
  readonly texts = computed(() =>
    this.pieces().filter(({ kind }) => kind === 'TEXT' || kind === 'SECRET'),
  );
  /** Whoever is in the shot. */
  readonly cast = computed(() =>
    this.pieces().flatMap((piece) => {
      const cover = this.story.known().get(piece.link ?? '');
      return cover?.kind === 'PERSON' ? [{ piece, cover }] : [];
    }),
  );
  readonly kept = computed(() =>
    this.pieces().flatMap((piece): KeptThing[] => {
      if (piece.kind === 'PICTURE') {
        const it = { page: this.scene()!.id, piece: piece.id };
        return [{ it, name: piece.title, kind: 'picture' }];
      }
      const cover = this.story.known().get(piece.link ?? '');
      return cover && cover.kind !== 'PERSON'
        ? [{ it: { page: cover.id }, name: titleForThePlayers(cover), kind: cover.kind }]
        : [];
    }),
  );

  constructor() {
    const news = this.story.news.subscribe((message) => this.hear(message));
    // Whoever comes when the scene is already on the screen only knows its name.
    const scene = computed(() => this.scene()?.id);
    effect(() => this.story.bring(scene()));
    inject(DestroyRef).onDestroy(() => {
      news.unsubscribe();
      this.soon.forEach((timer) => clearTimeout(timer));
    });
  }

  /** What the players see of a page. */
  piecesOf(page: string): PieceView[] {
    return (this.story.page(page)?.page.pieces ?? []).filter(({ since }) => !!since);
  }

  isFresh(piece: string): boolean {
    return this.fresh().has(piece);
  }

  hold(it: Held): void {
    this.inFront.set(it);
  }

  put(): void {
    this.inFront.set(undefined);
  }

  private hear({ page, isNew, newPieces }: PageMessage): void {
    const { cover, pieces } = page;
    if (this.story.dm()) {
      // Nothing is new for the DM, but the scene has to move for them too.
      this.freshen(pieces.filter((piece) => piece.since && isRecent(piece)));
      return;
    }
    const arrived = pieces.filter(({ id }) => newPieces.includes(id));
    if (cover.id === this.scene()?.id) {
      this.freshen(arrived);
      arrived.forEach((piece) => this.bringToTheScene(cover.id, piece));
      return;
    }
    const last = arrived.filter(({ kind }) => kind !== 'LINK').at(-1);
    if (isNew && !NEVER_HELD.includes(cover.kind)) {
      this.holdSoon({ page: cover.id });
    } else if (last) {
      this.holdSoon({ page: cover.id, piece: last.id });
    }
  }

  /** The texts are written and the people come in by themselves. Everything else is held up. */
  private bringToTheScene(scene: string, { id, kind, link }: PieceView): void {
    if (kind === 'PICTURE') {
      this.hold({ page: scene, piece: id });
    }
    if (link) {
      this.forget(link);
      if (this.story.known().get(link)?.kind !== 'PERSON') {
        this.hold({ page: link });
      }
    }
  }

  private holdSoon(it: Held): void {
    this.forget(it.page);
    const timer = setTimeout(() => {
      this.soon.delete(it.page);
      if (it.page !== this.scene()?.id) {
        this.hold(it);
      }
    }, MOMENT);
    this.soon.set(it.page, timer);
  }

  private forget(page: string): void {
    clearTimeout(this.soon.get(page));
    this.soon.delete(page);
  }

  private freshen(pieces: readonly PieceView[]): void {
    if (pieces.length) {
      this.fresh.update((fresh) => new Set([...fresh, ...pieces.map(({ id }) => id)]));
    }
  }
}
