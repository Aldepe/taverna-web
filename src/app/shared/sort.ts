import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Where something has been left: in which list, and behind which one. Without it, it is the first. */
export interface Sorted {
  id: string;
  list: string;
  after?: string;
}

/** How far it has to go to be moved and not only touched, and how near the edge the list begins to go on. */
const OUT = 6;
const EDGE = 48;

/**
 * To take something by its grip and leave it in another place. What can be moved says so with `data-sort`, which is its
 * identifier, and `data-kind`. It can go to any list with `data-list` of the same kind, also an empty one. With the
 * keyboard, each page offers the same in its menu.
 */
@Directive({
  selector: '[appSort]',
  host: { '(pointerdown)': 'grab($event)' },
})
export class Sort {
  readonly appSort = output<Sorted>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private stop?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop?.abort());
  }

  protected grab(event: PointerEvent): void {
    const grip = (event.target as HTMLElement).closest('.grip');
    const taken = grip?.closest<HTMLElement>('[data-sort]');
    if (!grip || !taken || event.button) {
      return;
    }
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    const { kind, sort: id } = taken.dataset;
    const stop = (this.stop = new AbortController());
    const { signal } = stop;
    let target: { over: HTMLElement; where: 'before' | 'after' | 'inside' } | undefined;
    let moving = false;

    const mark = (next?: typeof target) => {
      target?.over.removeAttribute('data-drop');
      target = next;
      target?.over.setAttribute('data-drop', target.where);
    };
    const end = () => {
      stop.abort();
      const last = target;
      mark();
      taken.classList.remove('lifted');
      taken.style.removeProperty('transform');
      return last;
    };
    const move = ({ clientX, clientY }: PointerEvent) => {
      const [x, y] = [clientX - event.clientX, clientY - event.clientY];
      if (!moving && Math.hypot(x, y) < OUT) {
        return;
      }
      moving = true;
      taken.classList.add('lifted');
      taken.style.transform = `translate(${x}px, ${y}px)`;
      this.scroll(clientY);
      mark(this.nearest(taken, kind!, clientX, clientY));
    };
    const drop = () => {
      const last = end();
      if (last && id) {
        this.appSort.emit({ id, ...this.placeOf(taken, last.over, last.where) });
      }
    };
    grip.addEventListener('pointermove', move as EventListener, { signal });
    grip.addEventListener('pointerup', drop, { signal });
    grip.addEventListener('pointercancel', end, { signal });
    addEventListener('keydown', ({ key }) => key === 'Escape' && end(), { signal });
  }

  /** The nearest one, or the nearest list that has nothing yet. */
  private nearest(taken: HTMLElement, kind: string, x: number, y: number) {
    const all = [
      ...this.host.querySelectorAll<HTMLElement>(`[data-sort][data-kind='${kind}']`),
      ...[...this.host.querySelectorAll<HTMLElement>(`[data-list][data-of='${kind}']`)].filter(
        (list) => !list.querySelector(`[data-sort]:not([data-sort='${taken.dataset['sort']}'])`),
      ),
    ].filter((each) => each !== taken && !taken.contains(each));
    let best: { over: HTMLElement; where: 'before' | 'after' | 'inside' } | undefined;
    let least = Infinity;
    for (const over of all) {
      const { left, right, top, bottom } = over.getBoundingClientRect();
      const away = Math.hypot(
        Math.max(left - x, 0, x - right),
        Math.max(top - y, 0, y - bottom) * 2,
      );
      if (away < least) {
        least = away;
        const isAList = over.dataset['list'] !== undefined && over.dataset['sort'] === undefined;
        best = { over, where: isAList ? 'inside' : y < (top + bottom) / 2 ? 'before' : 'after' };
      }
    }
    return best;
  }

  private placeOf(taken: HTMLElement, over: HTMLElement, where: string): Omit<Sorted, 'id'> {
    if (where === 'inside') {
      return { list: over.dataset['list'] ?? '' };
    }
    const list = over.closest<HTMLElement>('[data-list]')!;
    if (where === 'after') {
      return { list: list.dataset['list'] ?? '', after: over.dataset['sort'] };
    }
    const row = [
      ...list.querySelectorAll<HTMLElement>(`[data-sort][data-kind='${over.dataset['kind']}']`),
    ].filter((each) => each !== taken);
    return { list: list.dataset['list'] ?? '', after: row[row.indexOf(over) - 1]?.dataset['sort'] };
  }

  private scroll(y: number): void {
    let box: HTMLElement | null = this.host;
    while (box && box.scrollHeight <= box.clientHeight) {
      box = box.parentElement;
    }
    if (box) {
      const { top, bottom } = box.getBoundingClientRect();
      const [from, to] = [Math.max(top, 0), Math.min(bottom, innerHeight)];
      box.scrollBy(0, y < from + EDGE ? -12 : y > to - EDGE ? 12 : 0);
    }
  }
}
