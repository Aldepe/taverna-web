import { GridView } from '../../../core/api/models';

/** The grid over a small picture of the map, to see whether it fits before sending anything. */
export function paintGrid(
  pen: CanvasRenderingContext2D,
  { kind, size, visible }: GridView,
  width: number,
  height: number,
): void {
  if (!visible || size < 3) {
    return;
  }
  pen.beginPath();
  if (kind === 'SQUARE') {
    for (let x = 0; x <= width; x += size) {
      pen.moveTo(x, 0);
      pen.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += size) {
      pen.moveTo(0, y);
      pen.lineTo(width, y);
    }
  } else {
    const lying = kind === 'HEX_COLUMNS';
    const [across, down] = lying ? [height, width] : [width, height];
    const put = (way: 'moveTo' | 'lineTo', x: number, y: number) =>
      lying ? pen[way](y, x) : pen[way](x, y);
    const long = size / Math.sqrt(3);
    for (let row = 0; row * long * 1.5 <= down + long; row++) {
      for (let x = row % 2 ? size / 2 : 0; x <= across + size; x += size) {
        const y = row * long * 1.5;
        // Three sides of each one are enough, because the others are of its neighbours.
        put('moveTo', x - size / 2, y - long / 2);
        put('lineTo', x, y - long);
        put('lineTo', x + size / 2, y - long / 2);
        put('lineTo', x + size / 2, y + long / 2);
      }
    }
  }
  pen.lineWidth = 2.5;
  pen.strokeStyle = '#fff6';
  pen.stroke();
  pen.lineWidth = 1;
  pen.strokeStyle = '#000b';
  pen.stroke();
}
