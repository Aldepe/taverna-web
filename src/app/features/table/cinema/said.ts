import { Component, computed, input } from '@angular/core';
import { read, Span } from '../../../shared/writing/marks';

interface Word extends Omit<Span, 'page'> {
  /** Its place in the whole text, to know when it comes out. */
  at: number;
}

/** How long it takes to write a whole text, at most, in words. A long one goes quicker. */
const LONGEST = 90;

/** A text that is written word by word. Whoever listens gets it all at once. */
@Component({
  selector: 'app-said',
  template: `
    <span class="spoken">{{ whole() }}</span>
    <div aria-hidden="true">
      @for (line of lines(); track $index) {
        <p [class.title]="line.isTitle">
          @if (line.mark) {
            <b class="mark">{{ line.mark }}</b>
          }
          @for (word of line.words; track $index) {
            <span
              class="word"
              [class.bold]="word.bold"
              [class.italic]="word.italic"
              [style.--at]="word.at"
              >{{ word.text }}</span>{{ ' ' }}
          }
        </p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    p + p {
      margin-top: 0.35em;
    }

    .title {
      color: #ffd77a;
      font-family: var(--title-font);
      font-weight: 750;
    }

    .mark {
      margin-right: 0.4em;
      color: #ffd77a;
    }

    .word {
      display: inline-block;
      animation: write 0.55s calc(var(--at) * var(--pace, 55ms) + var(--wait, 0.15s)) both;
    }

    .bold {
      font-weight: 750;
    }

    .italic {
      font-style: italic;
    }

    :host(.still) .word {
      animation: none;
    }

    @keyframes write {
      from {
        opacity: 0;
        filter: blur(4px);
        transform: translateY(0.25em);
      }
    }
  `,
  host: { '[style.--pace.ms]': 'pace()' },
})
export class Said {
  readonly text = input.required<string>();
  readonly title = input('');

  protected readonly whole = computed(() =>
    [this.title(), ...read(this.text()).flatMap(({ lines }) => lines.map(textOf))]
      .filter(Boolean)
      // Each line is a sentence, although nobody has written its full stop.
      .map((line) => (/[.,:;!?…»]$/.test(line) ? line : `${line}.`))
      .join(' '),
  );
  protected readonly lines = computed(() => {
    let at = 0;
    const words = (spans: readonly Span[]): Word[] =>
      spans.flatMap(({ text, bold, italic }) =>
        text
          .split(/\s+/)
          .filter(Boolean)
          .map((word) => ({ text: word, bold, italic, at: at++ })),
      );
    return [
      ...(this.title()
        ? [{ isTitle: true, mark: '', words: words([{ text: this.title() }]) }]
        : []),
      ...read(this.text()).flatMap(({ kind, lines }) =>
        lines.map((spans, i) => ({
          isTitle: kind === 'heading',
          mark: kind === 'bullets' ? '✦' : kind === 'numbers' ? `${i + 1}.` : '',
          words: joined(words(spans)),
        })),
      ),
    ];
  });
  protected readonly pace = computed(() => {
    const many = this.lines().reduce((all, { words }) => all + words.length, 0);
    return 55 * Math.min(1, LONGEST / many);
  });
}

const textOf = (spans: readonly Span[]) => spans.map(({ text }) => text).join('');

/** A comma after something in bold is another part of the text, but not another word. */
function joined(words: Word[]): Word[] {
  return words.reduce<Word[]>((all, word) => {
    const last = all.at(-1);
    if (last && /^[,.;:!?»)…]+$/.test(word.text)) {
      all[all.length - 1] = { ...last, text: last.text + word.text };
      return all;
    }
    return [...all, word];
  }, []);
}
