import { Component, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NoteView } from '../../../core/api/models';
import { Story } from '../../../core/story/story';
import { Notice } from '../notice';
import { NoteCard } from './note-card';
import { Notes } from './notes';

/** The notebook of each one, with what the others have shared. */
@Component({
  selector: 'app-notes-page',
  imports: [NoteCard],
  template: `
    <div class="top">
      <h1>Notas</h1>
      <button type="button" (click)="add()">Escribir una nota</button>
    </div>
    <p class="hint">
      @if (story.dm()) {
        Aquí están las tuyas, las compartidas y las que los jugadores no han compartido. Ellos saben
        que las lees.
      } @else {
        Las que no compartas las leéis tú y tu DM. Las compartidas las lee y las cambia toda la
        mesa.
      }
    </p>
    @for (group of groups(); track group.name) {
      <section>
        <h2>{{ group.name }}</h2>
        <div class="notes">
          @for (note of group.notes; track note.id) {
            <app-note-card class="written" [style.--order]="$index" [note]="note" />
          }
        </div>
      </section>
    } @empty {
      <p>Todavía no hay ninguna.</p>
    }
  `,
  styleUrl: './notes-page.scss',
})
export class NotesPage {
  protected readonly story = inject(Story);
  private readonly notes = inject(Notes);
  private readonly notice = inject(Notice);
  /** While somebody writes in one, it does not jump to the first place. */
  private readonly order = signal<readonly string[]>([]);

  protected readonly groups = computed(() => {
    const all = this.inOrder();
    const mine = all.filter((note) => this.notes.isMine(note) && !note.shared);
    const shared = all.filter((note) => note.shared);
    const others = all.filter((note) => !this.notes.isMine(note) && !note.shared);
    return [
      { name: 'Tuyas', notes: mine },
      { name: 'De toda la mesa', notes: shared },
      { name: 'De los jugadores', notes: others },
    ].filter((group) => group.notes.length);
  });

  constructor() {
    inject(Title).setTitle('Notas · Taverna');
  }

  private inOrder(): NoteView[] {
    const order = this.order();
    const place = ({ id }: NoteView) => order.indexOf(id);
    // The ones that have just been written go first, and the rest as they come.
    return [...this.notes.all()].sort((one, other) => place(other) - place(one));
  }

  protected async add(): Promise<void> {
    const adding = this.notes.add('');
    if (await this.notice.try(adding)) {
      const id = await adding;
      this.order.update((order) => [...order, id]);
      setTimeout(
        () => document.querySelector<HTMLElement>(`#note-${id} textarea`)?.focus(),
        NEW_ONE,
      );
    }
  }
}

/** It arrives as a message, and the editor right after it, in milliseconds. */
const NEW_ONE = 250;
