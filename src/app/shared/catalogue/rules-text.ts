import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Catalogue } from '../../core/catalogue/catalogue';
import { partsOf } from '../../core/catalogue/deeds';
import { wayTo } from '../../core/catalogue/words';
import { Story } from '../../core/story/story';
import { Span } from '../writing/marks';
import { GUIDE } from './guide';
import { readRules } from './read-rules';

/**
 * A text of the catalogue. The numbers that somebody looks for in a hurry have a colour, and the name of another entry
 * leads to it. It is written by a template and never as HTML, so nothing in it can do anything.
 */
@Component({
  selector: 'app-rules-text',
  imports: [NgTemplateOutlet, RouterLink],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('heading') {
          <h3><ng-container *ngTemplateOutlet="line; context: { $implicit: block.lines[0] }" /></h3>
        }
        @case ('table') {
          <div class="table" tabindex="0" role="region" aria-label="Tabla">
            <table>
              <thead>
                <tr>
                  @for (cell of block.head; track $index) {
                    <th scope="col">
                      <ng-container *ngTemplateOutlet="line; context: { $implicit: cell }" />
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of block.rows; track $index) {
                  <tr>
                    @if (row.isAName) {
                      <th scope="rowgroup" [colSpan]="block.head.length">
                        <ng-container
                          *ngTemplateOutlet="line; context: { $implicit: row.cells[0] }"
                        />
                      </th>
                    } @else {
                      @for (cell of row.cells; track $index) {
                        <td>
                          <ng-container *ngTemplateOutlet="line; context: { $implicit: cell }" />
                        </td>
                      }
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        @case ('paragraph') {
          <p>
            @if ($first && lead()) {
              <strong class="italic">{{ lead() }}.</strong>&ngsp;<ng-content />
            }
            @for (spans of block.lines; track $index) {
              @if ($index) {
                <br />
              }
              <ng-container *ngTemplateOutlet="line; context: { $implicit: spans }" />
            }
          </p>
        }
        @default {
          <ul>
            @for (spans of block.lines; track $index) {
              <li><ng-container *ngTemplateOutlet="line; context: { $implicit: spans }" /></li>
            }
          </ul>
        }
      }
    }

    <ng-template #line let-spans>
      @for (span of asSpans(spans); track $index) {
        @if (span.bold) {
          <strong [class.italic]="span.italic">{{ span.text }}</strong>
        } @else if (span.italic) {
          @if (named(span.text); as it) {
            @if (guide) {
              <!-- With the text between its tags, there would be spaces around it. -->
              <button
                type="button"
                class="word"
                [textContent]="span.text"
                (click)="guide.open(it.id)"
              ></button>
            } @else {
              <a [routerLink]="wayTo(campaign, it)">{{ span.text }}</a>
            }
          } @else {
            <em>{{ span.text }}</em>
          }
        } @else {
          @for (part of partsOf(span.text); track $index) {
            <span [class]="part.is">{{ part.text }}</span>
          }
        }
      }
    </ng-template>
  `,
  styleUrl: './rules-text.scss',
})
export class RulesText {
  readonly text = input.required<string>();
  /** How what is told is called, at the beginning of the first paragraph. */
  readonly lead = input('');

  private readonly catalogue = inject(Catalogue);
  protected readonly campaign = inject(Story).campaign;
  protected readonly guide = inject(GUIDE, { optional: true });
  protected readonly wayTo = wayTo;
  protected readonly partsOf = partsOf;
  protected readonly blocks = computed(() => readRules(this.text()));

  /** The template of a line does not know what it gets. */
  protected readonly asSpans = (spans: unknown) => spans as Span[];

  /** "Tirada de ataque:" and other words in italics are only words. */
  protected named(text: string) {
    return text.endsWith(':') ? undefined : this.catalogue.named(text);
  }
}
