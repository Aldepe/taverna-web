import { Component, inject, input } from '@angular/core';
import { OwnTraitView } from '../../core/api/models';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { newId } from '../../core/new-id';
import { Icon } from '../../shared/codex/icon';
import { Trying } from '../../shared/hero/trying';

/** What is only theirs: something that the DM has given them, or that is in a book that is not here. */
@Component({
  selector: 'app-own-traits',
  imports: [Icon],
  template: `
    <h3>Rasgos escritos a mano</h3>
    @for (it of hero().whole.build.traits; track it.id) {
      <div>
        <input
          #name
          class="plain"
          maxlength="80"
          aria-label="Cómo se llama"
          [value]="it.name"
          (change)="change(it.id, { name: name.value.trim() || it.name })"
        />
        <button
          type="button"
          class="quiet danger"
          [attr.aria-label]="'Quitar ' + it.name"
          (click)="remove(it.id)"
        >
          <app-icon name="close" />
        </button>
        <textarea
          #text
          rows="3"
          maxlength="4000"
          [attr.aria-label]="'Qué hace ' + it.name"
          placeholder="Qué hace…"
          [value]="it.text"
          (change)="change(it.id, { text: text.value })"
        ></textarea>
      </div>
    }
    <button type="button" class="quiet" (click)="add()">+ Escribir uno</button>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.6rem;
      padding: 0.8rem;
      border: 1.5px dashed var(--blue);
    }

    h3 {
      color: var(--red);
      font-size: 1.15rem;
    }

    div {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 2.4rem;
      gap: 0.3rem;
    }

    textarea {
      grid-column: 1 / -1;
      min-width: 0;
      padding: 0.3rem 0.6rem;
      border: 2px solid var(--line);
      border-radius: 2px;
      color: var(--ink);
      background: var(--field);
      font: 500 1.1rem/1.3 var(--text-font);
      resize: vertical;
    }

    .danger app-icon {
      width: 1.3rem;
    }
  `,
})
export class OwnTraits {
  readonly hero = input.required<OwnHero>();
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);

  private write(how: (traits: readonly OwnTraitView[]) => OwnTraitView[]): void {
    void this.trying.to(
      this.heroes.build(this.hero().id, ({ traits }) => ({ traits: how(traits) })),
    );
  }

  protected add(): void {
    this.write((traits) => [...traits, { id: newId(), name: 'Rasgo nuevo', text: '' }]);
  }

  protected change(id: string, change: Partial<OwnTraitView>): void {
    this.write((traits) => traits.map((it) => (it.id === id ? { ...it, ...change } : it)));
  }

  protected remove(gone: string): void {
    this.write((traits) => traits.filter(({ id }) => id !== gone));
  }
}
