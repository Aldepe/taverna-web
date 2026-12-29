import { HttpErrorResponse } from '@angular/common/http';
import { explain, reasonOf } from './problems';

const answer = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('what went wrong', () => {
  it('is said with the words of each reason', () => {
    const refused = answer(409, { status: 409, reason: 'CHANGED_MEANWHILE' });

    expect(reasonOf(refused)).toBe('CHANGED_MEANWHILE');
    expect(explain(refused)).toContain('ha cambiado desde que la abriste');
  });

  it('is understood when it arrives as plain text', () => {
    expect(reasonOf(answer(409, '{"status":409,"reason":"STILL_A_DM"}'))).toBe('STILL_A_DM');
    expect(reasonOf(answer(502, '<html>Bad Gateway</html>'))).toBeUndefined();
    expect(reasonOf(answer(500, 'null'))).toBeUndefined();
  });

  it('is also said when there is no reason', () => {
    expect(explain(answer(0))).toContain('Taverna no responde');
    expect(explain(answer(429))).toContain('Espera un cuarto de hora');
    expect(explain(answer(503))).toContain('La base de datos no responde');
    expect(explain(answer(500))).toContain('Algo ha fallado');
  });

  it('never shows what it does not understand', () => {
    const strange = answer(400, { reason: 'toString', detail: 'NullPointerException' });

    expect(reasonOf(strange)).toBeUndefined();
    expect(explain(strange)).toBe('Algo ha fallado en Taverna. Prueba otra vez.');
    expect(explain(new Error('boom'))).toBe('Algo ha fallado en Taverna. Prueba otra vez.');
  });
});
