import { Component, input } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';

/** What went wrong with the whole form, and not with one of its fields. */
@Component({
  selector: 'app-form-problem',
  template: `
    @for (problem of of()().errors(); track problem) {
      <p role="alert">{{ problem.message }}</p>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    p {
      padding: 0.5rem 0.9rem;
      border-left: 4px solid var(--red);
      color: var(--red);
      font-weight: 700;
      line-height: 1.3;
    }
  `,
})
export class FormProblem {
  readonly of = input.required<FieldTree<unknown>>();
}
