import { escaped, escapedStart, plain, read } from './marks';

const ELVIRA = '6f1c0a52-3c1e-4b8e-9a51-0d7f5b7c1a11';
const FARO = '0b9d6a3e-7f42-4f0e-8a77-52b1f3a9c022';

/** The same examples as in the server, which also has to read them. */
describe('the marks of a text', () => {
  it('are not part of what somebody reads', () => {
    expect(plain('## La puerta\n\nEstá **abierta**, y huele a *aceite*.')).toBe(
      'La puerta\n\nEstá abierta, y huele a aceite.',
    );
    expect(plain('- una cuerda\n- dos *velas*\n\n1. subir\n12. bajar')).toBe(
      'una cuerda\ndos velas\n\nsubir\nbajar',
    );
    expect(plain(`Habla [Elvira](page:${ELVIRA}) en [el faro](page:${FARO}).`)).toBe(
      'Habla Elvira en el faro.',
    );
  });

  it('are normal letters with a bar in front of them', () => {
    expect(plain(`5 \\* 3 \\*\\*no\\*\\* \\[esto\\](page:${ELVIRA})`)).toBe(
      `5 * 3 **no** [esto](page:${ELVIRA})`,
    );
    expect(plain('\\- no es una lista\n\\## ni un título\nC:\\\\temp')).toBe(
      '- no es una lista\n## ni un título\nC:\\temp',
    );
  });

  it('make paragraphs, titles and lists', () => {
    expect(read('## Uno\nDos\ntres\n\n- a\n- b\n1. c')).toEqual([
      { kind: 'heading', lines: [[{ text: 'Uno' }]] },
      { kind: 'paragraph', lines: [[{ text: 'Dos' }], [{ text: 'tres' }]] },
      { kind: 'bullets', lines: [[{ text: 'a' }], [{ text: 'b' }]] },
      { kind: 'numbers', lines: [[{ text: 'c' }]] },
    ]);
  });

  it('can be one inside the other', () => {
    expect(read(`**Huye, [Elvira](page:${ELVIRA})** o ***corre***`)[0].lines[0]).toEqual([
      { text: 'Huye, ', bold: true },
      { text: 'Elvira', bold: true, page: ELVIRA },
      { text: ' o ' },
      { text: 'corre', bold: true, italic: true },
    ]);
  });

  it('that are not right are only text', () => {
    expect(read('[Elvira](page:nada) y [otra](https://example.com)')[0].lines[0]).toEqual([
      { text: '[Elvira](page:nada) y [otra](https://example.com)' },
    ]);
    expect(read('<b>hola</b> <img src=x onerror=alert(1)>')[0].lines[0]).toEqual([
      { text: '<b>hola</b> <img src=x onerror=alert(1)>' },
    ]);
  });

  it('come back as they were written', () => {
    for (const text of ['5 * 3 = [quince]', 'C:\\temp', '**', 'a\\*b']) {
      expect(plain(escaped(text))).toBe(text);
    }
    for (const line of ['- guion', '## almohadillas', '1. uno', '100. cien']) {
      expect(plain(escapedStart(line))).toBe(line);
      expect(read(escapedStart(line))[0].kind).toBe('paragraph');
    }
  });

  it('take no time in a strange text', () => {
    const start = performance.now();
    for (const strange of ['[', '*', '\\', '[a', '[\\', '](page:', '- ', '1. ']) {
      read(strange.repeat(8000 / strange.length));
    }
    expect(performance.now() - start).toBeLessThan(500);
  });
});
