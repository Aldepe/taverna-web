import { Component, computed, inject, input } from '@angular/core';
import { Story } from '../../../core/story/story';
import { Notice } from '../notice';
import { NoteCard } from './note-card';
import { Notes } from './notes';

/** What the players have written about a page. Each one sees theirs and the shared ones, and the DM all of them. */
@Component({
  selector: 'app-page-notes',
  imports: [NoteCard],
  template: `
    @if (all().length || !story.dm()) {
      <h2>{{ story.dm() ? 'Lo que apuntan los jugadores' : 'Notas' }}</h2>
      @for (note of all(); track note.id) {
        <app-note-card [note]="note" [withTitle]="false" />
      }
      @if (!story.dm()) {
        <button type="button" class="quiet" (click)="add()">+ Apuntar algo</button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: start;
      gap: 0.7rem;
      margin-top: 2.4rem;

      &:empty {
        display: none;
      }
    }

    h2 {
      font-size: 1.4rem;
    }

    app-note-card {
      width: 100%;
      max-width: 46rem;
    }

    .quiet {
      text-decoration: none;

      &:hover {
        text-decoration: underline;
      }
    }
  `,
})
export class PageNotes {
  readonly page = input.required<string>();

  protected readonly story = inject(Story);
  private readonly notes = inject(Notes);
  private readonly notice = inject(Notice);
  /** The oldest one goes first, because the new ones are written below. */
  protected readonly all = computed(() =>
    [...this.notes.about(this.page())].sort((one, other) => one.id.localeCompare(other.id)),
  );

  protected add(): void {
    void this.notice.try(this.notes.add('', this.page()));
  }
}
