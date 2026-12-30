import { Component, computed, input, output } from '@angular/core';

/** Something short to choose. The ones that are already known are still there, because somebody may want them anyway. */
export interface Chip {
  key: string;
  name: string;
  known?: boolean;
}

/** With only one to choose, another one takes its place. With several, each one is put in or taken out. */
export function toggled(picked: readonly string[], key: string, amount: number): string[] {
  if (picked.includes(key)) {
    return picked.filter((each) => each !== key);
  }
  return amount === 1 ? [key] : [...picked, key];
}

@Component({
  selector: 'app-chips',
  template: `
    @for (it of shown(); track it.key) {
      <button
        type="button"
        [attr.aria-pressed]="picked().includes(it.key)"
        [class.known]="it.known && !picked().includes(it.key)"
        [title]="it.known && !picked().includes(it.key) ? 'Ya la tiene por otra parte' : ''"
        (click)="changed.emit(toggled(picked(), it.key, amount()))"
      >
        {{ it.name }}
      </button>
    }
    @if (own()) {
      <form (submit)="$event.preventDefault(); add(other)">
        <input
          #other
          class="plain"
          maxlength="40"
          placeholder="Otra cosa…"
          aria-label="Otra cosa"
        />
      </form>
    }
  `,
  styles: `
    @use '../hero' as *;

    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    button {
      @include bare;

      min-height: 2.3rem;
      padding: 0 1rem;
      border: 1.5px solid var(--line);
      border-radius: 99px;
      background: var(--field);
      font-weight: 600;

      &[aria-pressed='true'],
      &[aria-pressed='true']:not(:disabled):hover {
        color: #1f1a14;
        background: #e3b448;
      }

      &.known {
        color: var(--soft);
        border-style: dashed;
      }
    }

    form {
      display: contents;
    }

    .plain {
      width: 9rem;
      min-height: 2.3rem;
      padding: 0 0.8rem;
      border-width: 1.5px;
      border-radius: 99px;
      font-size: 1.1rem;
    }
  `,
  host: { role: 'group' },
})
export class Chips {
  readonly all = input.required<readonly Chip[]>();
  readonly picked = input.required<readonly string[]>();
  readonly amount = input(1);
  /** Whether somebody can write one that is not here. */
  readonly own = input(false);
  readonly changed = output<string[]>();

  protected readonly toggled = toggled;
  /** What somebody has written is one more of them. */
  protected readonly shown = computed(() => {
    const all = this.all();
    const others = this.picked().filter((key) => !all.some((each) => each.key === key));
    return [...all, ...others.map((key) => ({ key, name: key, known: false }))];
  });

  protected add(box: HTMLInputElement): void {
    const name = box.value.trim();
    if (name) {
      this.changed.emit(toggled(this.picked(), name, this.amount()));
      box.value = '';
    }
  }
}
