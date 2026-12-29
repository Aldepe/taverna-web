import {
  AdditiveBlending,
  type Blending,
  BufferGeometry,
  DepthTexture,
  Float32BufferAttribute,
  FloatType,
  HalfFloatType,
  type IUniform,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { type Light, LIGHT } from './light';

const SHADOWS = 1536;
const SIDE = 15;
const DEEP = 34;
const GLOWS = 5;
const STAGE = new Vector3(1.2, 2.2, 0.6);

const FULL = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Paints a whole picture at once with a shader. */
class Sheet<Uniforms extends Record<string, IUniform>> {
  private readonly scene = new Scene();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private static readonly eye = new OrthographicCamera();

  constructor(
    readonly uniforms: Uniforms,
    fragmentShader: string,
    blending: Blending = NoBlending,
  ) {
    const triangle = new BufferGeometry();
    triangle.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.mesh = new Mesh(
      triangle,
      new ShaderMaterial({
        uniforms,
        vertexShader: FULL,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        blending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  paint(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, Sheet.eye);
  }

  prepare(renderer: WebGLRenderer): Promise<unknown> {
    return renderer.compileAsync(this.scene, Sheet.eye);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const picture = (width: number, height: number) =>
  new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });

/** Everything that happens between the scene and the screen: shadows, reflection, fog, glow and the last colours. */
export class Passes {
  /** What leaves a shadow, what is seen in the water and what the camera sees. */
  readonly shade = new Scene();
  readonly mirrored = new Scene();
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 0.3, 400);
  /** The height of the water. */
  readonly water = -0.24;

  readonly reflection = picture(8, 8);
  readonly toReflection = new Matrix4();
  /** A white flash over everything, from 0 to 1. */
  readonly flash = { value: 0 };
  /** How much light gets into the camera. */
  readonly exposure = { value: 1 };

  private readonly shadows = new WebGLRenderTarget(SHADOWS, SHADOWS, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(SHADOWS, SHADOWS, FloatType),
  });
  private readonly sunEye = new OrthographicCamera(
    -SIDE / 2,
    SIDE / 2,
    SIDE / 2,
    -SIDE / 2,
    0,
    DEEP,
  );
  private readonly mirror = new PerspectiveCamera();
  private readonly main = new WebGLRenderTarget(8, 8, {
    type: HalfFloatType,
    samples: 4,
    depthTexture: new DepthTexture(8, 8, FloatType),
  });
  private readonly mist = picture(8, 8);
  private readonly glow = Array.from({ length: GLOWS }, () => picture(8, 8));

  private readonly fog;
  private readonly shrink;
  private readonly grow;
  private readonly finish;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly light: Light,
  ) {
    renderer.autoClear = true;
    renderer.shadowMap.enabled = false;
    this.reflection.depthBuffer = true;
    light.uniforms.shadows.value = this.shadows.depthTexture!;
    const { main, mist, glow } = this;
    const depth = { value: main.depthTexture };
    this.fog = new Sheet(
      { ...light.uniforms, depth, back: { value: new Matrix4() }, eye: { value: new Vector3() } },
      FOG,
    );
    const from: IUniform<Texture | null> = { value: null };
    this.shrink = new Sheet({ from, pixel: { value: new Vector2() }, first: { value: 1 } }, SHRINK);
    this.grow = new Sheet({ from, pixel: { value: new Vector2() } }, GROW, AdditiveBlending);
    this.finish = new Sheet(
      {
        seen: { value: main.texture },
        depth,
        mist: { value: mist.texture },
        glow: { value: glow[0].texture },
        night: light.uniforms.night,
        flash: this.flash,
        exposure: this.exposure,
        mistSize: { value: new Vector2() },
        range: { value: new Vector2() },
      },
      FINISH,
    );
  }

  async prepare(): Promise<void> {
    const { renderer, camera, scene, mirrored, shade } = this;
    const sheets = [this.fog, this.shrink, this.grow, this.finish];
    await Promise.all([
      ...[scene, mirrored, shade].map((each) => renderer.compileAsync(each, camera)),
      ...sheets.map((each) => each.prepare(renderer)),
    ]);
  }

  resize(width: number, height: number): void {
    this.main.setSize(width, height);
    this.reflection.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.mist.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
    this.glow.forEach((target, i) =>
      target.setSize(
        Math.max(2, Math.ceil(width / 2 ** (i + 1))),
        Math.max(2, Math.ceil(height / 2 ** (i + 1))),
      ),
    );
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    const { renderer, camera, light, sunEye } = this;
    // The horse never leaves its place, so the shadows are only kept around it.
    sunEye.position.copy(STAGE).addScaledVector(light.toSun, DEEP / 2);
    sunEye.lookAt(STAGE);
    sunEye.updateMatrixWorld();
    light.uniforms.toShadows.value
      .makeTranslation(0.5, 0.5, 0.5)
      .multiply(new Matrix4().makeScale(0.5, 0.5, 0.5))
      .multiply(sunEye.projectionMatrix)
      .multiply(sunEye.matrixWorldInverse);
    renderer.setRenderTarget(this.shadows);
    renderer.render(this.shade, sunEye);

    camera.updateMatrixWorld();
    this.look();
    renderer.setRenderTarget(this.reflection);
    renderer.render(this.mirrored, this.mirror);

    renderer.setRenderTarget(this.main);
    renderer.render(this.scene, camera);

    this.fog.uniforms.back.value.multiplyMatrices(
      camera.matrixWorld,
      camera.projectionMatrixInverse,
    );
    this.fog.uniforms.eye.value.copy(camera.position);
    this.fog.paint(renderer, this.mist);
    this.shine();
    const { finish, mist } = this;
    finish.uniforms.mistSize.value.set(mist.width, mist.height);
    finish.uniforms.range.value.set(camera.near, camera.far);
    finish.paint(renderer, null);
  }

  dispose(): void {
    for (const each of [this.shadows, this.reflection, this.main, this.mist, ...this.glow]) {
      each.depthTexture?.dispose();
      each.dispose();
    }
    for (const each of [this.fog, this.shrink, this.grow, this.finish]) {
      each.dispose();
    }
  }

  /** The same view from under the water, which is what the water reflects. */
  private look(): void {
    const { camera, mirror, water } = this;
    const flip = new Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * water, 0);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    // Turning it upside down too keeps the front of every triangle in front.
    mirror.matrixAutoUpdate = false;
    mirror.matrixWorldAutoUpdate = false;
    mirror.matrixWorld
      .multiplyMatrices(flip, camera.matrixWorld)
      .multiply(new Matrix4().makeScale(1, -1, 1));
    mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    mirror.position.setFromMatrixPosition(mirror.matrixWorld);
    this.toReflection
      .makeTranslation(0.5, 0.5, 0.5)
      .multiply(new Matrix4().makeScale(0.5, 0.5, 0.5))
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);
  }

  /** Spreads the light of the brightest things around them, in smaller and smaller pictures and back. */
  private shine(): void {
    const { renderer, glow, shrink, grow, main } = this;
    glow.forEach((target, i) => {
      const from = i ? glow[i - 1] : main;
      shrink.uniforms.from.value = from.texture;
      shrink.uniforms.pixel.value.set(1 / from.width, 1 / from.height);
      shrink.uniforms.first.value = i ? 0 : 1;
      shrink.paint(renderer, target);
    });
    renderer.autoClear = false;
    for (let i = GLOWS - 1; i > 0; i--) {
      grow.uniforms.from.value = glow[i].texture;
      grow.uniforms.pixel.value.set(1 / glow[i].width, 1 / glow[i].height);
      grow.paint(renderer, glow[i - 1]);
    }
    renderer.autoClear = true;
  }
}

const FOG = /* glsl */ `
${LIGHT}
uniform sampler2D depth;
uniform mat4 back;
uniform vec3 eye;
varying vec2 vUv;

const int STEPS = 22;

float thick(vec3 at) {
  vec2 place = vec2(at.x + way * 0.92, at.z) * 0.031;
  float cloud = textureLod(noise, place + vec2(time * 0.004, at.y * 0.05), 0.0).r * 0.65 + textureLod(noise, place * 2.7 - vec2(time * 0.01, at.y * 0.11), 0.0).g * 0.35;
  return smoothstep(0.4, 0.8, cloud) * exp(-max(at.y, 0.0) * 0.95) + 0.075 * exp(-max(at.y, 0.0) * 0.12);
}

void main() {
  float z = texture(depth, vUv).r;
  vec4 far = back * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec3 to = far.xyz / far.w - eye;
  float reach = min(length(to), 46.0);
  to = normalize(to);
  float start = 3.0;
  float stride = max(reach - start, 0.0) / float(STEPS);
  float shift = dither(gl_FragCoord.xy);
  // Towards the sun the fog shines much more.
  float near = max(dot(to, toSun), 0.0);
  float bright = 0.1 + 0.55 * pow(near, 3.0) + 1.6 * pow(near, 24.0);
  vec3 light = vec3(0.0);
  float left = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 at = eye + to * (start + (float(i) + shift) * stride);
    float some = thick(at) * stride * mix(0.032, 0.05, night);
    vec3 place = (toShadows * vec4(at, 1.0)).xyz;
    float lit = max(abs(place.x - 0.5), abs(place.y - 0.5)) > 0.49 ? 1.0 : step(place.z - 0.001, textureLod(shadows, place.xy, 0.0).r);
    vec3 toFire = fire - at;
    vec3 color = sun * bright * lit * 0.75 + haze * 0.4 + fireLight * 0.05 / (0.5 + dot(toFire, toFire));
    float pass = exp(-some);
    light += left * color * (1.0 - pass);
    left *= pass;
  }
  gl_FragColor = vec4(light, left);
}`;

const SHRINK = /* glsl */ `
uniform sampler2D from;
uniform vec2 pixel;
uniform float first;
varying vec2 vUv;
vec3 take(vec2 at) {
  vec3 color = min(texture(from, at).rgb, vec3(40.0));
  // One very bright pixel alone would blink, so it weighs less.
  return first > 0.5 ? color / (1.0 + max(color.r, max(color.g, color.b)) * 0.08) : color;
}
void main() {
  vec3 sum = take(vUv) * 4.0;
  sum += take(vUv + pixel) + take(vUv - pixel) + take(vUv + vec2(pixel.x, -pixel.y)) + take(vUv + vec2(-pixel.x, pixel.y));
  gl_FragColor = vec4(sum / 8.0, 1.0);
  if (first > 0.5) {
    float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    gl_FragColor.rgb *= smoothstep(1.4, 4.5, most);
  }
}`;

const GROW = /* glsl */ `
uniform sampler2D from;
uniform vec2 pixel;
varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  sum += texture(from, vUv + vec2(-pixel.x, 0.0) * 2.0).rgb + texture(from, vUv + vec2(pixel.x, 0.0) * 2.0).rgb;
  sum += texture(from, vUv + vec2(0.0, pixel.y) * 2.0).rgb + texture(from, vUv - vec2(0.0, pixel.y) * 2.0).rgb;
  sum += (texture(from, vUv + pixel).rgb + texture(from, vUv - pixel).rgb) * 2.0;
  sum += (texture(from, vUv + vec2(pixel.x, -pixel.y)).rgb + texture(from, vUv + vec2(-pixel.x, pixel.y)).rgb) * 2.0;
  gl_FragColor = vec4(sum / 12.0 * 0.85, 1.0);
}`;

const FINISH = /* glsl */ `
uniform sampler2D seen, depth, mist, glow;
uniform float night, flash, exposure;
uniform vec2 mistSize;
uniform vec2 range;
varying vec2 vUv;

float far(vec2 at) {
  float z = texture(depth, at).r * 2.0 - 1.0;
  return 2.0 * range.x * range.y / (range.y + range.x - z * (range.y - range.x));
}

// The fog comes from a small picture. Near an edge it only takes the part that is as far as this pixel.
vec4 fogged(vec2 at) {
  float here = far(at);
  vec2 corner = floor(at * mistSize - 0.5);
  vec2 inside = at * mistSize - 0.5 - corner;
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 step = vec2(i & 1, i >> 1);
    vec2 place = (corner + step + 0.5) / mistSize;
    vec2 share = mix(1.0 - inside, inside, step);
    float weight = share.x * share.y / (0.02 + abs(far(place) - here) / here) + 0.0001;
    sum += texture(mist, place) * weight;
    all += weight;
  }
  return sum / all;
}

// Keeps the colours when there is a lot of light, as a film does.
vec3 film(vec3 x) {
  const mat3 into = mat3(0.842479, 0.0784336, 0.0792237, 0.0423303, 0.878468, 0.0791661, 0.0423745, 0.0784336, 0.879142);
  const mat3 back = mat3(1.19688, -0.0980209, -0.0990297, -0.0528969, 1.1519, -0.0989612, -0.0529716, -0.0980435, 1.15107);
  x = clamp((log2(max(x * into, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 x2 = x * x, x4 = x2 * x2;
  x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  // A little more colour and contrast.
  float gray = dot(x, vec3(0.2126, 0.7152, 0.0722));
  x = max(gray + (x - gray) * 1.42, 0.0);
  x = pow(x, vec3(1.32));
  return clamp(x * back, 0.0, 1.0);
}

void main() {
  vec4 fog = fogged(vUv);
  vec3 color = texture(seen, vUv).rgb * fog.a + fog.rgb;
  color += texture(glow, vUv).rgb * 0.13;
  color += vec3(9.0, 7.5, 5.0) * flash * flash;
  // Darker towards the corners.
  vec2 middle = vUv - 0.5;
  color *= 1.0 - dot(middle, middle) * 0.75;
  color = film(color * exposure * mix(0.92, 1.25, night));
  // The grain of the parchment, and enough noise to hide the steps between colours.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(color + (grain - 0.5) / 160.0, 1.0);
}`;
