import { DOCUMENT, inject, Injectable, signal } from '@angular/core';

export type ThemeName = 'light' | 'dark';

/** Day or night. It follows the browser until somebody chooses, and public/theme/apply.js remembers it. */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly browser = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );
  private readonly now = signal<ThemeName>(this.chosen() ?? this.ofTheBrowser());

  readonly current = this.now.asReadonly();

  constructor() {
    this.browser?.addEventListener('change', () => {
      if (!this.chosen()) {
        this.now.set(this.ofTheBrowser());
      }
    });
  }

  /** The light spreads from the point that was touched, in the browsers that can do it. */
  change(from?: { x: number; y: number }): void {
    const next = this.now() === 'dark' ? 'light' : 'dark';
    const root = this.document.documentElement;
    if (!this.document.startViewTransition) {
      this.apply(next);
      return;
    }
    root.dataset['turn'] = 'light';
    root.style.setProperty('--from-x', `${from?.x ?? innerWidth}px`);
    root.style.setProperty('--from-y', `${from?.y ?? 0}px`);
    const transition = this.document.startViewTransition(() => this.apply(next));
    transition.finished.then(
      () => delete root.dataset['turn'],
      () => delete root.dataset['turn'],
    );
  }

  private apply(theme: ThemeName): void {
    const root = this.document.documentElement;
    // What the browser already wanted does not count as a choice, so it can keep changing by itself.
    if (theme === this.ofTheBrowser()) {
      delete root.dataset['theme'];
      this.remember(null);
    } else {
      root.dataset['theme'] = theme;
      this.remember(theme);
    }
    this.now.set(theme);
  }

  private ofTheBrowser(): ThemeName {
    return this.browser?.matches ? 'dark' : 'light';
  }

  private chosen(): ThemeName | undefined {
    return this.document.documentElement.dataset['theme'] as ThemeName | undefined;
  }

  private remember(theme: ThemeName | null): void {
    try {
      if (theme) {
        localStorage.setItem('theme', theme);
      } else {
        localStorage.removeItem('theme');
      }
    } catch {
      // It lasts until the page is closed.
    }
  }
}
