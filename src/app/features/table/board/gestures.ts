import { Place } from '../../../shared/geometry/grid';

/** What a finger or a mouse is doing, from the moment that it goes down until it goes up. */
export interface Action {
  move?: (at: Place, event: PointerEvent) => void;
  end?: (at: Place, event: PointerEvent) => void;
  /** Something else has begun, so this has not happened. */
  cancel?: () => void;
}

export interface Listener {
  /** A finger goes down. What it does until it goes up is decided here. */
  begin: (at: Place, event: PointerEvent) => Action;
  /** The map goes with the finger. */
  pan: (from: Place, to: Place) => void;
  zoom: (by: number, at: Place) => void;
  /** The mouse goes over it without pressing. */
  hover: (at: Place) => void;
}

/**
 * Turns what the fingers do over the map into something with a meaning. One of them uses the tool, and two of them move
 * the map whatever the tool is.
 */
export class Gestures {
  private readonly fingers = new Map<number, Place>();
  private action?: Action;
  private readonly stop = new AbortController();

  constructor(
    private readonly surface: HTMLElement,
    private readonly listener: Listener,
  ) {
    const { signal } = this.stop;
    surface.addEventListener('pointerdown', (event) => this.down(event), { signal });
    surface.addEventListener('pointermove', (event) => this.move(event), { signal });
    surface.addEventListener('pointerup', (event) => this.up(event), { signal });
    surface.addEventListener('pointercancel', (event) => this.lose(event), { signal });
    surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    surface.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        // Pinching on a trackpad also arrives here, and with much smaller steps.
        const step = event.deltaY * (event.deltaMode ? 30 : 1) * (event.ctrlKey ? 6 : 1);
        listener.zoom(Math.exp(step * 0.0012), this.at(event));
      },
      { signal, passive: false },
    );
  }

  /** Whatever was being done has not happened. */
  cancel(): void {
    this.action?.cancel?.();
    this.action = undefined;
  }

  close(): void {
    this.cancel();
    this.stop.abort();
  }

  private down(event: PointerEvent): void {
    this.surface.setPointerCapture(event.pointerId);
    const at = this.at(event);
    this.fingers.set(event.pointerId, at);
    if (this.fingers.size > 1) {
      this.cancel();
      return;
    }
    // The other buttons of the mouse always take the map along.
    this.action = event.button ? this.panning(at) : this.listener.begin(at, event);
  }

  private move(event: PointerEvent): void {
    const before = this.fingers.get(event.pointerId);
    const at = this.at(event);
    if (!before) {
      this.listener.hover(at);
      return;
    }
    if (this.fingers.size === 2) {
      const [other] = [...this.fingers].filter(([id]) => id !== event.pointerId);
      this.pinch(before, at, other[1]);
    } else if (this.fingers.size === 1) {
      this.action?.move?.(at, event);
    }
    this.fingers.set(event.pointerId, at);
  }

  private up(event: PointerEvent): void {
    if (this.fingers.delete(event.pointerId) && !this.fingers.size) {
      const { action } = this;
      this.action = undefined;
      action?.end?.(this.at(event), event);
    }
  }

  private lose(event: PointerEvent): void {
    this.fingers.delete(event.pointerId);
    this.cancel();
  }

  private pinch(before: Place, now: Place, other: Place): void {
    const middle = (a: Place) => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
    const wide = (a: Place) => Math.max(1, Math.hypot(a.x - other.x, a.y - other.y));
    this.listener.pan(middle(before), middle(now));
    this.listener.zoom(wide(before) / wide(now), middle(now));
  }

  panning(from: Place): Action {
    let last = from;
    return {
      move: (at) => {
        this.listener.pan(last, at);
        last = at;
      },
    };
  }

  private at(event: MouseEvent): Place {
    const { left, top } = this.surface.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
}
