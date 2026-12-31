interface Light {
  x: number;
  y: number;
  size: number;
  beat: number;
}

export interface Beam {
  from: { x: number; y: number };
  to: { x: number; y: number };
  secret: boolean;
}

const MANY = 420;
/** The same sky every night. */
const SEED = 5;

/** The sky behind the stars of a campaign. */
export class NightSky {
  private readonly lights: readonly Light[];
  private readonly brush: CanvasRenderingContext2D | null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.brush = canvas.getContext('2d');
    let seed = SEED;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.lights = Array.from({ length: MANY }, () => ({
      ...{ x: random(), y: random(), size: random() ** 3 * 1.9 + 0.35 },
      beat: random() * 63,
    }));
  }

  /** The beams are the ones that have a light going along them. */
  paint(width: number, height: number, seconds: number, beams: readonly Beam[]): void {
    const { canvas, brush } = this;
    const sharp = Math.min(2, devicePixelRatio || 1);
    if (
      canvas.width !== Math.round(width * sharp) ||
      canvas.height !== Math.round(height * sharp)
    ) {
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
    }
    if (!brush) {
      return;
    }
    brush.setTransform(sharp, 0, 0, sharp, 0, 0);
    const far = Math.max(width, height);
    const [x, y] = [width * 0.58, height * 0.23];
    const deep = brush.createRadialGradient(x, y, far * 0.03, width / 2, height / 2, far * 0.7);
    deep.addColorStop(0, '#2b4597');
    deep.addColorStop(0.45, '#16276a');
    deep.addColorStop(1, '#0a1138');
    brush.fillStyle = deep;
    brush.fillRect(0, 0, width, height);
    brush.lineWidth = 1;
    [0.29, 0.41, 0.53].forEach((part, i) => {
      brush.strokeStyle = `rgb(232 187 76 / ${0.11 - i * 0.02})`;
      brush.beginPath();
      brush.arc(width / 2, height / 2, far * part, 0, 7);
      brush.stroke();
    });
    this.lights.forEach((light) => this.twinkle(brush, light, width, height, seconds));
    brush.globalAlpha = 1;
    beams.forEach((beam) => this.shine(brush, beam, seconds));
  }

  private twinkle(
    brush: CanvasRenderingContext2D,
    light: Light,
    width: number,
    height: number,
    seconds: number,
  ): void {
    const { size, beat } = light;
    const [x, y] = [light.x * width, light.y * height];
    const bright = 0.5 + 0.5 * Math.sin(seconds * 1.4 + beat);
    brush.globalAlpha = 0.28 + 0.6 * bright;
    brush.fillStyle = size > 1.3 ? '#ffe9ad' : '#dfe6ff';
    brush.beginPath();
    if (size > 1.45) {
      const long = size * (2 + bright);
      const near = long * 0.22;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        brush.lineTo(x + cos * long, y + sin * long);
        brush.lineTo(x + (cos - sin) * near, y + (sin + cos) * near);
      }
    } else {
      brush.arc(x, y, size, 0, 7);
    }
    brush.fill();
  }

  private shine(
    brush: CanvasRenderingContext2D,
    { from, to, secret }: Beam,
    seconds: number,
  ): void {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const many = Math.max(1, Math.round(long / 130));
    for (let i = 0; i < many; i++) {
      const part = (i / many + seconds * 0.09 + from.x * 0.01) % 1;
      const [x, y] = [from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part];
      const glow = brush.createRadialGradient(x, y, 0, x, y, 7);
      glow.addColorStop(0, secret ? 'rgb(255 150 130 / 95%)' : 'rgb(255 236 170 / 95%)');
      glow.addColorStop(1, 'rgb(255 220 120 / 0%)');
      brush.fillStyle = glow;
      brush.beginPath();
      brush.arc(x, y, 7, 0, 7);
      brush.fill();
    }
  }
}
