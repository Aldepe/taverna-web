import { Component, computed, input } from '@angular/core';

/** Lines of the same pen, on a square of 24. */
const ICONS = {
  move: 'M5 3l14 7.5-6.2 1.7L9.7 18z',
  draw: 'M20 3C12.5 4 7.6 8.6 6 15.4L4.4 20l.5-.2L7 15.7c6.2-1 11.3-5.2 13-12.7zM7.5 15.5l6.5-7.5',
  erase: 'M4 15.5l9.5-9.5 6 6L11.5 20H8.5zM9 10.5l6 6',
  measure: 'M2.5 16.5L16.5 2.5l5 5L7.5 21.5zM7 12l2.3 2.3M10 9l2.3 2.3M13 6l2.3 2.3',
  point: 'M12 12h.01M8.5 15.5a5 5 0 1 1 7 0M5.6 18.4a9 9 0 1 1 12.8 0M12 13v8',
  bag: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8v8M8 12h8',
  maps: 'M6 4h11v13.5a2.5 2.5 0 0 0 5 0V16H9v1.5a2.5 2.5 0 0 1-5 0V6a2 2 0 0 1 4 0v2H4M12 8h2M11 12h3',
  grid: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  combat: 'M4.5 4.5L17 17M13.5 18.5l5-5M17 17l3 3M19.5 4.5L7 17M10.5 18.5l-5-5M7 17l-3 3',
  aim: 'M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z',
  die: 'M12 2.2l8.5 4.9v9.8L12 21.8l-8.5-4.9V7.1zM12 7.3l4.8 8.4H7.2zM12 2.2v5.1M20.5 7.1l-3.7 8.6M3.5 7.1l3.7 8.6M7.2 15.7l4.8 6.1 4.8-6.1M3.5 7.1l8.5.2 8.5-.2',
  sound: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.8a2.2 2.2 0 0 0 4 0',
  quiet: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.8a2.2 2.2 0 0 0 4 0M4 3.5l16 17',
  undo: 'M8.5 13.5L4 9l4.5-4.5M4 9h10.5a5.5 5.5 0 0 1 0 11H10',
  redo: 'M15.5 13.5L20 9l-4.5-4.5M20 9H9.5a5.5 5.5 0 0 0 0 11H14',
  nearer: 'M12 5v14M5 12h14',
  farther: 'M5 12h14',
  whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  page: 'M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13',
  model: 'M3 19l3.5-7h11l3.5 7zM9.5 12V7a2.5 2.5 0 0 1 5 0v5',
  close: 'M6 6l12 12M18 6L6 18',
  left: 'M4 4.5V10h5.5M4.5 10A8 8 0 1 1 4 14',
  right: 'M20 4.5V10h-5.5M19.5 10A8 8 0 1 0 20 14',
  freehand: 'M3 17c3-10 6.5-10 7-4.5s3 5 4.5 0 3.5-5 6-4',
  line: 'M5 19L19 5',
  arrow: 'M5 19L19 5M10.5 5H19v8.5',
  rectangle: 'M4 6h16v12H4z',
  circle: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  polygon: 'M12 3.5l8.5 6.5-3.2 10H6.7L3.5 10z',
  text: 'M5 8V5h14v3M12 5v14M9 19h6',
};

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host {
      display: block;
    }

    svg {
      display: block;
      width: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => ICONS[this.name()]);
}
