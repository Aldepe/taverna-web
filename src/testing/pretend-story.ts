import {
  AddPageRequest,
  AddPieceRequest,
  AddTieRequest,
  ArrivalsRequest,
  ChooseSheetRequest,
  CoverBackstageView,
  CoverView,
  EditPageRequest,
  NoteView,
  PageKind,
  PageView,
  PieceBackstageView,
  PieceKind,
  PieceView,
  ReadersView,
  ShowEntryRequest,
  StageView,
  TieKind,
  TieView,
  TokenRollRequest,
  WriteTieRequest,
} from '../app/core/api/models';
import { LiveMessage } from '../app/core/live/live';
import { PretendAtlas } from './pretend-atlas';
import { PretendCatalogue } from './pretend-catalogue';
import { PretendEncounters } from './pretend-encounters';
import { PretendParty } from './pretend-party';

/** A page as the DM has it, with everything. */
type Page = Omit<PageView, 'cover' | 'pieces'> & {
  cover: Whole<CoverView, CoverBackstageView>;
  pieces: Piece[];
};
type Piece = Whole<PieceView, PieceBackstageView>;
type Whole<View, Backstage> = Omit<View, 'backstage'> & { backstage: Backstage };
type More = Partial<Omit<CoverView, 'backstage'>> &
  Partial<CoverBackstageView> & { pieces?: Piece[]; guests?: string[] };

/** What the server answers: a body, or why it does not do it. */
export interface Answered {
  body?: unknown;
  refused?: { status: number; reason: string };
}

interface TieMore {
  back?: string;
  kind?: TieKind;
  readers?: ReadersView;
}

const NOBODY: ReadersView = { everybody: false, players: [] };
export const everybody: ReadersView = { everybody: true, players: [] };
/** Long enough ago not to look like something that has just happened. */
const BEFORE = '2026-12-01T18:00:00Z';

const isShown = ({ everybody, players }: ReadersView) => everybody || players.length > 0;

/** A piece of a page. If it says who reads it, it was shown some time ago. */
export function piece(
  kind: PieceKind,
  id: string,
  {
    readers = NOBODY,
    cue = '',
    ...more
  }: Partial<PieceView & { readers: ReadersView; cue: string }> = {},
): Piece {
  const since = isShown(readers) ? BEFORE : undefined;
  return {
    ...{ id, kind, title: '', text: '', done: false, aside: false, since },
    ...more,
    backstage: { cue, readers, version: 0 },
  };
}

/**
 * The story of the server, for the tests of the web: enough of it to prepare a scene and show it. As the real one, a
 * player only gets what they have been shown. The rules have their own tests in the backend.
 */
export class PretendStory {
  readonly pages: Page[] = [];
  notes: NoteView[] = [];
  stage: StageView = {};
  /** What is said about it to whoever has the campaign open. */
  tell: (message: LiveMessage) => void = () => undefined;
  readonly catalogue: PretendCatalogue;
  readonly encounters: PretendEncounters;
  /** Nobody, until a test says who. */
  readonly party: PretendParty;
  readonly atlas: PretendAtlas;
  /** What everything has to do with everything, as the DM knows it. */
  ties: (TieView & { backstage: { readers: ReadersView; version: number } })[] = [];

  constructor(
    readonly me: string,
    readonly dm: boolean,
  ) {
    this.catalogue = new PretendCatalogue(dm);
    this.encounters = new PretendEncounters(this.catalogue, (page) => {
      const { title: name, entry: monster } = this.page(page)!.cover;
      return { name, monster };
    });
    this.encounters.tell = (message) => this.tell(message);
    this.party = new PretendParty(me, dm);
    this.party.tell = (message) => this.tell(message);
    this.atlas = new PretendAtlas(dm, (id) => this.isInTheirDiary(id));
    this.atlas.tell = (message) => this.tell(message);
  }

  add(kind: PageKind, id: string, title: string, more: More = {}): this {
    const { pieces = [], guests = [], playersTitle = '', tags = [], map, readers = NOBODY } = more;
    const cover = {
      ...{ id, kind, title, aside: false, focus: { x: 50, y: 50 } },
      ...{ done: more.done ?? 0, steps: more.steps ?? 0 },
      ...(isShown(readers) && { since: BEFORE }),
      ...(['CHAPTER', 'SCENE', 'ENCOUNTER', 'SESSION'].includes(kind) && {
        status: 'DRAFT' as const,
      }),
      ...(kind === 'QUEST' && { status: 'OPEN' as const }),
      ...(kind === 'SCENE' && { weather: 'DUST' as const }),
    };
    const { parent, picture, status, weather, heldOn, entry, emblem } = more;
    const known = { parent, picture, status, weather, heldOn, entry, emblem };
    this.pages.push({
      cover: {
        ...cover,
        ...(Object.fromEntries(Object.entries(known).filter(([, it]) => it)) as object),
        backstage: { playersTitle, tags, map, readers, version: 0 },
      },
      pieces,
      guests,
    });
    return this;
  }

  /** What two pages have to do with each other. */
  tie(
    id: string,
    [from, words, to]: [string, string, string],
    { back, kind = 'STORY', readers = NOBODY }: TieMore = {},
  ): this {
    const end = (it: string) => (this.page(it) ? { page: it } : { character: it });
    this.ties.push({
      ...{ id, from: end(from), to: end(to), words, back, kind, aside: false },
      backstage: { readers, version: 0 },
    });
    return this;
  }

  /** The DM shows a page, or a piece with its page and whatever it leads to. */
  show(page: string, id?: string, readers: ReadersView = everybody): void {
    const link = this.page(page)?.pieces.find((it) => it.id === id)?.link;
    if (link && isShown(readers)) {
      this.show(link, undefined, readers);
    }
    const since = isShown(readers) ? new Date().toISOString() : undefined;
    this.change(page, ({ cover, pieces, ...rest }) => ({
      ...rest,
      cover:
        !id || (isShown(readers) && !isShown(cover.backstage.readers))
          ? { ...cover, since, backstage: { ...cover.backstage, readers } }
          : cover,
      pieces: pieces.map((it) =>
        it.id === id ? { ...it, since, backstage: { ...it.backstage, readers } } : it,
      ),
    }));
  }

  present(scene?: string): void {
    if (scene && !isShown(this.page(scene)!.cover.backstage.readers)) {
      this.show(scene);
    }
    this.stage = { ...this.stage, scene };
    this.tell({ type: 'STAGE', stage: this.stage });
  }

  play(session?: string): void {
    this.stage = { ...this.stage, session };
    this.tell({ type: 'STAGE', stage: this.stage });
  }

  /** Somebody writes a note, or changes it. */
  write(note: NoteView): void {
    this.notes = [note, ...this.notes.filter(({ id }) => id !== note.id)];
    this.tell({ type: 'NOTE', note });
  }

  /** What is asked inside the campaign, such as "PUT /pages/door/readers". If it is about nothing of this, nothing. */
  answer(what: string, body: unknown, query = new URLSearchParams()): Answered | undefined {
    const [method, address] = what.split(' ');
    const [, place, id = '', part = '', piece = '', change = ''] = address.split('/');
    switch (place) {
      case 'story':
        return { body: { dm: this.dm, covers: this.covers(), stage: this.stage } };
      case 'stage':
        return this.setTheStage(id, body as StageView);
      case 'notes':
        return this.aboutNotes(method, id, body as NoteView);
      case 'atlas':
        return this.atlas.answer(method, address.split('/').slice(2), body);
      case 'ties':
        return this.aboutTies(method, id, (body ?? {}) as AddTieRequest & WriteTieRequest);
      case 'catalogue':
        return this.catalogue.answer(method, id, query, part);
      case 'entries':
        return this.catalogue.answerAboutEntries(method, id, body);
      case 'monsters':
        return this.catalogue.answerAboutMonsters(method, id, part, body);
      case 'shown-entries':
        return this.showEntry(body as ShowEntryRequest);
      case 'encounters':
        return this.encounters.answer(method, address.split('/').slice(2), body);
      case 'maps':
        if (part === 'tokens' && change === 'rolls') {
          this.party.rollForToken(piece, body as TokenRollRequest);
          return {};
        }
        return part === 'arrivals' ? this.encounters.bring(id, body as ArrivalsRequest) : undefined;
      case 'pages':
        return part === 'pieces'
          ? this.aboutPieces(method, id, piece, change, body)
          : this.aboutPages(method, id, part, body);
      default:
        return this.party.answer(method, address.split('/').slice(1), body);
    }
  }

  /** Changes a page, and says so to whoever is looking if it is another one for them. */
  change(id: string, how: (page: Page) => Page): void {
    const at = this.pages.findIndex(({ cover }) => cover.id === id);
    const before = this.seen(this.pages[at]);
    this.pages[at] = how(this.pages[at]);
    const now = this.seen(this.pages[at]);
    if (!now) {
      if (before) {
        this.tell({ type: 'PAGE_GONE', page: id });
      }
    } else if (JSON.stringify(now) !== JSON.stringify(before)) {
      const old = new Set(before?.pieces.map((it) => it.id));
      const newPieces = now.pieces.map((it) => it.id).filter((it) => !old.has(it));
      this.tell({ type: 'PAGE', page: now, isNew: !before, newPieces });
    }
  }

  page(id: string): Page | undefined {
    return this.pages.find(({ cover }) => cover.id === id);
  }

  private covers(): CoverView[] {
    return this.pages.flatMap((page) => this.seen(page)?.cover ?? []);
  }

  private isForMe({ everybody, players }: ReadersView): boolean {
    return this.dm || everybody || players.includes(this.me);
  }

  private seen(page: Page): PageView | undefined {
    const { backstage, ...cover } = page.cover;
    if (!this.isForMe(backstage.readers)) {
      return undefined;
    }
    const row = this.pages.filter(
      (it) => it.cover.kind === cover.kind && it.cover.parent === cover.parent,
    );
    const after = row
      .slice(0, row.indexOf(page))
      .filter((it) => this.isForMe(it.cover.backstage.readers))
      .at(-1)?.cover.id;
    if (this.dm) {
      return { ...page, after };
    }
    const parent = this.page(cover.parent ?? '');
    // The numbers of a monster are only for the DM, and so is who fights like one.
    const { entry, emblem } = cover;
    const isAMonster = cover.kind === 'CREATURE' || cover.kind === 'PERSON';
    return {
      ...{ after, guests: page.guests },
      cover: {
        ...cover,
        title: backstage.playersTitle || cover.title,
        entry: isAMonster ? undefined : entry,
        emblem: cover.kind === 'PERSON' ? undefined : emblem,
        parent: parent && this.isForMe(parent.cover.backstage.readers) ? cover.parent : undefined,
        aside: !backstage.readers.everybody,
      },
      pieces: page.pieces
        .filter((it) => this.isForMe(it.backstage.readers))
        .map(({ backstage: { readers }, ...it }) => ({ ...it, aside: !readers.everybody })),
    };
  }

  /** It is another page of their diary. Whoever already knew it gets it in front of them again. */
  private showEntry({ page, entry: id, readers }: ShowEntryRequest): Answered {
    const { kind, name, monster } = this.catalogue.entry(id)!;
    const before = this.pages.find(({ cover }) => cover.entry === id && cover.kind !== 'PERSON');
    if (!before) {
      const isAThing = kind === 'EQUIPMENT' || kind === 'MAGIC_ITEM';
      const what = monster ? 'CREATURE' : isAThing ? 'ITEM' : 'LORE';
      this.add(what, page, name, { entry: id, emblem: monster?.emblem });
    }
    const known = before?.cover.id ?? page;
    this.show(known, undefined, readers);
    this.tell({ type: 'PAGE', page: this.seen(this.page(known)!)!, isNew: true, newPieces: [] });
    return { body: { page: known } };
  }

  private setTheStage(what: string, { scene, session }: StageView): Answered {
    if (what === 'scene') {
      this.present(scene);
    } else {
      this.play(session);
    }
    return {};
  }

  private aboutPages(method: string, id: string, part: string, body: unknown): Answered {
    if (method === 'POST' && !id) {
      const { id: added, kind, title, parent } = body as AddPageRequest;
      this.add(kind, added, title, { parent });
      this.tell({ type: 'PAGE', page: this.seen(this.page(added)!)!, isNew: true, newPieces: [] });
      return {};
    }
    const page = this.page(id);
    const seen = page && this.seen(page);
    if (!seen) {
      return { refused: { status: 404, reason: 'PAGE_NOT_FOUND' } };
    }
    if (method === 'GET') {
      const mentions = (it: Page) =>
        it.pieces.some(({ link, text }) => link === id || text.includes(`(page:${id})`));
      const others = this.pages.filter((it) => mentions(it) && this.seen(it));
      return { body: { page: seen, mentionedIn: others.map(({ cover }) => cover.id) } };
    }
    if (method === 'DELETE') {
      this.pages.splice(this.pages.indexOf(page), 1);
      this.tell({ type: 'PAGE_GONE', page: id });
    } else if (part === 'readers') {
      this.show(id, undefined, body as ReadersView);
    } else if (part === 'sheet') {
      const { monster: entry } = body as ChooseSheetRequest;
      const emblem = this.catalogue.entry(entry ?? '')?.monster?.emblem;
      this.change(id, (it) => ({ ...it, cover: { ...it.cover, entry, emblem } }));
    } else if (part === 'place') {
      const { parent, after } = body as { parent?: string; after?: string };
      this.pages.splice(this.pages.indexOf(page), 1);
      const at = this.pages.findIndex(({ cover }) => cover.id === after);
      this.pages.splice(at + 1, 0, page);
      this.change(id, (it) => ({ ...it, cover: { ...it.cover, parent } }));
    } else if (!part) {
      return this.edit(id, body as EditPageRequest);
    }
    return {};
  }

  private edit(
    id: string,
    { playersTitle, tags, map, version, ...cover }: EditPageRequest,
  ): Answered {
    if (version !== this.page(id)!.cover.backstage.version) {
      return { refused: { status: 409, reason: 'PAGE_CHANGED' } };
    }
    this.change(id, (page) => ({
      ...page,
      cover: {
        ...page.cover,
        ...cover,
        backstage: { ...page.cover.backstage, playersTitle, tags, map, version: version + 1 },
      },
    }));
    return {};
  }

  private aboutPieces(
    method: string,
    page: string,
    id: string,
    part: string,
    body: unknown,
  ): Answered {
    const others = (it: Page) => it.pieces.filter((each) => each.id !== id);
    if (method === 'POST') {
      const { id: added, kind, cue, title, text, link } = body as AddPieceRequest;
      const fresh = piece(kind, added, { cue, title, text, link });
      this.change(page, (it) => ({ ...it, pieces: [...it.pieces, fresh] }));
    } else if (method === 'DELETE') {
      this.change(page, (it) => ({ ...it, pieces: others(it) }));
    } else if (part === 'readers') {
      this.show(page, id, body as ReadersView);
    } else if (part === 'place') {
      this.change(page, (it) => {
        const moved = it.pieces.find((each) => each.id === id)!;
        const pieces = others(it);
        const { after } = body as { after?: string };
        pieces.splice(pieces.findIndex((each) => each.id === after) + 1, 0, moved);
        return { ...it, pieces };
      });
    } else {
      return this.writePiece(page, id, body as AddPieceRequest & { version: number });
    }
    return {};
  }

  private writePiece(
    page: string,
    id: string,
    { version, cue, ...some }: Partial<AddPieceRequest & { done: boolean; version: number }>,
  ): Answered {
    const before = this.page(page)!.pieces.find((it) => it.id === id)!;
    if (version !== undefined && version !== before.backstage.version) {
      return { refused: { status: 409, reason: 'PIECE_CHANGED' } };
    }
    const { backstage } = before;
    const now = {
      ...before,
      ...some,
      backstage: { ...backstage, cue: cue ?? backstage.cue, version: backstage.version + 1 },
    };
    this.change(page, (it) => ({
      ...it,
      pieces: it.pieces.map((each) => (each.id === id ? now : each)),
    }));
    return {};
  }

  private isInTheirDiary(id: string): boolean {
    const page = this.page(id);
    return !page || this.isForMe(page.cover.backstage.readers);
  }

  private seenTie({ backstage, ...tie }: PretendStory['ties'][number]): TieView | undefined {
    const { everybody } = backstage.readers;
    const ends = [tie.from, tie.to].every(({ page }) => !page || this.isInTheirDiary(page));
    if (this.dm) {
      return { ...tie, backstage };
    }
    return ends && this.isForMe(backstage.readers) ? { ...tie, aside: !everybody } : undefined;
  }

  private aboutTies(
    method: string,
    id: string,
    { id: added, from, to, kind, words, back, readers }: AddTieRequest & WriteTieRequest,
  ): Answered {
    if (method === 'GET') {
      const mentions = this.pages.flatMap(({ cover, pieces }) =>
        this.dm ? pieces.flatMap(({ link }) => (link ? { from: cover.id, to: link } : [])) : [],
      );
      return { body: { ties: this.ties.flatMap((tie) => this.seenTie(tie) ?? []), mentions } };
    }
    const before = this.ties.find((tie) => tie.id === id);
    if (method === 'DELETE') {
      this.ties = this.ties.filter((tie) => tie !== before);
      this.tell({ type: 'TIE_GONE', tie: id });
      return {};
    }
    const tie = {
      ...{ id: added, from, to, aside: false },
      ...before,
      ...{ kind, words, back: back || undefined },
      backstage: { readers, version: (before?.backstage.version ?? -1) + 1 },
    };
    this.ties = [...this.ties.filter((each) => each !== before), tie];
    this.tell({ type: 'TIE', tie: this.dm ? tie : { ...tie, aside: !readers.everybody } });
    return {};
  }

  private aboutNotes(method: string, id: string, body: NoteView): Answered {
    if (method === 'GET') {
      return { body: this.notes };
    }
    const before = this.notes.find((note) => note.id === id);
    if (method === 'DELETE') {
      this.notes = this.notes.filter((note) => note !== before);
      this.tell({ type: 'NOTE_GONE', note: id });
    } else if (before && body.version !== before.version) {
      return { refused: { status: 409, reason: 'NOTE_CHANGED' } };
    } else {
      const changedAt = new Date().toISOString();
      const fresh = { author: this.me, version: -1 };
      const version = (before ?? fresh).version + 1;
      this.write({ ...fresh, ...before, ...body, version, changedAt, changedBy: this.me });
    }
    return {};
  }
}
