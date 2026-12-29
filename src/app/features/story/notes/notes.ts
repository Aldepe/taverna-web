import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from '../../../core/api/api';
import { addNote, deleteNote, listNotes, writeNote } from '../../../core/api/functions';
import { NoteView, WriteNoteRequest } from '../../../core/api/models';
import { Live } from '../../../core/live/live';
import { newId } from '../../../core/new-id';
import { Session } from '../../../core/session/session';
import { Story } from '../../../core/story/story';

/**
 * The notes that this person can read: theirs, the shared ones, and for the DM the ones of everybody. A note can be
 * about a page, and then it is in its margin.
 */
@Injectable()
export class Notes {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly account = inject(Session).account;
  private readonly answer = signal<readonly NoteView[]>([]);
  private heard = false;

  /** The last one that was changed goes first. */
  readonly all = this.answer.asReadonly();
  readonly me = computed(() => this.account()?.id);
  /** The ones that are not about any page. */
  readonly loose = computed(() => this.all().filter(({ page }) => !page));

  constructor() {
    const live = inject(Live);
    live.inside.subscribe(() => void this.load());
    live.messages.subscribe((message) => {
      if (message.type === 'NOTE') {
        this.heard = true;
        const { note } = message;
        this.answer.update((all) => [note, ...all.filter(({ id }) => id !== note.id)]);
      } else if (message.type === 'NOTE_GONE') {
        this.heard = true;
        this.answer.update((all) => all.filter(({ id }) => id !== message.note));
      }
    });
  }

  about(page: string): readonly NoteView[] {
    return this.all().filter((note) => note.page === page);
  }

  isMine({ author }: NoteView): boolean {
    return author === this.me();
  }

  /** The DM reads the ones of the players, but does not write in them unless they are shared. */
  canWrite(note: NoteView): boolean {
    return note.shared || this.isMine(note);
  }

  canDelete(note: NoteView): boolean {
    return this.isMine(note) || (this.story.dm() && note.shared);
  }

  /** Gives back the identifier of the new one. */
  async add(text: string, page?: string): Promise<string> {
    const id = newId();
    const body = { id, page, title: '', text, shared: false };
    await this.api.invoke(addNote, { campaign: this.story.campaign, body });
    return id;
  }

  write(note: string, body: WriteNoteRequest): Promise<void> {
    return this.story.save(note, () =>
      this.api.invoke(writeNote, { campaign: this.story.campaign, note, body }),
    );
  }

  delete(note: string): Promise<void> {
    return this.api.invoke(deleteNote, { campaign: this.story.campaign, note });
  }

  /** If something is heard while they are on their way, nobody knows whether it was already in there. */
  private async load(): Promise<void> {
    try {
      do {
        this.heard = false;
        const notes = await this.api.invoke(listNotes, { campaign: this.story.campaign });
        if (!this.heard) {
          this.answer.set(notes);
        }
      } while (this.heard);
    } catch {
      // When the connection comes back, they are asked for again. The rest of the campaign works without them.
    }
  }
}
