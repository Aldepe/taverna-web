import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Api } from '../api/api';
import { addTie, deleteTie, listTies, writeTie } from '../api/functions';
import {
  MentionResponse,
  StoryMessage,
  TieEndView,
  TieKind,
  TieView,
  WriteTieRequest,
} from '../api/models';
import { isAboutTheStory, Live, LiveMessage } from '../live/live';
import { newId } from '../new-id';
import { Story } from './story';

/** What is written in a tie. The version goes by itself. */
export type TieWriting = Omit<WriteTieRequest, 'version'>;

/** A tie, as it reads from one of its ends. */
export interface TieFrom {
  tie: TieView;
  other: string;
  words: string;
  /** The same, as it reads from the other one. */
  theirs: string;
}

/** How each kind is called, and its colour by day and by night. */
export const TIE_KINDS: Record<TieKind, { name: string; day: string; night: string }> = {
  FAMILY: { name: 'Familia', day: '#a01f18', night: '#ff8a78' },
  COMMAND: { name: 'Mando', day: '#1b3a93', night: '#8fb0ff' },
  DEBT: { name: 'Deudas y secretos', day: '#8a5a10', night: '#e9b85a' },
  FRIENDSHIP: { name: 'Amistad', day: '#2a663b', night: '#7fd197' },
  ENMITY: { name: 'Enemistad', day: '#7a1a4c', night: '#f08cc0' },
  WHERE: { name: 'Dónde', day: '#5a5348', night: '#c9bfa8' },
  STORY: { name: 'Historia', day: '#1a626d', night: '#6fd0de' },
};

/** An end is either a page or the character of somebody, and no two of them have the same identifier. */
export const idOf = ({ page, character }: TieEndView): string => (page ?? character)!;

/** What everything has to do with everything, as far as whoever is looking knows. */
@Injectable()
export class Ties {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly campaign = this.story.campaign;

  private readonly written = signal<readonly TieView[]>([]);
  private readonly pointing = signal<readonly MentionResponse[]>([]);
  readonly all = this.written.asReadonly();
  /** Where a page comes out in another one. Nobody writes these: they are in the texts. */
  readonly mentions = this.pointing.asReadonly();
  /** Somebody has written in a page since the mentions were read. */
  private readonly old = signal(false);

  private heard?: StoryMessage[];
  private loads = 0;

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => this.hear(message));
    live.inside.subscribe(() => void this.load());
    let names: string | undefined;
    effect(() => {
      // With somebody new, there can be ties that already were there.
      const now = this.story.ready() ? this.story.acquaintances() : undefined;
      if (names !== undefined && now !== names) {
        void untracked(() => this.load());
      }
      names = now;
    });
  }

  of(id: string): TieFrom[] {
    return this.all().flatMap((tie) => {
      const [from, to] = [idOf(tie.from), idOf(tie.to)];
      const back = tie.back ?? tie.words;
      if (from === id) {
        return { tie, other: to, words: tie.words, theirs: back };
      }
      return to === id ? { tie, other: from, words: back, theirs: tie.words } : [];
    });
  }

  /** The pages where this one comes out, and the ones that come out in it. */
  mentionsOf(id: string): string[] {
    const others = this.mentions().flatMap(({ from, to }) =>
      from === id ? to : to === id ? from : [],
    );
    return [...new Set(others)];
  }

  /** Whoever looks at the mentions has to call this inside an effect, so that they are the ones of now. */
  freshen(): void {
    if (this.old()) {
      void untracked(() => this.load());
    }
  }

  async add(from: TieEndView, to: TieEndView, writing: TieWriting): Promise<string> {
    const id = newId();
    const body = { id, from, to, ...writing };
    await this.api.invoke(addTie, { campaign: this.campaign, body });
    return id;
  }

  write({ id, backstage }: TieView, writing: TieWriting): Promise<void> {
    const body = { ...writing, version: backstage!.version };
    return this.api.invoke(writeTie, { campaign: this.campaign, tie: id, body });
  }

  delete(tie: string): Promise<void> {
    return this.api.invoke(deleteTie, { campaign: this.campaign, tie });
  }

  private async load(): Promise<void> {
    const load = ++this.loads;
    const heard: StoryMessage[] = (this.heard = this.heard ?? []);
    this.old.set(false);
    try {
      const { ties, mentions } = await this.api.invoke(listTies, { campaign: this.campaign });
      if (load === this.loads) {
        this.written.set(ties);
        this.pointing.set(mentions);
      }
    } catch {
      // The story already says that the server does not answer, and it asks again when it is back.
    }
    if (load === this.loads) {
      this.heard = undefined;
      heard.forEach((message) => this.understand(message));
    }
  }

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
    const without = (id: string) => this.written().filter((tie) => tie.id !== id);
    switch (message.type) {
      case 'TIE': {
        const { tie } = message;
        const isThere = this.written().some(({ id }) => id === tie.id);
        this.written.update((ties) =>
          isThere ? ties.map((each) => (each.id === tie.id ? tie : each)) : [...ties, tie],
        );
        break;
      }
      case 'TIE_GONE':
        this.written.set(without(message.tie));
        break;
      case 'PAGE':
        this.old.set(true);
    }
  }
}
