import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import dragon from './models/dragon.glb' with { loader: 'file' };
import horse from './models/horse.glb' with { loader: 'file' };
import knight from './models/knight.glb' with { loader: 'file' };
import day from './pictures/day.webp' with { loader: 'file' };
import night from './pictures/night.webp' with { loader: 'file' };
import type { Player } from './scene/player';

const STOPPED = 'duel-stopped';

/**
 * A knight against a dragon. First it is only a picture, and it comes alive where there is a graphics card for it.
 * It stays still for the people who asked their device for less movement, unless they start it.
 */
@Component({
  selector: 'app-duel',
  templateUrl: './duel.html',
  styleUrl: './duel.scss',
})
export class Duel {
  readonly night = input.required<boolean>();

  protected readonly picture = computed(() => (this.night() ? night : day));
  /** Whether this device can move it, whether somebody wants it, and whether it is already on the screen. */
  protected readonly able = signal(false);
  protected readonly wanted = signal(false);
  protected readonly seen = signal(false);
  protected readonly label = computed(() =>
    this.wanted() ? 'Parar la animación' : 'Poner en marcha la animación',
  );

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly player = signal<Player | undefined>(undefined);
  /** Nobody sees it when the page is behind another one or it has gone out of the window. */
  private readonly looked = signal(true);
  private loading = false;
  private gone = false;

  constructor() {
    const destroyed = inject(DestroyRef);
    destroyed.onDestroy(() => (this.gone = true));
    afterNextRender(() => {
      if (!hasGraphics()) {
        return;
      }
      this.able.set(true);
      this.wanted.set(!prefersStillness() && !wasStopped());
      const { nativeElement: canvas } = this.canvas();
      let near = true;
      const look = () => this.looked.set(near && !document.hidden);
      const sight = new IntersectionObserver(([entry]) => {
        near = entry.isIntersecting;
        look();
      });
      sight.observe(canvas);
      document.addEventListener('visibilitychange', look);
      destroyed.onDestroy(() => {
        sight.disconnect();
        document.removeEventListener('visibilitychange', look);
      });
    });
    effect(() => {
      const player = this.player();
      if (this.wanted() && this.looked()) {
        if (player) {
          player.play();
        } else {
          void this.load(destroyed);
        }
      } else {
        player?.stop();
      }
    });
    effect(() => this.player()?.setNight(this.night()));
  }

  protected toggle(): void {
    this.wanted.update((wanted) => !wanted);
    remember(!this.wanted());
  }

  private async load(destroyed: DestroyRef): Promise<void> {
    if (this.loading) {
      return;
    }
    this.loading = true;
    const { nativeElement: canvas } = this.canvas();
    try {
      // The form is what people came for, so it goes first.
      await new Promise((ready) => setTimeout(ready, 300));
      const { openDuel } = await import('./scene/open-duel');
      const { player, close } = await openDuel(
        canvas,
        { horse, knight, dragon },
        this.night(),
        () => this.giveUp(),
      );
      if (this.gone) {
        close();
        return;
      }
      destroyed.onDestroy(close);
      this.player.set(player);
      this.seen.set(true);
    } catch {
      this.giveUp();
    }
  }

  /** The picture is still there. */
  private giveUp(): void {
    this.wanted.set(false);
    this.able.set(false);
    this.seen.set(false);
  }
}

function prefersStillness(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Without a graphics card the processor would have to draw everything, and it is too much for it. */
function hasGraphics(): boolean {
  if (!('WebGL2RenderingContext' in globalThis)) {
    return false;
  }
  const probe = document.createElement('canvas');
  const context = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!context;
}

function wasStopped(): boolean {
  try {
    return localStorage.getItem(STOPPED) !== null;
  } catch {
    return false;
  }
}

function remember(stopped: boolean): void {
  try {
    if (stopped) {
      localStorage.setItem(STOPPED, 'yes');
    } else {
      localStorage.removeItem(STOPPED);
    }
  } catch {
    // It lasts until the page is closed.
  }
}
