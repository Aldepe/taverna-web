import {
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Vector4,
} from 'three';
import { type Mood } from '../../../shared/scene/mood';

/** Its height, in squares of a map of the usual size and in pixels of its picture. */
const HIGH = 1.18;
const LINE = 128;

/** The name of the map, on a ribbon over the edge of the parchment. */
export class Ribbon {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private written = '';

  constructor(mood: Mood) {
    const material = new MeshStandardMaterial({
      // Whatever it says, it always has something written.
      map: painted(' '),
      ...{ transparent: true, alphaTest: 0.05, roughness: 0.8, envMapIntensity: 0.3 },
    });
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      mood.light(material, unrolled),
    );
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  set fade(amount: number) {
    this.mesh.material.opacity = amount;
  }

  /** It never is wider than the map, whose half comes here. */
  write(name: string, { x, y }: Vector4): void {
    const { material } = this.mesh;
    if (name !== this.written) {
      this.written = name;
      material.map?.dispose();
      material.map = painted(name);
      material.needsUpdate = true;
    }
    const { width, height } = material.map!.image as HTMLCanvasElement;
    const high = Math.min(HIGH * Math.max(0.6, y / 7.5), (x * 1.7 * height) / width);
    this.mesh.scale.set((high * width) / height, 1, high);
    this.mesh.position.set(0, 0.05, -y - 0.42);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

/** It comes with the parchment. */
const unrolled = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    'if (abs(vWorld.x) > reach) discard;\n#include <map_fragment>',
  );
};

function painted(name: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  const font = `750 ${LINE * 0.62}px 'Texturina Variable', serif`;
  let pen = canvas.getContext('2d')!;
  pen.font = font;
  canvas.width = Math.ceil(pen.measureText(name).width + LINE * 2.6);
  canvas.height = Math.ceil(LINE * 1.3);
  const { width, height } = canvas;
  pen = canvas.getContext('2d')!;
  pen.strokeStyle = '#1f1a14';
  pen.lineWidth = 5;

  const end = (x: number, way: 1 | -1) => {
    const [far, high, low] = [x + way * LINE * 0.95, height * 0.3, height * 0.95];
    pen.beginPath();
    pen.moveTo(x, high);
    pen.lineTo(far, high);
    pen.lineTo(far, low);
    pen.lineTo(x, low);
    pen.lineTo(x + way * LINE * 0.35, height * 0.62);
    pen.closePath();
    pen.fillStyle = '#8f1d15';
    pen.fill();
    pen.stroke();
  };
  end(6, 1);
  end(width - 6, -1);

  const [left, wide, high] = [LINE * 0.6, width - LINE * 1.2, height * 0.74];
  const red = pen.createLinearGradient(0, 0, 0, height);
  red.addColorStop(0, '#c43226');
  red.addColorStop(1, '#a01f18');
  pen.fillStyle = red;
  pen.fillRect(left, 6, wide, high);
  pen.strokeRect(left, 6, wide, high);
  pen.lineWidth = 4;
  pen.strokeStyle = '#f0c45a';
  pen.strokeRect(left + 10, 16, wide - 20, high - 20);

  pen.font = font;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#fff3d0';
  pen.shadowColor = '#4a0c08';
  pen.shadowOffsetY = 4;
  pen.fillText(name, width / 2, height * 0.4);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
