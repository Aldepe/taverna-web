import { Component, computed, inject, output, signal } from '@angular/core';
import { STATUSES } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Notice } from '../notice';

/** One of the encounters of the campaign, or a new one. */
@Component({
  selector: 'app-encounter-picker',
  imports: [Icon],
  template: `
    @if (all().length) {
      <ul>
        @for (cover of all(); track cover.id) {
          <li>
            <button type="button" class="choice" (click)="picked.emit(cover.id)">
              <app-icon name="combat" />
              <span>{{ cover.title }}</span>
              <small>{{ statuses[cover.status!] }}</small>
            </button>
          </li>
        }
      </ul>
    }
    <form (submit)="$event.preventDefault(); create(box.value)">
      <label for="encounter-name">{{
        all().length ? 'O empieza otro' : 'Cómo se llama el encuentro'
      }}</label>
      <div>
        <input
          #box
          id="encounter-name"
          data-first
          class="plain"
          autocomplete="off"
          maxlength="120"
          placeholder="Emboscada en el puente"
        />
        <button type="submit" [disabled]="busy()">Empezar</button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    ul {
      max-height: 18rem;
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }

    .choice {
      width: 100%;

      span {
        flex: 1;
      }

      small {
        color: var(--soft);
        font-size: 1.05rem;
      }

      app-icon {
        width: 1.7rem;
        padding: 0.2rem;
        border-radius: 3px;
        color: #fff8e2;
        background: #7a1a4c;
      }
    }

    form {
      gap: 0.3rem;
    }

    label {
      font-weight: 700;
    }

    form div {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
    }

    input {
      flex: 1 1 14rem;
    }
  `,
})
export class EncounterPicker {
  readonly picked = output<string>();

  private readonly story = inject(Story);
  private readonly notice = inject(Notice);
  protected readonly statuses = STATUSES;
  protected readonly busy = signal(false);
  /** What is still to be played goes first. */
  protected readonly all = computed(() =>
    this.story
      .covers()
      .filter(({ kind }) => kind === 'ENCOUNTER')
      .sort((one, other) => Number(one.status === 'DONE') - Number(other.status === 'DONE')),
  );

  protected async create(name: string): Promise<void> {
    this.busy.set(true);
    const adding = this.story.add('ENCOUNTER', name.trim() || 'Encuentro nuevo');
    if (await this.notice.try(adding)) {
      this.picked.emit(await adding);
    }
    this.busy.set(false);
  }
}
