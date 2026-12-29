import { SCHEMA, toDocument, toText } from './document';

const ELVIRA = '6f1c0a52-3c1e-4b8e-9a51-0d7f5b7c1a11';

describe('what is written in the editor', () => {
  it('is saved as it was read', () => {
    for (const text of [
      '',
      'Una línea',
      'Una\ny otra',
      '## La puerta\n\nEstá **abierta**, y *huele* a ***sal***.',
      '- una cuerda\n- dos **velas**\n\n1. subir\n2. bajar',
      `Es [Elvira](page:${ELVIRA}), **[ella](page:${ELVIRA})** misma`,
      '5 \\* 3 y \\[eso\\]\n\\- no es una lista',
      '**una**\n**dos**',
    ]) {
      expect(toText(toDocument(text))).toBe(text);
    }
  });

  it('never becomes a mark by accident', () => {
    const { nodes } = SCHEMA;
    const text = SCHEMA.text('- *a* [b](page:c)');
    const written = toText(nodes.doc.create(null, nodes.paragraph.create(null, text)));

    expect(written).toBe('\\- \\*a\\* \\[b\\](page:c)');
    expect(toDocument(written).textContent).toBe('- *a* [b](page:c)');
  });

  it('forgets the empty paragraphs and the lines inside a list', () => {
    const { nodes } = SCHEMA;
    const p = (...inside: Parameters<typeof SCHEMA.text>[0][]) =>
      nodes.paragraph.create(
        null,
        inside.flatMap((line, i) => [
          ...(i ? [nodes.break.create()] : []),
          ...(line ? [SCHEMA.text(line)] : []),
        ]),
      );
    const list = nodes.bullets.create(null, nodes.item.create(null, p('uno', 'dos')));

    expect(toText(nodes.doc.create(null, [p(), p('hola'), p(' '), list]))).toBe(
      'hola\n\n- uno dos',
    );
  });
});
