import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Weather } from '../../../core/api/models';

interface Mote {
  x: number;
  y: number;
  /** How near it is, which makes it bigger and quicker. */
  near: number;
  seed: number;
}

interface Kind {
  many: number;
  /** How far it goes in a second, in parts of the screen. */
  fall: number;
  drift: number;
  paint: (pen: CanvasRenderingContext2D, mote: Mote, x: number, y: number, time: number) => void;
}

const dot =
  (colour: string, size: number, glow: number): Kind['paint'] =>
  (pen, { near, seed }, x, y, time) => {
    pen.globalAlpha = 0.18 + 0.5 * near * (1 - glow + glow * Math.sin(time / 500 + seed * 90));
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(x, y, 0.8 + near * size, 0, 7);
    pen.fill();
  };

const KINDS: Partial<Record<Weather, Kind>> = {
  DUST: { many: 46, fall: -0.02, drift: 0.012, paint: dot('#ffe2a0', 2, 0.4) },
  SNOW: { many: 110, fall: 0.09, drift: 0.03, paint: dot('#ffffff', 2.8, 0) },
  EMBERS: { many: 60, fall: -0.11, drift: 0.035, paint: dot('#ff9a3d', 2.2, 0.6) },
  RAIN: {
    ...{ many: 130, fall: 1.5, drift: -0.05 },
    paint: (pen, { near }, x, y) => {
      pen.globalAlpha = 0.1 + near * 0.22;
      pen.strokeStyle = '#c8d4eb';
      pen.lineWidth = 1 + near;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x - 2, y + 16 + near * 22);
      pen.stroke();
    },
  },
};

/** What floats or falls in front of a scene. It rests while nobody can see it. */
@Component({
  selector: 'app-air',
  template: `<canvas #canvas></canvas>`,
  styles: `
    :host,
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
  `,
})
export class Air {
  readonly weather = input<Weather>('DUST');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    let [frame, last] = [0, 0];
    const motes = Array.from({ length: 130 }, (): Mote => ({
      ...{ x: Math.random(), y: Math.random(), near: Math.random(), seed: Math.random() },
    }));
    const step = (time: number) => {
      frame = requestAnimationFrame(step);
      const seconds = Math.min(0.05, (time - last) / 1000);
      last = time;
      this.paint(motes, seconds, time);
    };
    afterNextRender(() => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        frame = requestAnimationFrame(step);
      }
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame));
  }

  private paint(motes: readonly Mote[], seconds: number, time: number): void {
    const canvas = this.canvas().nativeElement;
    const [pen, kind] = [canvas.getContext('2d'), KINDS[this.weather()]];
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== width || canvas.height !== height) {
      Object.assign(canvas, { width, height });
    }
    pen?.clearRect(0, 0, width, height);
    if (!pen || !kind) {
      return;
    }
    for (const mote of motes.slice(0, kind.many)) {
      const speed = 0.5 + mote.near * 0.8;
      mote.y += kind.fall * speed * seconds;
      mote.x += kind.drift * seconds * (kind.fall > 1 ? 1 : Math.sin(time / 1700 + mote.seed * 40));
      if (mote.y > 1.02 || mote.y < -0.02) {
        mote.y = kind.fall > 0 ? -0.02 : 1.02;
        mote.x = Math.random();
      }
      kind.paint(pen, mote, mote.x * width, mote.y * height, time);
    }
    pen.globalAlpha = 1;
  }
}
