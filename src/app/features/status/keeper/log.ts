import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { LogLineResponse } from '../../../core/api/models';
import { explain } from '../../../core/problems/problems';
import { browserName } from '../../../shared/browser-name';
import { Care } from './care';
import { whatHappened } from './words';

interface Day {
  at: string;
  lines: LogLineResponse[];
}

/** Who has come in and what has been deleted, day by day, as the porter of an inn would write it. */
@Component({
  selector: 'app-log',
  imports: [DatePipe],
  template: `
    <h2>Quién entra y qué se borra</h2>
    @if (care.log.error(); as error) {
      <p role="alert">{{ explain(error) }}</p>
    } @else {
      @for (day of days(); track day.at) {
        <h3>{{ day.at | date: "EEEE, d 'de' MMMM" }}</h3>
        <ol>
          @for (line of day.lines; track line.id) {
            <li [class.odd]="line.what === 'WRONG_PASSWORD'">
              <time [attr.datetime]="line.at">{{ line.at | date: 'H:mm' }}</time>
              <p>
                {{ whatHappened(line) }}
                <small>{{ placeOf(line) }}</small>
              </p>
            </li>
          }
        </ol>
      } @empty {
        <p>Todavía no hay nada apuntado.</p>
      }
      @if (care.log.hasMore()) {
        <button type="button" class="quiet" (click)="care.log.goOn()">Ver lo anterior</button>
      }
    }
  `,
  styles: `
    :host {
      margin-bottom: 1.5rem;
    }

    h3 {
      margin: 0.9rem 0 0.2rem;
      color: var(--red);
      font-size: 1.1rem;

      &::first-letter {
        text-transform: uppercase;
      }
    }

    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      grid-template-columns: 3.2rem minmax(0, 1fr);
      gap: 0.6rem;
      padding: 0.3rem 0;
      border-top: 1px solid color-mix(in srgb, var(--line) 45%, transparent);
    }

    time {
      color: var(--soft);
      font-variant-numeric: tabular-nums;
    }

    p {
      overflow-wrap: anywhere;
    }

    small {
      color: var(--soft);
      font-size: 0.95rem;
    }

    .odd p {
      color: var(--red);
      font-weight: 700;
    }
  `,
})
export class Log {
  protected readonly care = inject(Care);
  protected readonly explain = explain;
  protected readonly whatHappened = whatHappened;

  protected readonly days = computed((): Day[] => {
    const days: Day[] = [];
    for (const line of this.care.log.lines()) {
      const day = new Date(line.at).toDateString();
      if (!days.length || new Date(days.at(-1)!.at).toDateString() !== day) {
        days.push({ at: line.at, lines: [] });
      }
      days.at(-1)!.lines.push(line);
    }
    return days;
  });

  protected placeOf({ browser, fromOutside }: LogLineResponse): string {
    const name = browser ? `${browserName(browser)}, ` : '';
    return `${name}${fromOutside ? 'desde Internet' : 'desde casa'}`;
  }
}
