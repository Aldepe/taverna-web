import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { open, PretendServer } from '../../../testing/pretend-server';
import { ConnectionLost, Refusal } from '../problems/problems';
import { isAnOldPage, loadAgain } from '../problems/old-page';
import { Failures } from './failures';

const jon = { id: 'jon', email: 'jon@example.com', name: 'Jon', keeper: false };
const TELL = 'POST /api/v1/failures';

async function inside(account: object | null = jon) {
  const server = new PretendServer()
    .on('GET /api/v1/session', {
      ...(account && { account }),
      ...{ firstAccount: false, sendsMail: false, version: '1' },
    })
    .on('GET /api/v1/campaigns', [])
    .on(TELL, { code: 'K7F2' });
  const web = await open(server, account ? '/campanas' : '/entrar');
  const fail = async (error: unknown) => {
    TestBed.inject(ErrorHandler).handleError(error);
    await web.settle();
  };
  return { ...web, server, fail };
}

describe('what nobody expected in a page', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('is told to the server, and whoever is there gets its code', async () => {
    const web = await inside();
    await web.fail(new TypeError('x is undefined'));

    expect(web.server.received(TELL)).toEqual([
      {
        doing: 'campanas',
        message: 'TypeError: x is undefined',
        trace: expect.any(String) as string,
      },
    ]);
    expect(TestBed.inject(Failures).unread()).toBe('K7F2');
  });

  it('is told once, and not for ever', async () => {
    const web = await inside();
    await web.fail(new Error('Again'));
    await web.fail(new Error('Again'));
    expect(web.server.received(TELL)).toHaveLength(1);

    for (let i = 0; i < 20; i++) {
      await web.fail(new Error(`Another ${i}`));
    }
    expect(web.server.received(TELL)).toHaveLength(10);
  });

  it('is not a cut, nor a rule, nor what the server already knows', async () => {
    const web = await inside();
    await web.fail(new ConnectionLost());
    await web.fail(new Refusal('NOT_YOUR_TURN'));
    await web.fail(new HttpErrorResponse({ status: 500 }));
    await web.fail(new Error('ResizeObserver loop completed with undelivered notifications.'));

    expect(web.server.received(TELL)).toEqual([]);
  });

  it('is not told by whoever is outside', async () => {
    const web = await inside(null);
    await web.fail(new Error('Broken'));

    expect(web.server.received(TELL)).toEqual([]);
  });

  it('does not make it worse when the server does not answer either', async () => {
    const web = await inside();
    web.server.on(TELL, () => new HttpErrorResponse({ status: 0 }));
    await web.fail(new Error('Broken'));

    expect(web.server.received(TELL)).toHaveLength(1);
  });
});

describe('a page from before an update', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it.each([
    'Failed to fetch dynamically imported module: http://localhost/chunk-ABC.js',
    'error loading dynamically imported module: http://localhost/chunk-ABC.js',
    'Importing a module script failed.',
  ])('is recognised in every browser: %s', (message) => {
    expect(isAnOldPage(new TypeError(message))).toBe(true);
    expect(isAnOldPage(new TypeError('x is undefined'))).toBe(false);
  });

  it('is loaded again only once', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });

    expect(loadAgain('/campanas')).toBe(true);
    expect(loadAgain('/campanas')).toBe(false);
    expect(assign).toHaveBeenCalledExactlyOnceWith('/campanas');
    vi.unstubAllGlobals();
  });
});
