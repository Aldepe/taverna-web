import { Component, input } from '@angular/core';
import { VisitorResponse } from '../../../core/api/models';
import { browserName } from '../../../shared/browser-name';
import { Shield } from '../../../shared/codex/shield';

/** With fewer pictures than these, the map jumps. */
const FEW_FRAMES = 25;
/** And with a longer wait than this, in milliseconds, everything arrives late. */
const LONG_WAIT = 600;

@Component({
  selector: 'app-people-in',
  imports: [Shield],
  template: `
    <h2>Quién está</h2>
    @if (people().length) {
      <ul>
        @for (person of people(); track $index) {
          <li>
            <app-shield [name]="person.name" [seed]="person.account" />
            <div class="who">
              <strong>{{ person.name }}</strong>
              @if (isSlow(person)) {
                <em>Le va lento</em>
              }
              <small>{{ browserName(person.browser) }}</small>
            </div>
            <div class="figure">
              <strong>{{ person.frames ?? '–' }}</strong><small>imágenes/s</small>
            </div>
            <div class="figure">
              <strong>{{ person.delay ?? '–' }}</strong><small>ms</small>
            </div>
          </li>
        }
      </ul>
    } @else {
      <p>Ahora no hay nadie en ninguna campaña.</p>
    }
  `,
  styles: `
    ul {
      margin: 0.4rem 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      grid-template-columns: 2.3rem minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 0.9rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid color-mix(in srgb, var(--line) 25%, transparent);
      line-height: 1.15;
    }

    strong {
      font-size: 1.3rem;
      overflow-wrap: anywhere;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1rem;
      font-weight: 600;
    }

    em {
      margin-left: 0.5rem;
      padding: 0 0.45rem;
      border-radius: 3px;
      color: #1f1a14;
      background: #f0c65a;
      font-size: 1rem;
      font-style: normal;
      font-weight: 700;
      white-space: nowrap;
    }

    .figure {
      min-width: 3.4rem;
      text-align: right;
    }

    p {
      margin-top: 0.4rem;
    }
  `,
})
export class PeopleIn {
  readonly people = input.required<readonly VisitorResponse[]>();
  protected readonly browserName = browserName;

  protected isSlow({ frames, delay }: VisitorResponse): boolean {
    return (frames !== undefined && frames < FEW_FRAMES) || (delay ?? 0) > LONG_WAIT;
  }
}
