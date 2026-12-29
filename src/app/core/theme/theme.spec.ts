import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('day and night', () => {
  let browserIsDark: boolean;
  let browserChanges: () => void;

  beforeEach(() => {
    browserIsDark = false;
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return browserIsDark;
      },
      addEventListener: (_event: string, listener: () => void) => (browserChanges = listener),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  const chosen = () => [document.documentElement.dataset['theme'], localStorage.getItem('theme')];

  it('follow the browser until somebody chooses', () => {
    const theme = TestBed.inject(Theme);
    expect(theme.current()).toBe('light');

    browserIsDark = true;
    browserChanges();
    expect(theme.current()).toBe('dark');

    theme.change();
    expect(theme.current()).toBe('light');
    expect(chosen()).toEqual(['light', 'light']);

    browserChanges();
    expect(theme.current()).toBe('light');
  });

  it('follow the browser again when the choice is what the browser wants', () => {
    const theme = TestBed.inject(Theme);

    theme.change();
    theme.change();

    expect(theme.current()).toBe('light');
    expect(chosen()).toEqual([undefined, null]);
  });
});
