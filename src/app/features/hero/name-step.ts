import { Component, inject } from '@angular/core';
import { BIOGRAPHY } from '../../core/heroes/words';
import { Story } from '../../core/story/story';
import { Portrait } from '../../shared/codex/portrait';
import { Dialog } from '../../shared/dialog/dialog';
import { EmblemChooser } from '../../shared/medal/emblem-chooser';
import { Making } from './making';

/** What they are called and what they look like. The rest can be written later. */
@Component({
  selector: 'app-name-step',
  imports: [Dialog, EmblemChooser, Portrait],
  template: `
    <h1>¿Cómo se llama?</h1>
    <div class="who">
      <button type="button" class="medal" aria-label="Cambiar su medalla" (click)="medals.open()">
        <app-portrait [of]="{ name: making.name(), emblem: making.emblem() }" />
      </button>
      <input
        #name
        class="plain"
        maxlength="40"
        autocomplete="off"
        spellcheck="false"
        placeholder="Su nombre"
        aria-label="Su nombre"
        [value]="making.name()"
        (input)="making.call(name.value)"
      />
    </div>
    <p class="hint">
      Toca la medalla para cambiar el dibujo o el color. Si quieres un retrato, súbelo luego en su
      ficha.
    </p>
    @if (story.dm()) {
      <p class="owner">
        <label for="hero-owner">¿Quién lo lleva?</label>
        <select #owner id="hero-owner" (change)="making.give(owner.value || undefined)">
          <option value="">Yo</option>
          @for (person of story.players(); track person.account) {
            <option [value]="person.account" [selected]="person.account === making.owner()">
              {{ person.name }}
            </option>
          }
        </select>
      </p>
    }
    <details>
      <summary>Contar algo más</summary>
      <div class="lines">
        @for (it of lines; track it.line) {
          <label [for]="'line-' + it.line">{{ it.name }}</label>
          @if (it.long) {
            <textarea
              #box
              [id]="'line-' + it.line"
              rows="2"
              maxlength="4000"
              [placeholder]="it.hint"
              [value]="making.build().biography[it.line] || ''"
              (change)="making.tell(it.line, box.value)"
            ></textarea>
          } @else {
            <input
              #line
              class="plain"
              [id]="'line-' + it.line"
              maxlength="120"
              [placeholder]="it.hint"
              [value]="making.build().biography[it.line] || ''"
              (change)="making.tell(it.line, line.value)"
            />
          }
        }
      </div>
    </details>

    <app-dialog #medals title="Su medalla">
      <ng-template>
        <app-emblem-chooser
          [name]="making.name()"
          [emblem]="making.emblem()"
          (chosen)="making.draw($event)"
        />
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
      max-width: 46rem;
    }

    h1 {
      font-size: clamp(1.7rem, 3vw, 2.2rem);
    }

    .who {
      display: flex;
      align-items: center;
      gap: 1.2rem;
    }

    .medal {
      flex: none;
      width: 6rem;
      min-height: 0;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 50%;
      outline: 0;
      background: none;

      &::after {
        display: none;
      }

      &:hover {
        transform: rotate(-4deg) scale(1.04);
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 4px;
      }

      app-portrait {
        width: 100%;
        border-width: 4px;
      }
    }

    .who .plain {
      flex: 1;
      min-width: 0;
      font: 750 1.9rem/1.3 var(--title-font);
    }

    .hint {
      color: var(--soft);
    }

    .owner {
      display: flex;
      align-items: center;
      gap: 0.8rem;
      font-weight: 600;
    }

    summary {
      color: var(--blue);
      font-weight: 700;
      cursor: pointer;
    }

    .lines {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 0.5rem 1rem;
      margin-top: 0.8rem;

      label {
        font-weight: 600;
      }
    }

    textarea {
      min-width: 0;
      padding: 0.3rem 0.6rem;
      border: 2px solid var(--line);
      border-radius: 2px;
      color: var(--ink);
      background: var(--field);
      font: 500 1.15rem/1.3 var(--text-font);
      resize: vertical;
    }
  `,
})
export class NameStep {
  protected readonly making = inject(Making);
  protected readonly story = inject(Story);
  protected readonly lines = BIOGRAPHY.filter(({ line }) => line !== 'NOTES');
}
