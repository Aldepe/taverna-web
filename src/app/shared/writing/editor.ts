import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { baseKeymap, chainCommands, setBlockType, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import {
  InputRule,
  inputRules,
  textblockTypeInputRule,
  wrappingInputRule,
} from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { MarkType, NodeType } from 'prosemirror-model';
import { liftListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { Command, EditorState, Plugin, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { Icon, IconName } from '../codex/icon';
import { SCHEMA, toDocument, toText } from './document';

/** Somebody or something that can be mentioned. */
export interface Named {
  page: string;
  name: string;
  /** Another name that whoever writes may think of first. */
  also?: string;
  icon: IconName;
  colour: string;
  /** What it is, such as "Personaje". */
  kind: string;
}

interface Suggestion {
  from: number;
  to: number;
  asked: string;
  left: number;
  top: number;
}

/** What comes after an @, with a space at most, because many names have two words. */
const MENTION = /(?:^|[\s(«¿¡"'“])@([^\s@]{0,30}(?: [^\s@]{1,30})?)$/;
const MOST = 6;

const { nodes, marks } = SCHEMA;

const newLine: Command = (state, dispatch) => {
  if (
    !state.selection.$from.parent.inlineContent ||
    state.selection.$from.parent.type.spec.defining
  ) {
    return false;
  }
  dispatch?.(state.tr.replaceSelectionWith(nodes.break.create()).scrollIntoView());
  return true;
};

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

let editors = 0;

/**
 * A text while somebody writes it, which looks the same as when it is read. ProseMirror lives only in here: a text
 * comes in and another one goes out. This file is only downloaded by whoever can write.
 */
@Component({
  selector: 'app-editor',
  imports: [Icon],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      class="tools"
      role="toolbar"
      [attr.aria-label]="'Formato de ' + label()"
      (mousedown)="$event.preventDefault()"
    >
      @for (tool of tools; track tool.name) {
        <button
          type="button"
          [attr.aria-label]="tool.name"
          [title]="tool.name + (tool.key ? ' (' + tool.key + ')' : '')"
          [attr.aria-pressed]="tool.active ? active().has(tool.icon) : null"
          (click)="use(tool.command)"
        >
          <app-icon [name]="tool.icon" />
        </button>
      }
      @if (names().length) {
        <button
          type="button"
          aria-label="Nombrar a alguien"
          title="Nombrar a alguien (@)"
          (click)="at()"
        >
          <app-icon name="mention" />
        </button>
      }
    </div>
    <div #paper class="paper"></div>
    @if (options().length && suggestion(); as it) {
      <ul
        class="names"
        role="listbox"
        aria-label="A quién"
        [id]="id"
        [style.left.px]="it.left"
        [style.top.px]="it.top"
        (mousedown)="$event.preventDefault()"
      >
        @for (option of options(); track option.page) {
          <!-- The keyboard stays in the text, and from there it goes up and down this list. -->
          <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
          <li
            role="option"
            [id]="id + '-' + $index"
            [attr.aria-selected]="$index === chosen()"
            (click)="mention(option)"
          >
            <app-icon [name]="option.icon" [style.background]="option.colour" />
            <span>{{ option.name }}</span>
            <small>{{ option.also || option.kind }}</small>
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './editor.scss',
})
export class Editor {
  readonly text = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  /** Who can be mentioned. */
  readonly names = input<readonly Named[]>([]);
  /** Each time that something is different. */
  readonly written = output<string>();
  readonly finished = output();
  /** Somebody wants to go to the page of a mention. */
  readonly visited = output<string>();

  protected readonly id = `names-${++editors}`;
  private readonly paper = viewChild.required<ElementRef<HTMLElement>>('paper');
  private view?: EditorView;
  /** The last text that has come from outside, to know whether somebody has written anything since then. */
  private base = '';

  protected readonly active = signal<ReadonlySet<string>>(new Set());
  protected readonly suggestion = signal<Suggestion | undefined>(undefined);
  protected readonly chosen = signal(0);
  protected readonly options = computed(() => {
    const asked = plain(this.suggestion()?.asked ?? '');
    const starts = (name: string) => plain(name).startsWith(asked);
    return this.suggestion()
      ? this.names()
          .filter(({ name, also = '' }) => plain(`${name} ${also}`).includes(asked))
          .sort((one, other) => Number(starts(other.name)) - Number(starts(one.name)))
          .slice(0, MOST)
      : [];
  });

  protected readonly tools: {
    name: string;
    icon: IconName;
    key?: string;
    active: boolean;
    command: Command;
  }[] = [
    {
      name: 'Negrita',
      icon: 'bold',
      key: 'Ctrl + B',
      active: true,
      command: toggleMark(marks.bold),
    },
    {
      name: 'Cursiva',
      icon: 'italic',
      key: 'Ctrl + I',
      active: true,
      command: toggleMark(marks.italic),
    },
    {
      name: 'Título',
      icon: 'title',
      active: true,
      command: this.or('heading', setBlockType(nodes.heading)),
    },
    {
      name: 'Lista',
      icon: 'bullets',
      active: true,
      command: this.or('bullets', wrapInList(nodes.bullets)),
    },
    {
      name: 'Lista con números',
      icon: 'numbers',
      active: true,
      command: this.or('numbers', wrapInList(nodes.numbers)),
    },
  ];

  constructor() {
    afterNextRender(() => this.begin());
    effect(() => {
      const text = this.text();
      untracked(() => this.receive(text));
    });
    effect(() => {
      const [options, chosen] = [this.options(), this.chosen()];
      this.view?.setProps({
        attributes: () => this.attributes(options.length ? chosen : undefined),
      });
    });
    inject(DestroyRef).onDestroy(() => this.view?.destroy());
  }

  focus(): void {
    this.view?.focus();
  }

  private begin(): void {
    this.base = this.text().trim();
    this.view = new EditorView(this.paper().nativeElement, {
      state: this.stateOf(this.base),
      attributes: () => this.attributes(),
      dispatchTransaction: (step) => {
        const view = this.view!;
        view.updateState(view.state.apply(step));
        this.look(view.state);
        if (step.docChanged && !step.getMeta('from outside')) {
          this.written.emit(toText(view.state.doc));
        }
      },
      handleKeyDown: (_view, event) => this.choose(event),
      handleClickOn: (_view, _at, node, _from, _event, direct) => {
        if (direct && node.type === nodes.mention) {
          this.visited.emit(node.attrs['page'] as string);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        blur: () => {
          this.suggestion.set(undefined);
          this.finished.emit();
        },
      },
    });
  }

  private attributes(chosen?: number): Record<string, string> {
    return {
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': this.label(),
      ...(this.hint() && { 'data-hint': this.hint() }),
      ...(chosen !== undefined && {
        'aria-controls': this.id,
        'aria-activedescendant': `${this.id}-${chosen}`,
      }),
    };
  }

  private stateOf(text: string): EditorState {
    return EditorState.create({
      doc: toDocument(text),
      plugins: [
        history(),
        inputRules({
          rules: [
            textblockTypeInputRule(/^##? $/, nodes.heading),
            wrappingInputRule(/^\s*[-*] $/, nodes.bullets),
            wrappingInputRule(/^\s*1[.)] $/, nodes.numbers),
            // The space that a mention leaves behind it is not for a comma.
            new InputRule(/￼ ([.,;:!?)»…])$/, ({ tr }, [, sign], _from, to) =>
              tr.insertText(sign, to - 1, to),
            ),
          ],
        }),
        keymap({
          'Mod-z': undo,
          'Mod-y': redo,
          'Shift-Mod-z': redo,
          'Mod-b': toggleMark(marks.bold),
          'Mod-i': toggleMark(marks.italic),
          Enter: splitListItem(nodes.item),
          'Shift-Enter': newLine,
          Backspace: atTheStart(liftListItem(nodes.item)),
        }),
        keymap(baseKeymap),
        // The hint is only seen while there is nothing.
        new Plugin({
          props: { attributes: ({ doc }) => ({ class: toText(doc) ? '' : 'nothing' }) },
        }),
      ],
    });
  }

  /** What comes from outside takes the place of what there was, unless somebody is in the middle of something. */
  private receive(text: string): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const [now, next] = [toText(view.state.doc).trim(), text.trim()];
    if (now === next) {
      this.base = next;
    } else if (now === this.base) {
      this.base = next;
      const { doc, tr } = view.state;
      const change = tr.replaceWith(0, doc.content.size, toDocument(next).content);
      view.dispatch(change.setMeta('from outside', true).setMeta('addToHistory', false));
    }
  }

  // The tools

  protected use(command: Command): void {
    const view = this.view!;
    command(view.state, view.dispatch, view);
    view.focus();
  }

  /** The same button puts it and takes it away. */
  private or(name: string, put: Command): Command {
    return (state, dispatch, view) => {
      if (!isInside(state, nodes[name])) {
        // From one kind of list to the other, or from a title to a list.
        const free = chainCommands(liftListItem(nodes.item), setBlockType(nodes.paragraph));
        if (!put(state, undefined, view) && dispatch && view) {
          free(state, dispatch, view);
          return put(view.state, view.dispatch, view);
        }
        return put(state, dispatch, view);
      }
      return name === 'heading'
        ? setBlockType(nodes.paragraph)(state, dispatch, view)
        : liftListItem(nodes.item)(state, dispatch, view);
    };
  }

  private look(state: EditorState): void {
    this.active.set(
      new Set([
        ...(isMarked(state, marks.bold) ? ['bold'] : []),
        ...(isMarked(state, marks.italic) ? ['italic'] : []),
        ...(isInside(state, nodes.heading) ? ['title'] : []),
        ...(isInside(state, nodes.bullets) ? ['bullets'] : []),
        ...(isInside(state, nodes.numbers) ? ['numbers'] : []),
      ]),
    );
    this.suggest(state);
  }

  // The mentions

  /** The button writes the @, which is what opens the list. */
  protected at(): void {
    const view = this.view!;
    const { $from } = view.state.selection;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
    view.dispatch(view.state.tr.insertText(/\S$/.test(before) ? ' @' : '@'));
    view.focus();
  }

  private suggest({ selection }: EditorState): void {
    const { $from, empty } = selection;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
    const found = empty && this.names().length ? MENTION.exec(before) : null;
    if (!found) {
      this.suggestion.set(undefined);
      return;
    }
    const from = $from.pos - found[1].length - 1;
    const [letter, box] = [
      this.view!.coordsAtPos(from),
      this.paper().nativeElement.parentElement!.getBoundingClientRect(),
    ];
    if (found[1] !== untracked(this.suggestion)?.asked) {
      this.chosen.set(0);
    }
    this.suggestion.set({
      ...{ from, to: $from.pos, asked: found[1] },
      ...{
        left: Math.min(letter.left - box.left, box.width - 240),
        top: letter.bottom - box.top + 4,
      },
    });
  }

  /** While the list is open, some keys are for it. */
  private choose({ key }: KeyboardEvent): boolean {
    const options = this.options();
    if (!options.length) {
      return false;
    }
    switch (key) {
      case 'ArrowDown':
        this.chosen.update((now) => (now + 1) % options.length);
        return true;
      case 'ArrowUp':
        this.chosen.update((now) => (now + options.length - 1) % options.length);
        return true;
      case 'Enter':
      case 'Tab':
        this.mention(options[this.chosen()] ?? options[0]);
        return true;
      case 'Escape':
        this.suggestion.set(undefined);
        return true;
      default:
        return false;
    }
  }

  protected mention({ page, name }: Named): void {
    const [view, it] = [this.view!, this.suggestion()!];
    const mention = nodes.mention.create({ page, name });
    const change = view.state.tr.replaceWith(it.from, it.to, [mention, SCHEMA.text(' ')]);
    change.setSelection(TextSelection.create(change.doc, it.from + 2));
    view.dispatch(change.scrollIntoView());
    this.suggestion.set(undefined);
    view.focus();
  }
}

/** Only when there is nothing before in that line. Otherwise the key does what it always does. */
const atTheStart =
  (command: Command): Command =>
  (state, dispatch, view) => {
    const { $from, empty } = state.selection;
    return empty && $from.parentOffset === 0 && command(state, dispatch, view);
  };

function isInside({ selection: { $from } }: EditorState, type: NodeType): boolean {
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type === type) {
      return true;
    }
  }
  return false;
}

function isMarked({ selection, storedMarks, doc }: EditorState, type: MarkType): boolean {
  const { from, to, empty, $from } = selection;
  return empty ? !!type.isInSet(storedMarks ?? $from.marks()) : doc.rangeHasMark(from, to, type);
}
