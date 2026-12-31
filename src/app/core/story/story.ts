import { computed, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { Api } from '../api/api';
import {
  addPage,
  addPicture,
  addPiece,
  chooseFace,
  chooseSheet,
  deletePage,
  deletePiece,
  editPage,
  getPage,
  getStory,
  listSecrets,
  movePage,
  movePiece,
  playSession,
  presentScene,
  removePicture,
  searchStory,
  showPage,
  showPiece,
  tickPiece,
  uploadPicture,
  writePiece,
} from '../api/functions';
import {
  AddPieceRequest,
  CoverView,
  EditPageRequest,
  FoundResponse,
  PageKind,
  PageMessage,
  PageResponse,
  PageView,
  PieceView,
  ReadersView,
  SecretResponse,
  StageView,
  StoryMessage,
} from '../api/models';
import { isAboutTheStory, Live, LiveMessage } from '../live/live';
import { newId } from '../new-id';
import { isACut, reasonOf } from '../problems/problems';
import { placed, without } from './story-state';

/** What can be changed of a cover. The version goes by itself. */
export type CoverChange = Partial<Omit<EditPageRequest, 'version'>>;
/** What is written in a piece. */
export type Writing = Pick<AddPieceRequest, 'title' | 'cue' | 'text'>;
/** An image that the browser has already made lighter, with a small one for the lists. */
export interface Picture {
  image: Blob;
  small: Blob;
}

export const NOBODY: ReadersView = { everybody: false, players: [] };
export const EVERYBODY: ReadersView = { everybody: true, players: [] };

/** Before asking again when the server cannot be reached, in milliseconds. */
const AGAIN = 2_500;

const LIST = new Intl.ListFormat('es');

const wait = (time: number) => new Promise<void>((done) => setTimeout(done, time));

/**
 * The story of a campaign, as whoever is looking knows it. For a player it only has what they have been shown, because
 * the server does not send anything else.
 *
 * The messages come in order and each one brings the whole page, so the last one is always the good one. What is heard
 * while something is being asked for goes after the answer, and that is enough to never be left with something old.
 */
@Injectable()
export class Story implements OnDestroy {
  private readonly api = inject(Api);
  private readonly live = inject(Live);

  readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;
  /** Where a page is, if this person knows it. */
  readonly way = (page: string): string[] | undefined =>
    this.known().has(page) ? ['/campanas', this.campaign, 'pagina', page] : undefined;

  private readonly index = signal<readonly CoverView[] | undefined>(undefined);
  private readonly role = signal(false);
  private readonly onStage = signal<StageView>({});
  private readonly opened = signal<ReadonlyMap<string, PageResponse>>(new Map());
  private readonly lost = signal<ReadonlySet<string>>(new Set());
  private readonly failure = signal<unknown>(undefined);
  private readonly unsaved = signal(0);
  private readonly outOfReach = signal(false);
  /** What the server did not want to save, and is still only on the screen. */
  private readonly rejected = signal<ReadonlySet<string>>(new Set());

  readonly ready = computed(() => !!this.index());
  /** Why it could not be opened. */
  readonly problem = this.failure.asReadonly();
  readonly dm = this.role.asReadonly();
  readonly people = this.live.people;
  readonly players = computed(() => this.people().filter(({ dm }) => !dm));
  /** All the pages. The ones of the same row are in their order. */
  readonly covers = computed(() => this.index() ?? []);
  readonly known = computed(() => new Map(this.covers().map((cover) => [cover.id, cover])));
  readonly stage = this.onStage.asReadonly();
  /** Only the identifiers, to notice when a page appears or goes away. */
  readonly acquaintances = computed(() =>
    this.covers()
      .map(({ id }) => id)
      .sort()
      .join(),
  );
  /** How what has been written is doing. */
  readonly saving = computed(() => {
    if (this.unsaved()) {
      return this.outOfReach() ? 'waiting' : 'saving';
    }
    return this.rejected().size ? 'rejected' : 'saved';
  });

  /** What has just changed, for whoever wants to show it and not only its result. */
  readonly news = new Subject<PageMessage>();

  private heard?: StoryMessage[];
  private loads = 0;
  /** The pages that are being asked for, with what has been heard about each one meanwhile. */
  private readonly asked = new Map<string, { page?: PageView }>();
  /** What is saved about the same thing goes in order: each time needs the version that the last one left. */
  private readonly turns = new Map<string, Promise<unknown>>();
  private closed = false;

  constructor() {
    this.live.messages.subscribe((message) => this.hear(message));
    this.live.inside.subscribe(() => void this.load());
    this.live.refused.subscribe((problem) => this.failure.set(problem));
  }

  ngOnDestroy(): void {
    this.closed = true;
  }

  nameOf(account: string): string {
    return this.live.nameOf(account);
  }

  /** What has to be said of something that is not for everybody. Only the DM gets to know for whom. */
  whisper({ aside, backstage }: { aside: boolean; backstage?: { readers: ReadersView } }): string {
    const names = (backstage?.readers.players ?? []).map((id) => this.nameOf(id));
    if (names.length) {
      return `Solo lo ve${names.length > 1 ? 'n' : ''} ${LIST.format(names)}.`;
    }
    return aside ? 'Esto no lo ven todos.' : '';
  }

  /** A page with what is inside, if it has already come. Whoever shows it has to open it before. */
  page(id: string): PageResponse | undefined {
    return this.opened().get(id);
  }

  /** Whether it was asked for and there is no such page for this person. */
  isLost(id: string): boolean {
    return this.lost().has(id);
  }

  /**
   * Asks for a page. It has to be called inside an effect, and then it asks again when somebody gets to know another
   * page, because a name that was only a word can be a way to go there now.
   */
  open(id: string): void {
    if (this.ready()) {
      this.acquaintances();
      void this.ask(id);
    }
  }

  /** Asks for it only if it is not here. After that, the messages are enough to know what is written in it. */
  bring(id: string | undefined): void {
    if (id && this.ready() && !untracked(() => this.opened().has(id))) {
      void this.ask(id);
    }
  }

  private async ask(id: string): Promise<void> {
    const asking: { page?: PageView } = {};
    this.asked.set(id, asking);
    try {
      const { campaign } = this;
      const answer = await this.api.invoke(getPage, { campaign, page: id });
      if (this.asked.get(id) === asking) {
        this.keep(id, asking.page ? { ...answer, page: asking.page } : answer);
      }
    } catch (problem) {
      if (reasonOf(problem) === 'PAGE_NOT_FOUND' && this.asked.get(id) === asking) {
        this.lost.update((lost) => new Set(lost).add(id));
      }
    } finally {
      if (this.asked.get(id) === asking) {
        this.asked.delete(id);
      }
    }
  }

  private keep(id: string, answer: PageResponse): void {
    this.opened.update((pages) => new Map(pages).set(id, answer));
    if (this.lost().has(id)) {
      this.lost.update((lost) => new Set([...lost].filter((each) => each !== id)));
    }
  }

  // Pages

  /** Gives back the identifier of the new one. */
  async add(kind: PageKind, title: string, parent?: string): Promise<string> {
    const id = newId();
    const body = { id, kind, title, parent };
    await this.api.invoke(addPage, { campaign: this.campaign, body });
    return id;
  }

  edit(id: string, change: CoverChange): Promise<void> {
    return this.save(id, async () => {
      const cover = this.known().get(id);
      if (!cover?.backstage) {
        return;
      }
      const { title, status, weather, heldOn, focus } = cover;
      const { playersTitle, tags, map, version } = cover.backstage;
      const now = { title, playersTitle, tags, status, map, weather, heldOn, focus, ...change };
      const body = { ...now, version };
      await this.api.invoke(editPage, { campaign: this.campaign, page: id, body });
      // It also comes as a message, but the next change may not wait for it.
      this.correct(id, version, (old) => ({
        ...old,
        ...{ title: now.title, status: now.status, weather: now.weather, heldOn: now.heldOn },
        focus: now.focus,
        backstage: {
          ...old.backstage!,
          ...{ playersTitle: now.playersTitle, tags: now.tags, map: now.map },
          version: version + 1,
        },
      }));
    });
  }

  private correct(id: string, version: number, how: (cover: CoverView) => CoverView): void {
    this.index.update((covers) =>
      covers?.map((cover) =>
        cover.id === id && cover.backstage?.version === version ? how(cover) : cover,
      ),
    );
  }

  move(page: string, parent: string | undefined, after: string | undefined): Promise<void> {
    const { campaign } = this;
    return this.api.invoke(movePage, { campaign, page, body: { parent, after } });
  }

  delete(page: string): Promise<void> {
    return this.api.invoke(deletePage, { campaign: this.campaign, page });
  }

  show(page: string, readers: ReadersView): Promise<void> {
    return this.api.invoke(showPage, { campaign: this.campaign, page, body: readers });
  }

  uploadPicture(page: string, body: Picture): Promise<void> {
    return this.api.invoke(uploadPicture, { campaign: this.campaign, page, body });
  }

  /** One of the images of the tokens, for a person. */
  chooseFace(page: string, image: string): Promise<void> {
    return this.api.invoke(chooseFace, { campaign: this.campaign, page, body: { image } });
  }

  /** The numbers of a monster, for when this person fights. Without one, they do not. */
  chooseSheet(page: string, monster?: string): Promise<void> {
    return this.api.invoke(chooseSheet, { campaign: this.campaign, page, body: { monster } });
  }

  removePicture(page: string): Promise<void> {
    return this.api.invoke(removePicture, { campaign: this.campaign, page });
  }

  // Pieces

  /** Gives back the identifier of the new one. */
  async addPiece(page: string, piece: Partial<AddPieceRequest>): Promise<string> {
    const id = newId();
    const body: AddPieceRequest = {
      ...{ kind: 'TEXT', title: '', cue: '', text: '' },
      ...piece,
      id,
    };
    await this.api.invoke(addPiece, { campaign: this.campaign, page, body });
    return id;
  }

  async addPicture(page: string, caption: string, { image, small }: Picture): Promise<string> {
    const id = newId();
    const body = { piece: { id, caption }, image, small };
    await this.api.invoke(addPicture, { campaign: this.campaign, page, body });
    return id;
  }

  /** The version says which text was on the screen when somebody began to write. */
  write(page: string, piece: string, writing: Writing, version: number): Promise<void> {
    return this.save(piece, async () => {
      const body = { ...writing, version };
      await this.api.invoke(writePiece, { campaign: this.campaign, page, piece, body });
    });
  }

  tick(page: string, piece: string, done: boolean): Promise<void> {
    return this.api.invoke(tickPiece, { campaign: this.campaign, page, piece, body: { done } });
  }

  movePiece(page: string, piece: string, after?: string): Promise<void> {
    return this.api.invoke(movePiece, { campaign: this.campaign, page, piece, body: { after } });
  }

  deletePiece(page: string, piece: string): Promise<void> {
    return this.api.invoke(deletePiece, { campaign: this.campaign, page, piece });
  }

  showPiece(page: string, piece: PieceView, readers: ReadersView): Promise<void> {
    const { campaign } = this;
    return this.api.invoke(showPiece, { campaign, page, piece: piece.id, body: readers });
  }

  // Finding things

  search(words: string): Promise<FoundResponse[]> {
    return this.api.invoke(searchStory, { campaign: this.campaign, words });
  }

  /** All of them, open or not. Only for the DM. */
  secrets(): Promise<SecretResponse[]> {
    return this.api.invoke(listSecrets, { campaign: this.campaign });
  }

  // What is going on

  /** On the screen of everybody. Without one, they go back to the map. */
  present(scene?: string): Promise<void> {
    return this.api.invoke(presentScene, { campaign: this.campaign, body: { scene } });
  }

  /** Without one, the session that is open is over. */
  play(session?: string): Promise<void> {
    return this.api.invoke(playSession, { campaign: this.campaign, body: { session } });
  }

  /**
   * Saves something that somebody has written, after what was already being saved about the same thing. If the server
   * cannot be reached it goes on trying, because that text is nowhere else.
   */
  save(about: string, work: () => Promise<void>): Promise<void> {
    this.unsaved.update((many) => many + 1);
    const before = this.turns.get(about) ?? Promise.resolve();
    const turn = before
      .catch(() => undefined)
      .then(() => this.insist(work))
      .then(
        () => this.forget(about),
        (problem: unknown) => {
          this.rejected.update((all) => new Set(all).add(about));
          throw problem;
        },
      )
      .finally(() => {
        this.unsaved.update((many) => many - 1);
        if (this.turns.get(about) === turn) {
          this.turns.delete(about);
        }
      });
    this.turns.set(about, turn);
    return turn;
  }

  /** Whoever wrote it has let it go, or it is saved now. */
  forget(about: string): void {
    if (this.rejected().has(about)) {
      this.rejected.update((all) => new Set([...all].filter((each) => each !== about)));
    }
  }

  private async insist(work: () => Promise<void>): Promise<void> {
    for (;;) {
      try {
        await work();
        this.outOfReach.set(false);
        return;
      } catch (problem) {
        if (!isACut(problem) || this.closed) {
          throw problem;
        }
        this.outOfReach.set(true);
        await wait(AGAIN);
      }
    }
  }

  // What the server says

  private hear(message: LiveMessage): void {
    if (!isAboutTheStory(message)) {
      return;
    }
    if (this.heard) {
      this.heard.push(message);
    } else {
      this.understand(message);
    }
  }

  private understand(message: StoryMessage): void {
    switch (message.type) {
      case 'PAGE': {
        const { page } = message;
        const { id } = page.cover;
        this.index.update((covers) => placed(covers ?? [], page));
        const asking = this.asked.get(id);
        if (asking) {
          asking.page = page;
        }
        this.keep(id, { page, mentionedIn: this.page(id)?.mentionedIn ?? [] });
        this.news.next(message);
        break;
      }
      case 'PAGE_GONE': {
        const gone = message.page;
        this.index.update((covers) => without(covers ?? [], gone));
        this.asked.delete(gone);
        this.opened.update((pages) => new Map([...pages].filter(([id]) => id !== gone)));
        this.lost.update((lost) => new Set(lost).add(gone));
        break;
      }
      case 'STAGE':
        this.onStage.set(message.stage);
    }
  }

  /** The whole index. After a cut, also the pages that were open, because anything can have happened. */
  private async load(): Promise<void> {
    const load = ++this.loads;
    const heard: StoryMessage[] = (this.heard = this.heard ?? []);
    try {
      const { dm, covers, stage } = await this.api.invoke(getStory, { campaign: this.campaign });
      if (load === this.loads) {
        this.heard = undefined;
        this.role.set(dm);
        this.index.set(covers);
        this.onStage.set(stage);
        this.failure.set(undefined);
        [...this.opened().keys()].forEach((id) => void this.ask(id));
        heard.forEach((message) => this.understand(message));
      }
    } catch (problem) {
      if (load !== this.loads) {
        return;
      }
      this.heard = undefined;
      if (!isACut(problem) || !this.ready()) {
        this.failure.set(problem);
      }
      if (isACut(problem) && !this.closed) {
        await wait(AGAIN);
        if (load === this.loads && this.live.status() === 'open') {
          await this.load();
        }
      }
    }
  }
}
