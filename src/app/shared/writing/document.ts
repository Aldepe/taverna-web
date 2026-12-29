import { DOMOutputSpec, Mark, Node, Schema } from 'prosemirror-model';
import { Block, escaped, escapedStart, read, Span } from './marks';

const element = (tag: string) => (): DOMOutputSpec => [tag, 0];

/** What a text can have in the editor. Whatever is not here is lost when somebody pastes it. */
export const SCHEMA = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      ...{ group: 'block', content: 'inline*' },
      ...{ parseDOM: [{ tag: 'p' }], toDOM: element('p') },
    },
    heading: {
      ...{ group: 'block', content: 'text*', defining: true },
      parseDOM: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag) => ({ tag })),
      toDOM: element('h3'),
    },
    bullets: {
      ...{ group: 'block', content: 'item+' },
      ...{ parseDOM: [{ tag: 'ul' }], toDOM: element('ul') },
    },
    numbers: {
      ...{ group: 'block', content: 'item+' },
      ...{ parseDOM: [{ tag: 'ol' }], toDOM: element('ol') },
    },
    item: {
      ...{ content: 'paragraph', defining: true },
      ...{ parseDOM: [{ tag: 'li' }], toDOM: element('li') },
    },
    mention: {
      ...{ group: 'inline', inline: true, atom: true },
      attrs: { page: { validate: 'string' }, name: { validate: 'string' } },
      parseDOM: [
        {
          tag: 'a[data-page]',
          getAttrs: (link) => ({ page: link.dataset['page'], name: link.textContent }),
        },
      ],
      toDOM: ({ attrs }) => [
        'a',
        { 'data-page': attrs['page'] as string },
        attrs['name'] as string,
      ],
    },
    break: {
      ...{ group: 'inline', inline: true, selectable: false },
      ...{ parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    },
    text: { group: 'inline' },
  },
  marks: {
    bold: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b' }],
      toDOM: () => ['strong', 0],
    },
    italic: {
      parseDOM: [{ tag: 'em' }, { tag: 'i' }],
      toDOM: () => ['em', 0],
    },
  },
});

const { nodes, marks } = SCHEMA;

/** From the text that is saved to what the editor works with. */
export function toDocument(text: string): Node {
  const blocks = read(text).map(toNode);
  return nodes.doc.create(null, blocks.length ? blocks : nodes.paragraph.create());
}

function toNode({ kind, lines }: Block): Node {
  switch (kind) {
    case 'heading':
      return nodes.heading.create(
        null,
        lines.flatMap((line) => line.map(toPlainInline)),
      );
    case 'bullets':
    case 'numbers':
      return nodes[kind].create(
        null,
        lines.map((line) =>
          nodes.item.create(null, nodes.paragraph.create(null, line.map(toInline))),
        ),
      );
    default:
      return nodes.paragraph.create(
        null,
        lines.flatMap((line, i) => [...(i ? [nodes.break.create()] : []), ...line.map(toInline)]),
      );
  }
}

const toPlainInline = ({ text }: Span): Node => SCHEMA.text(text);

function toInline({ text, bold, italic, page }: Span): Node {
  const how = [...(bold ? [marks.bold.create()] : []), ...(italic ? [marks.italic.create()] : [])];
  return page ? nodes.mention.create({ page, name: text }, null, how) : SCHEMA.text(text, how);
}

/** And back. */
export function toText(document: Node): string {
  const blocks: string[] = [];
  document.forEach((node) => {
    const lines: string[] = [];
    switch (node.type.name) {
      case 'heading':
        lines.push(`## ${lineOf(node)}`);
        break;
      case 'bullets':
        node.forEach((item) => lines.push(`- ${lineOf(item.firstChild!)}`));
        break;
      case 'numbers':
        node.forEach((item, _at, i) => lines.push(`${i + 1}. ${lineOf(item.firstChild!)}`));
        break;
      default:
        lines.push(...lineOf(node, '\n').split('\n').map(escapedStart));
    }
    const block = lines.join('\n');
    if (block.trim()) {
      blocks.push(block);
    }
  });
  return blocks.join('\n\n');
}

function lineOf(node: Node, between = ' '): string {
  let [line, bold, italic] = ['', false, false];
  const goTo = (how: readonly Mark[]) => {
    const [nowBold, nowItalic] = ['bold', 'italic'].map((name) =>
      how.some((mark) => mark.type.name === name),
    );
    line += (nowBold !== bold ? '**' : '') + (nowItalic !== italic ? '*' : '');
    [bold, italic] = [nowBold, nowItalic];
  };
  node.forEach((child) => {
    if (child.type.name === 'break') {
      // Each line begins again without marks.
      goTo([]);
      line += between;
      return;
    }
    goTo(child.marks);
    const { page, name } = child.attrs as { page?: string; name?: string };
    line += page ? `[${escaped(name ?? '')}](page:${page})` : escaped(child.text ?? '');
  });
  goTo([]);
  return line;
}
