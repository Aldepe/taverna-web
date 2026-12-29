import { Component, computed, input, output } from '@angular/core';
import { PersonView, ReadersView } from '../../core/api/models';
import { EVERYBODY, NOBODY } from '../../core/story/story';
import { Icon } from '../codex/icon';
import { Shield } from '../codex/shield';
import { Menu } from '../menu';

/** Shows something to the players, or takes it back. It can also be for only some of them. */
@Component({
  selector: 'app-show-button',
  imports: [Icon, Menu, Shield],
  template: `
    <button
      type="button"
      class="main"
      [attr.aria-pressed]="isShown()"
      [attr.aria-label]="words() + ': ' + what()"
      [title]="isShown() ? 'Dejar de mostrarlo' : 'Mostrarlo a todos'"
      (click)="changed.emit(isShown() ? nobody : everybody)"
    >
      <app-icon [name]="isShown() ? 'eye' : 'shut'" />
      <span>{{ words() }}</span>
    </button>
    @if (players().length) {
      <app-menu [label]="'Elegir quién ve: ' + what()" icon="caret">
        <ng-template let-close="close">
          <button type="button" class="choice" (click)="changed.emit(everybody); close()">
            <app-icon name="eye" /> A todos
          </button>
          @for (player of players(); track player.account) {
            <label class="check">
              <input
                #box
                type="checkbox"
                [checked]="sees(player)"
                (change)="choose(player, box.checked)"
              />
              <app-shield [name]="player.name" [seed]="player.account" />
              A {{ player.name }}
            </label>
          }
          <button
            type="button"
            class="choice"
            [disabled]="!isShown()"
            (click)="changed.emit(nobody); close()"
          >
            <app-icon name="shut" /> A nadie
          </button>
        </ng-template>
      </app-menu>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      flex: none;
    }

    .main {
      gap: 0.5rem;
      min-height: 2.4rem;
      padding: 0 0.8rem;
      border-width: 2.5px;
      font-size: 1.1rem;

      app-icon {
        width: 1.35rem;
      }

      &[aria-pressed='true'] {
        border-color: transparent;
        outline-color: transparent;
        color: var(--green);
        background: none;
        text-shadow: none;
      }

      &:focus-visible {
        outline: 3px solid var(--red);
        outline-offset: 2px;
      }
    }

    :host(.secret) .main[aria-pressed='false'] {
      background: linear-gradient(#b3271d, #7d1610);
      text-shadow: 0 1px 3px #4d0b08;
    }

    // Only the eye, for where there is little room.
    :host(.small) .main {
      width: 2.4rem;
      padding: 0;

      span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }

      &[aria-pressed='false'] {
        border-color: transparent;
        outline-color: transparent;
        color: var(--soft);
        background: none;
        text-shadow: none;
      }
    }

    app-menu {
      margin-left: -0.35rem;
    }

    .check {
      min-height: 2.6rem;
      padding: 0 0.7rem;
    }

    app-shield {
      flex: none;
      width: 1.5rem;
    }
  `,
})
export class ShowButton {
  readonly readers = input.required<ReadersView>();
  readonly players = input.required<readonly PersonView[]>();
  /** What it shows, for whoever listens to the page. */
  readonly what = input.required<string>();
  readonly verb = input('Mostrar');
  readonly changed = output<ReadersView>();

  protected readonly nobody = NOBODY;
  protected readonly everybody = EVERYBODY;
  protected readonly isShown = computed(
    () => this.readers().everybody || this.readers().players.length > 0,
  );
  protected readonly words = computed(() => {
    const { everybody, players } = this.readers();
    if (everybody || !players.length) {
      return everybody ? 'Lo ven' : this.verb();
    }
    const [first, ...others] = players.map(
      (id) => this.players().find(({ account }) => account === id)?.name ?? 'alguien',
    );
    return others.length ? `Lo ven ${players.length}` : `Lo ve ${first}`;
  });

  protected sees({ account }: PersonView): boolean {
    return this.readers().everybody || this.readers().players.includes(account);
  }

  protected choose({ account }: PersonView, yes: boolean): void {
    const { everybody, players } = this.readers();
    // From everybody to only one, or from everybody to everybody but one.
    const now = everybody ? (yes ? [] : this.players().map((each) => each.account)) : players;
    const others = now.filter((each) => each !== account);
    this.changed.emit({ everybody: false, players: yes ? [...others, account] : others });
  }
}
