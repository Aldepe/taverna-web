import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EntryView, ReadersView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { EVERYBODY, Story } from '../../core/story/story';
import { Icon } from '../codex/icon';
import { Shield } from '../codex/shield';
import { Menu } from '../menu';
import { GUIDE } from './guide';

/**
 * Puts something of the catalogue in front of the players. It stays in their diary, and it can be shown again as many
 * times as needed.
 */
@Component({
  selector: 'app-show-entry',
  imports: [Icon, Menu, RouterLink, Shield],
  template: `
    <button
      type="button"
      class="main"
      [title]="
        entry().monster
          ? 'Les sale su dibujo y su nombre, sin ningún número'
          : 'Les sale en la mesa y se queda en su diario'
      "
      (click)="show(everybody)"
    >
      <app-icon name="eye" /> {{ page() ? 'Enseñar otra vez' : 'Enseñar' }}
    </button>
    <app-menu label="Enseñarlo solo a uno" icon="caret">
      <ng-template let-close="close">
        <button type="button" class="choice" (click)="show(everybody); close()">
          <app-icon name="eye" /> A todos
        </button>
        @for (player of story.players(); track player.account) {
          <button
            type="button"
            class="choice"
            (click)="show({ everybody: false, players: [player.account] }); close()"
          >
            <app-shield [name]="player.name" [seed]="player.account" /> A {{ player.name }}
          </button>
        }
        @if (!guide && page(); as page) {
          <a class="choice" [routerLink]="story.way(page.id)">
            <app-icon name="lore" /> Su página en el diario
          </a>
        }
      </ng-template>
    </app-menu>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      flex: none;
    }

    .main {
      gap: 0.5rem;
      min-height: 2.5rem;
      padding: 0 0.9rem;
      border-width: 2.5px;
      font-size: 1.1rem;

      app-icon {
        width: 1.35rem;
      }
    }

    app-menu {
      margin-left: -0.35rem;
    }

    app-shield {
      flex: none;
      width: 1.5rem;
    }
  `,
})
export class ShowEntry {
  readonly entry = input.required<EntryView>();
  /** So that whoever has this button can say how it went. */
  readonly shown = output<Promise<void>>();

  private readonly catalogue = inject(Catalogue);
  /** At the table, nobody wants a way out of it. */
  protected readonly guide = inject(GUIDE, { optional: true });
  protected readonly story = inject(Story);
  protected readonly everybody = EVERYBODY;
  protected readonly page = computed(() => this.catalogue.pageOf(this.entry().id));

  protected show(readers: ReadersView): void {
    this.shown.emit(this.catalogue.show(this.entry().id, readers));
  }
}
