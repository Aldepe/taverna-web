import { WritableSignal } from '@angular/core';
import { FieldTree, form, SchemaFn, ValidationError } from '@angular/forms/signals';
import { explain, Reason, reasonOf } from '../../core/problems/problems';

/**
 * How every form of Taverna is sent. If something is missing, it goes to the first field that is wrong. What the
 * server refuses ends up next to the field it is about, or over the button when it is about the whole form.
 */
export function sendingForm<T>(
  model: WritableSignal<T>,
  rules: SchemaFn<T>,
  send: (value: T) => Promise<unknown>,
  fieldOf?: (form: FieldTree<T>) => Partial<Record<Reason, FieldTree<string>>>,
): FieldTree<T> {
  return form(model, rules, {
    submission: {
      action: async (_submitted, { root }) => {
        try {
          await send(model());
          return undefined;
        } catch (error) {
          const reason = reasonOf(error);
          const field = reason && fieldOf?.(root)[reason];
          const problem: ValidationError = { kind: 'server', message: explain(error) };
          return field ? { ...problem, fieldTree: field } : problem;
        }
      },
      onInvalid: (_submitted, { root }) =>
        root().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });
}
