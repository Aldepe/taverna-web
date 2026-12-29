import { Component, input } from '@angular/core';
import { Icon } from '../../../shared/codex/icon';

/** The tags of a page, which only the DM sees. A comma or Enter ends one. */
@Component({
  selector: 'app-tags',
  imports: [Icon],
  template: `
    <label for="new-tag">Etiquetas</label>
    <ul>
      @for (tag of tags(); track tag) {
        <li>
          {{ tag }}
          <button
            type="button"
            class="quiet"
            [attr.aria-label]="'Quitar la etiqueta ' + tag"
            (click)="save()(without(tag))"
          >
            <app-icon name="close" />
          </button>
        </li>
      }
      <li class="new">
        <input
          #box
          id="new-tag"
          maxlength="30"
          placeholder="Añadir…"
          autocomplete="off"
          (keydown)="end($event, box)"
          (blur)="add(box)"
        />
      </li>
    </ul>
  `,
  styles: `
    label {
      color: var(--red);
      font-weight: 700;
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      margin: 0.2rem 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      border-radius: 99px;
      font-size: 1.05rem;
      line-height: 1.2;

      &:not(.new) {
        padding-left: 0.7rem;
        background: color-mix(in srgb, var(--gold) 28%, transparent);
      }
    }

    button.quiet {
      width: 1.8rem;
      min-height: 1.8rem;
      margin: 0;
      padding: 0.45rem;
    }

    app-icon {
      width: 100%;
    }

    input {
      width: 7rem;
      min-height: 1.9rem;
      padding: 0 0.3rem;
      border: 0;
      border-bottom: 1.5px solid color-mix(in srgb, var(--ink) 30%, transparent);
      color: var(--ink);
      background: none;
      font: inherit;

      &::placeholder {
        color: var(--soft);
        opacity: 1;
      }

      &:focus {
        outline: 0;
        border-color: var(--blue);
        box-shadow: 0 1px 0 var(--blue);
      }
    }
  `,
})
export class Tags {
  readonly tags = input.required<readonly string[]>();
  readonly save = input.required<(tags: string[]) => void>();

  protected without(tag: string): string[] {
    return this.tags().filter((each) => each !== tag);
  }

  protected end(event: KeyboardEvent, box: HTMLInputElement): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.add(box);
    }
  }

  protected add(box: HTMLInputElement): void {
    const tag = box.value.trim();
    box.value = '';
    if (tag && !this.tags().includes(tag)) {
      this.save()([...this.tags(), tag]);
    }
  }
}
