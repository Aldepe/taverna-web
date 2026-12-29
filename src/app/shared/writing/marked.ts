import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { read } from './marks';

/** Says where a mention leads, if it leads anywhere. */
export type Way = (page: string) => string[] | undefined;

/** A text as it is read. It is written by a template and never as HTML, so nothing in it can do anything. */
@Component({
  selector: 'app-marked',
  imports: [NgTemplateOutlet, RouterLink],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('heading') {
          <h3>
            <ng-container
              [ngTemplateOutlet]="line"
              [ngTemplateOutletContext]="{ $implicit: block.lines[0] }"
            />
          </h3>
        }
        @case ('bullets') {
          <ul>
            @for (spans of block.lines; track $index) {
              <li>
                <ng-container
                  [ngTemplateOutlet]="line"
                  [ngTemplateOutletContext]="{ $implicit: spans }"
                />
              </li>
            }
          </ul>
        }
        @case ('numbers') {
          <ol>
            @for (spans of block.lines; track $index) {
              <li>
                <ng-container
                  [ngTemplateOutlet]="line"
                  [ngTemplateOutletContext]="{ $implicit: spans }"
                />
              </li>
            }
          </ol>
        }
        @default {
          <p>
            @for (spans of block.lines; track $index) {
              @if ($index) {
                <br />
              }
              <ng-container
                [ngTemplateOutlet]="line"
                [ngTemplateOutletContext]="{ $implicit: spans }"
              />
            }
          </p>
        }
      }
    }

    <ng-template #line let-spans>
      @for (span of spans; track $index) {
        @if (span.page && way()(span.page); as leads) {
          <a [routerLink]="leads" [class.italic]="span.italic">{{ span.text }}</a>
        } @else if (span.bold) {
          <strong [class.italic]="span.italic">{{ span.text }}</strong>
        } @else if (span.italic) {
          <em>{{ span.text }}</em>
        } @else {
          <span>{{ span.text }}</span>
        }
      }
    </ng-template>
  `,
  styleUrl: './marked.scss',
})
export class Marked {
  readonly text = input.required<string>();
  /** Without it, the mentions are only words. */
  readonly way = input<Way>(() => undefined);

  protected readonly blocks = computed(() => read(this.text()));
}
