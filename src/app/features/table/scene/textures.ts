import {
  BackSide,
  Color,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MirroredRepeatWrapping,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
  type Wrapping,
} from 'three';
import { NOISE } from './mood';

/** Paints a picture once with a shader, instead of downloading it. */
function painted(
  renderer: WebGLRenderer,
  width: number,
  height: number,
  code: string,
  wrap: Wrapping = MirroredRepeatWrapping,
): Texture {
  const target = new WebGLRenderTarget(width, height, {
    colorSpace: SRGBColorSpace,
    depthBuffer: false,
    generateMipmaps: true,
    magFilter: LinearFilter,
    minFilter: LinearMipmapLinearFilter,
    wrapS: wrap,
    wrapT: wrap,
    anisotropy: 8,
  });
  const brush = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      blending: NoBlending,
      depthTest: false,
      vertexShader:
        'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${NOISE}\nvarying vec2 at;\n${code}`,
    }),
  );
  brush.frustumCulled = false;
  const scene = new Scene();
  scene.add(brush);
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera());
  renderer.setRenderTarget(null);
  brush.geometry.dispose();
  brush.material.dispose();
  return target.texture;
}

/** How big the painted wood is, in squares. */
export const WOOD = { width: 45, height: 30 };

export const wood = (renderer: WebGLRenderer): Texture =>
  painted(
    renderer,
    1920,
    1280,
    /* glsl */ `
void main() {
  vec2 p = at * vec2(${WOOD.width}.0, ${WOOD.height}.0);
  float row = floor(p.y / 3.1);
  float x = p.x + randomAt(vec2(row, 1.0)) * 30.0;
  float cut = floor(x / 17.0);
  vec2 id = vec2(row, cut);
  float bend = (cloudsAt(vec2(x * 0.16, p.y * 0.5) + id * 7.0) - 0.5) * 2.4;
  float grain = p.y * 2.1 + bend * 2.2 + randomAt(id) * 40.0;
  vec2 k = vec2(x, p.y) - (vec2(cut * 17.0 + 4.0 + 9.0 * randomAt(id + 3.0), (row + 0.3 + 0.4 * randomAt(id + 5.0)) * 3.1));
  k *= vec2(0.55, 1.15);
  float knot = exp(-dot(k, k) * 1.1);
  grain += knot * 5.0;
  float rings = 0.5 + 0.5 * sin(grain * 5.03 + cloudsAt(vec2(x * 0.5, p.y * 6.0)) * 5.0);
  float fine = cloudsAt(vec2(x * 1.1, p.y * 34.0));
  vec3 color = mix(vec3(0.2, 0.115, 0.062), vec3(0.4, 0.25, 0.145), 0.3 * rings + 0.7 * fine);
  color *= 0.78 + 0.42 * randomAt(id + 9.0);
  color *= 1.0 - 0.35 * smoothstep(0.62, 0.75, noiseAt(vec2(x * 3.0, p.y * 60.0)));
  color = mix(color, vec3(0.1, 0.055, 0.03), knot * 0.75);
  vec2 inside = vec2(fract(x / 17.0) * 17.0, fract(p.y / 3.1) * 3.1);
  float seam = min(min(inside.y, 3.1 - inside.y), min(inside.x, 17.0 - inside.x));
  color *= mix(0.12, 1.0, smoothstep(0.015, 0.06, seam)) * mix(0.82, 1.0, smoothstep(0.05, 0.3, seam));
  gl_FragColor = vec4(pow(color, vec3(1.98)), 1.0);
}`,
  );

export const parchment = (renderer: WebGLRenderer): Texture =>
  painted(
    renderer,
    768,
    768,
    /* glsl */ `
void main() {
  vec2 p = at * 8.0;
  vec3 color = mix(vec3(0.93, 0.86, 0.7), vec3(0.8, 0.68, 0.47), smoothstep(0.35, 0.75, cloudsAt(p * 0.8)));
  color *= 0.94 + 0.1 * cloudsAt(p * 5.0) + 0.05 * noiseAt(p * vec2(50.0, 9.0));
  gl_FragColor = vec4(pow(color, vec3(2.2)), 1.0);
}`,
  );

/** How many puffs there are from one side to the other. */
export const MIST = 16;

/** Three different clouds, one in each colour. They have no edges, so that they can go by for ever. */
export const mist = (renderer: WebGLRenderer): Texture =>
  painted(
    renderer,
    1024,
    1024,
    /* glsl */ `
float endlessAt(vec2 p, float size) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, size), b = mod(i + 1.0, size);
  return mix(mix(randomAt(a), randomAt(vec2(b.x, a.y)), f.x), mix(randomAt(vec2(a.x, b.y)), randomAt(b), f.x), f.y);
}
float cloudAt(vec2 p, float seed) {
  float sum = 0.0, part = 0.5, size = ${MIST}.0;
  for (int i = 0; i < 6; i++) {
    sum += part * endlessAt(p * size + seed * size, size);
    size *= 2.0;
    part *= 0.5;
  }
  return sum;
}
void main() {
  gl_FragColor = vec4(cloudAt(at, 0.13), cloudAt(at, 0.41), cloudAt(at, 0.77), 1.0);
}`,
    RepeatWrapping,
  );

/** What the gold reflects: a dim room with a window at one side and a warm glow at the other. */
export function reflections(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  const panel = (
    [width, height]: [number, number],
    color: string,
    light: number,
    at: [number, number, number],
  ) => {
    const mesh = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(light), side: DoubleSide }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  room.add(
    new Mesh(
      new SphereGeometry(30, 32, 16),
      new MeshBasicMaterial({ color: new Color('#6b5138').multiplyScalar(0.42), side: BackSide }),
    ),
  );
  panel([12, 9], '#dfeaff', 11, [-13, 9, -11]);
  panel([3, 9], '#dfeaff', 7, [-4, 8, -17]);
  panel([9, 6], '#ffb765', 4.2, [15, 7, 6]);
  panel([26, 26], '#c9a878', 0.22, [0, 24, 0]);
  panel([20, 5], '#ffe2b0', 1.6, [2, 5, 18]);
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.012);
  generator.dispose();
  room.traverse((each) => {
    const { geometry, material } = each as Partial<Mesh<PlaneGeometry, MeshBasicMaterial>>;
    geometry?.dispose();
    material?.dispose();
  });
  return texture;
}
