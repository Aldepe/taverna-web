import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from '../api/api';
import {
  addEntry,
  addMonster,
  chooseBook,
  deleteEntry,
  deleteMonster,
  editEntry,
  editMonster,
  getEntry,
  leaveBook,
  listBooks,
  listSources,
  lookInCatalogue,
  LookInCatalogue$Params,
  putMonsterFace,
  showEntry,
  takeMonsterFaceAway,
  updateCatalogue,
} from '../api/functions';
import {
  BookResponse,
  EntryKind,
  EntryRowView,
  EntryView,
  MonsterView,
  ReadersView,
  SourceResponse,
  WrittenSheetView,
} from '../api/models';
import { newId } from '../new-id';
import { reasonOf } from '../problems/problems';
import { Story } from '../story/story';

/** What somebody is looking for. What is missing does not matter to them. */
export type Question = Omit<LookInCatalogue$Params, 'campaign'>;
/** Something of the catalogue that has a page of its own. */
export type Named = Pick<EntryRowView, 'id' | 'kind' | 'name'>;

/** When two of them have the same name, a text usually means the first one. */
const FOUND_BY_NAME: readonly EntryKind[] = [
  ...(['SPELL', 'MAGIC_ITEM', 'EQUIPMENT', 'RULE'] as const),
  ...(['FEAT', 'SUBCLASS', 'CLASS', 'SPECIES', 'BACKGROUND'] as const),
];

const lower = (name: string) => name.toLocaleLowerCase('es');

/**
 * The monsters, the spells, the things and the rules. Everything comes from the server, which already has all of them.
 * What has been opened stays here, because it is always the same, except for the monsters that the DM writes.
 */
@Injectable()
export class Catalogue {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly campaign = this.story.campaign;

  private readonly opened = signal<ReadonlyMap<string, EntryView>>(new Map());
  private readonly lost = signal<ReadonlySet<string>>(new Set());
  private readonly asked = new Set<string>();
  private readonly changes = signal(0);
  private readonly all = signal<ReadonlyMap<string, Named>>(new Map());
  private askedForNames = false;

  /** It is another one each time that the DM writes a monster, so that the lists look again. */
  readonly edition = this.changes.asReadonly();

  /** The pages of the story about something of here: what the players have already been shown. */
  private readonly shown = computed(
    () =>
      new Map(this.story.covers().flatMap((cover) => (cover.entry ? [[cover.entry, cover]] : []))),
  );

  look(question: Question): Promise<EntryRowView[]> {
    return this.api.invoke(lookInCatalogue, { ...question, campaign: this.campaign });
  }

  entry(id: string): EntryView | undefined {
    return this.opened().get(id);
  }

  /** Whether it was asked for and there is no such thing for this person. */
  isLost(id: string): boolean {
    return this.lost().has(id);
  }

  /** The same, for whoever cannot go on without it. */
  async read(id: string | undefined): Promise<EntryView | undefined> {
    if (id && !this.entry(id)) {
      await this.ask(id);
    }
    return id ? this.entry(id) : undefined;
  }

  /** Asks for it if it is not here. */
  bring(id: string | undefined): void {
    if (id && !this.asked.has(id)) {
      void this.ask(id);
    }
  }

  private async ask(id: string): Promise<void> {
    this.asked.add(id);
    try {
      this.keep(await this.api.invoke(getEntry, { campaign: this.campaign, entry: id }));
    } catch (problem) {
      this.asked.delete(id);
      if (reasonOf(problem) === 'ENTRY_NOT_FOUND') {
        this.lost.update((lost) => new Set(lost).add(id));
      }
    }
  }

  private keep(entry: EntryView): void {
    this.opened.update((opened) => new Map(opened).set(entry.id, entry));
  }

  /** What has this name, if there is such a thing. The names are asked for once, when the first text needs them. */
  named(name: string): Named | undefined {
    if (!this.askedForNames) {
      this.askedForNames = true;
      void this.askForNames();
    }
    return this.all().get(lower(name));
  }

  private async askForNames(): Promise<void> {
    try {
      const rows = await Promise.all(FOUND_BY_NAME.map((kind) => this.look({ kinds: [kind] })));
      const inOrder = rows.reverse().flat();
      // Whatever came in English names the others in English too.
      const english = inOrder
        .filter((row) => row.english)
        .map((row) => [row.english, row] as const);
      const spanish = inOrder.map((row) => [row.name, row] as const);
      this.all.set(new Map([...english, ...spanish].map(([name, row]) => [lower(name), row])));
    } catch {
      // The names are only words this time, and the next text tries again.
      this.askedForNames = false;
    }
  }

  /** The page of the story about it, if somebody has been shown it. */
  pageOf(entry: string) {
    return this.shown().get(entry);
  }

  /** It stays in their diary. If they already knew it, they get it in front of them again. */
  async show(entry: string, readers: ReadersView): Promise<void> {
    const body = { page: newId(), entry, readers };
    await this.api.invoke(showEntry, { campaign: this.campaign, body });
  }

  // The monsters that the DM writes

  /** Gives back the identifier of the new one. */
  async write(name: string, monster: MonsterView, basedOn?: string): Promise<string> {
    const id = newId();
    const body = { id, name, monster, basedOn };
    await this.api.invoke(addMonster, { campaign: this.campaign, body });
    this.changes.update((many) => many + 1);
    return id;
  }

  /** The whole sheet goes each time. The version says which one was on the screen. */
  rewrite(id: string, name: string, monster: MonsterView, version: number): Promise<void> {
    return this.story.save(`monster ${id}`, async () => {
      const body = { name, monster, version };
      await this.api.invoke(editMonster, { campaign: this.campaign, monster: id, body });
      const entry = this.entry(id);
      if (entry?.own) {
        this.keep({ ...entry, name, monster, own: { ...entry.own, version: version + 1 } });
      }
      this.changes.update((many) => many + 1);
    });
  }

  async delete(id: string): Promise<void> {
    await this.api.invoke(deleteMonster, { campaign: this.campaign, monster: id });
    this.lost.update((lost) => new Set(lost).add(id));
    this.opened.update((opened) => new Map([...opened].filter(([each]) => each !== id)));
    this.changes.update((many) => many + 1);
  }

  async putFace(id: string, image: Blob): Promise<void> {
    await this.api.invoke(putMonsterFace, {
      campaign: this.campaign,
      monster: id,
      body: { image },
    });
    await this.again(id);
  }

  async takeFaceAway(id: string): Promise<void> {
    await this.api.invoke(takeMonsterFaceAway, { campaign: this.campaign, monster: id });
    await this.again(id);
  }

  /** As it is in the server, for example because it has changed in another window. */
  async again(id: string): Promise<void> {
    this.story.forget(`monster ${id}`);
    await this.ask(id);
    this.changes.update((many) => many + 1);
  }

  // Everything else that the DM writes, or pastes from their books

  /** Gives back the identifier of the new one. */
  async add(name: string, sheet: WrittenSheetView): Promise<string> {
    const id = newId();
    await this.api.invoke(addEntry, { campaign: this.campaign, body: { id, name, sheet } });
    this.hasMore();
    return id;
  }

  async edit({ id, own }: EntryView, name: string, sheet: WrittenSheetView): Promise<void> {
    const body = { name, sheet, version: own?.version ?? 0 };
    await this.api.invoke(editEntry, { campaign: this.campaign, entry: id, body });
    await this.ask(id);
    this.hasMore();
  }

  async remove(id: string): Promise<void> {
    await this.api.invoke(deleteEntry, { campaign: this.campaign, entry: id });
    this.lost.update((lost) => new Set(lost).add(id));
    this.opened.update((opened) => new Map([...opened].filter(([each]) => each !== id)));
    this.hasMore();
  }

  // Where everything comes from

  sources(): Promise<SourceResponse[]> {
    return this.api.invoke(listSources, { campaign: this.campaign });
  }

  update(): Promise<void> {
    return this.api.invoke(updateCatalogue, { campaign: this.campaign });
  }

  /** The ones with an open licence. A player only gets the ones that their DM uses. */
  books(): Promise<BookResponse[]> {
    return this.api.invoke(listBooks, { campaign: this.campaign });
  }

  /** If it is not in the server yet, it begins to come. Asking for it again tries again. */
  async choose(book: string): Promise<void> {
    await this.api.invoke(chooseBook, { campaign: this.campaign, book });
    this.hasMore();
  }

  async leave(book: string): Promise<void> {
    await this.api.invoke(leaveBook, { campaign: this.campaign, book });
    this.hasMore();
  }

  /** Something has come or has gone, so the lists have to look again, and the names too. */
  hasMore(): void {
    this.askedForNames = false;
    this.changes.update((many) => many + 1);
  }
}
