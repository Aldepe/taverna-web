import { Component, computed, inject } from '@angular/core';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { Portrait } from '../../../shared/codex/portrait';
import { Showing } from './showing';

/** How many people fit side by side. With more of them there are two rows. */
const ROW = 4;

/** Whoever is in the shot, each one in their arch. They rise from below when the DM brings them in. */
@Component({
  selector: 'app-cast',
  imports: [Portrait],
  template: `
    @for (actor of showing.cast(); track actor.piece.id) {
      @let name = theirTitle(actor.cover);
      <li [class.still]="!showing.isFresh(actor.piece.id)">
        <div class="arch"><app-portrait [of]="{ name, image: actor.cover.picture }" /></div>
        <p>
          <span>{{ name }}</span>
          @if (story.whisper(actor.piece); as whisper) {
            <small>{{ whisper }}</small>
          }
        </p>
      </li>
    }
  `,
  styles: `
    :host {
      --width: clamp(6.6rem, calc(40cqw / var(--columns) - 1.2rem), 17rem);

      display: flex;
      flex: none;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: flex-end;
      gap: 1rem 1.2rem;
      max-width: calc(var(--columns) * (var(--width) + 1.2rem));
      list-style: none;
    }

    li {
      width: var(--width);
      animation: rise 1s cubic-bezier(0.2, 1.1, 0.3, 1) both;
    }

    .still {
      animation: none;
    }

    .arch {
      padding: 0.5rem;
      border: 2.5px solid #1f1a14;
      border-radius: 50% 50% 4px 4px / 40% 40% 2% 2%;
      background: linear-gradient(135deg, #f9e39a, #dba634 40%, #f4d377 58%, #b57d1c);
      box-shadow: 0 14px 34px #000b;
      overflow: hidden;
    }

    app-portrait {
      border: 2.5px solid #1f1a14;
      border-radius: inherit;
      box-shadow: none;
    }

    p {
      position: relative;
      margin: -1.1rem 0 0;
      padding: 0.15rem 0.3rem 0.3rem;
      border: 2px solid #1f1a14;
      color: #1f1a14;
      background: linear-gradient(90deg, #ecdcb4, #fbf3da 12% 88%, #ecdcb4);
      font-size: 1.15rem;
      font-weight: 700;
      line-height: 1.15;
      text-align: center;
    }

    // A name that is too long loses its end, but not its plate.
    span {
      display: -webkit-box;
      overflow: hidden;
      overflow-wrap: anywhere;
      hyphens: auto;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 4;
    }

    small {
      display: block;
      color: #a01f18;
      font-size: 0.95rem;
    }

    @container (max-width: 44rem) {
      :host {
        --width: clamp(5rem, calc(80cqw / var(--columns) - 1.2rem), 9.5rem);

        align-self: flex-end;
      }

      p {
        font-size: 1rem;
      }
    }

    // In the phone of the DM there is only room for one row, which can be moved with the finger.
    @container (max-height: 32rem) {
      :host {
        --width: 5rem;

        flex-wrap: nowrap;
        justify-content: safe flex-end;
        max-width: 100%;
        overflow: auto hidden;
        scrollbar-width: none;
      }

      li {
        flex: none;
      }

      .arch {
        padding: 0.3rem;
      }

      span {
        -webkit-line-clamp: 2;
      }
    }

    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(70%);
      }
    }
  `,
  host: {
    role: 'list',
    'aria-label': 'En la escena',
    '[style.--columns]': 'columns()',
  },
})
export class Cast {
  protected readonly showing = inject(Showing);
  protected readonly story = inject(Story);
  protected readonly theirTitle = titleForThePlayers;

  protected readonly columns = computed(() => {
    const many = this.showing.cast().length;
    return many > ROW ? Math.ceil(many / 2) : many;
  });
}
