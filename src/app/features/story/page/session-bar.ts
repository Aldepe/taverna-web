import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { CoverView } from '../../../core/api/models';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { Shield } from '../../../shared/codex/shield';
import { Notice } from '../notice';

/** To begin the evening and to end it. While it lasts, Taverna writes down the scenes and who comes. */
@Component({
  selector: 'app-session-bar',
  imports: [Shield],
  template: `
    @if (isOpen()) {
      <p><strong>Se está jugando.</strong> Taverna apunta las escenas que enseñas y quién viene.</p>
      <button type="button" (click)="go()">Ir a la mesa</button>
      <button type="button" class="quiet danger" (click)="end()">Terminar la sesión</button>
    } @else if (cover().status !== 'DONE') {
      <button type="button" (click)="begin()">Empezar la sesión</button>
      <p>
        Los jugadores verán «{{ theirTitle(cover()) }}» en su diario, pero no lo que tienes pensado.
      </p>
    }
    @if (guests().length) {
      <div class="guests">
        <span>{{ isOpen() ? 'Han venido' : 'Vinieron' }}</span>
        <ul>
          @for (guest of guests(); track guest) {
            <li>
              <app-shield [name]="story.nameOf(guest)" [seed]="guest" /> {{ story.nameOf(guest) }}
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem 1.2rem;
      margin-top: 1.4rem;
      line-height: 1.3;

      &:empty {
        display: none;
      }
    }

    p {
      flex: 1 1 18rem;
    }

    .guests {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 1rem;
      width: 100%;
      font-weight: 700;
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-weight: 500;
    }

    app-shield {
      width: 1.5rem;
    }
  `,
})
export class SessionBar {
  readonly cover = input.required<CoverView>();
  readonly guests = input.required<readonly string[]>();

  protected readonly theirTitle = titleForThePlayers;
  protected readonly story = inject(Story);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  protected readonly isOpen = computed(() => this.story.stage().session === this.cover().id);

  protected async begin(): Promise<void> {
    if (await this.notice.try(this.story.play(this.cover().id))) {
      this.go();
    }
  }

  protected end(): void {
    void this.notice.try(this.story.play());
  }

  protected go(): void {
    void this.router.navigate(['/campanas', this.story.campaign, 'mesa']);
  }
}
