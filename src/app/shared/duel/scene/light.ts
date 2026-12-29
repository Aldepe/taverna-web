import { Color, DataTexture, type IUniform, Matrix4, type Texture, Vector3 } from 'three';

/** Everything that changes between the day and the night. */
interface Hour {
  sun: Color;
  fill: Color;
  sky: Color;
  ground: Color;
  high: Color;
  middle: Color;
  low: Color;
  haze: Color;
}

const colors = (hour: Record<keyof Hour, [number, number, number]>): Hour =>
  Object.fromEntries(
    Object.entries(hour).map(([name, rgb]) => [name, new Color(...rgb)]),
  ) as unknown as Hour;

const DAY = colors({
  sun: [6.4, 4.2, 2.0],
  fill: [0.86, 0.78, 0.66],
  sky: [0.32, 0.46, 0.7],
  ground: [0.3, 0.27, 0.1],
  high: [0.05, 0.2, 0.68],
  middle: [0.34, 0.66, 0.84],
  low: [1.2, 0.8, 0.38],
  haze: [0.66, 0.56, 0.36],
});
const NIGHT = colors({
  sun: [0.62, 0.86, 1.5],
  fill: [0.1, 0.13, 0.26],
  sky: [0.1, 0.14, 0.32],
  ground: [0.035, 0.05, 0.07],
  high: [0.006, 0.01, 0.036],
  middle: [0.018, 0.032, 0.1],
  low: [0.05, 0.085, 0.22],
  haze: [0.07, 0.115, 0.25],
});

/** The light of the scene, shared by all the materials. */
export class Light {
  readonly toSun = new Vector3(-0.3, 0.37, -0.92).normalize();

  readonly uniforms = {
    toSun: { value: this.toSun },
    sun: { value: new Color() },
    fill: { value: new Color() },
    sky: { value: new Color() },
    ground: { value: new Color() },
    high: { value: new Color() },
    middle: { value: new Color() },
    low: { value: new Color() },
    haze: { value: new Color() },
    /** 0 by day and 1 by night. */
    night: { value: 0 },
    time: { value: 0 },
    /** How far the ground has gone by. */
    way: { value: 0 },
    shadows: { value: new DataTexture() as Texture },
    toShadows: { value: new Matrix4() },
    noise: { value: null as Texture | null },
    fire: { value: new Vector3(0, -50, 0) },
    fireLight: { value: new Color(0, 0, 0) },
  } satisfies Record<string, IUniform>;

  /** Any moment between the day, 0, and the night, 1. */
  hour(night: number): void {
    this.uniforms.night.value = night;
    for (const name of Object.keys(DAY) as (keyof Hour)[]) {
      this.uniforms[name].value.lerpColors(DAY[name], NIGHT[name], night);
    }
  }
}

/** The part of every shader that knows how light falls. */
export const LIGHT = /* glsl */ `
uniform vec3 toSun, sun, fill, sky, ground, high, middle, low, haze, fire, fireLight;
uniform float night, time, way;
uniform sampler2D shadows, noise;
uniform mat4 toShadows;

const float SIDE = 15.0;
const float DEEP = 34.0;

float dither(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

vec2 spot(int i, int all, float turn) {
  float angle = float(i) * 2.39996323 + turn;
  return sqrt((float(i) + 0.5) / float(all)) * vec2(cos(angle), sin(angle));
}

// The sky goes from gold to blue without getting dirty in the middle.
vec3 skyAt(float up) {
  return mix(mix(low, middle, smoothstep(0.0, 0.2, up)), high, smoothstep(0.1, 0.52, up));
}

// The sky as a smooth colour, which is what metal and water reflect.
vec3 skyTo(vec3 to) {
  float up = clamp(to.y, 0.0, 1.0);
  vec3 color = skyAt(up);
  float near = max(dot(to, toSun), 0.0);
  color += sun * (pow(near, 6.0) * 0.12 + pow(near, 60.0) * 0.35);
  return mix(color, ground * 0.9, smoothstep(0.02, -0.12, to.y));
}
`;

/** How paint looks under that light. */
export const PAINT = /* glsl */ `
// How much sun gets to a point. The shadow is sharp next to what makes it and gets softer further away.
float sunAt(vec3 at, vec3 normal) {
  vec3 place = (toShadows * vec4(at + normal * 0.025, 1.0)).xyz;
  vec2 edge = abs(place.xy - 0.5);
  if (max(edge.x, edge.y) > 0.49 || place.z > 1.0) return 1.0;
  float turn = dither(gl_FragCoord.xy) * 6.2831853;
  float depth = place.z - 0.0009;
  float blocked = 0.0, distance = 0.0;
  for (int i = 0; i < 9; i++) {
    float near = textureLod(shadows, place.xy + spot(i, 9, turn) * (0.34 / SIDE), 0.0).r;
    if (near < depth) { blocked += 1.0; distance += depth - near; }
  }
  if (blocked < 0.5) return 1.0;
  float wide = clamp(distance / blocked * DEEP * 0.085, 0.012, 0.42) / SIDE;
  float open = 0.0;
  for (int i = 0; i < 14; i++) open += step(depth, textureLod(shadows, place.xy + spot(i, 14, turn) * wide, 0.0).r);
  return open / 14.0;
}

struct Paint { vec3 color; float gloss; float metal; float open; float thin; };

vec3 painted(vec3 at, vec3 normal, vec3 view, Paint it) {
  float facing = max(dot(normal, view), 0.0);
  float direct = dot(normal, toSun);
  float open = it.open;
  float lit = sunAt(at, normal);
  vec3 matte = it.color * (1.0 - it.metal);

  // A brush goes from light to shadow in a soft step, and the light from the front has no shadow.
  vec3 light = sun * smoothstep(-0.12, 0.8, direct) * lit;
  light += fill * (0.1 + 1.15 * max(dot(normal, normalize(vec3(-0.35, 0.72, 0.6))), 0.0)) * mix(open * open, 1.0, 0.15);
  light += mix(ground, sky, normal.y * 0.5 + 0.5) * open * open;
  vec3 color = matte * light;

  // What shines.
  vec3 base = mix(vec3(0.045), it.color, it.metal);
  float grazing = pow(1.0 - facing, 5.0);
  vec3 mirror = base + (max(vec3(it.gloss), base) - base) * grazing;
  float power = exp2(2.5 + it.gloss * 7.5);
  float glint = pow(max(dot(normal, normalize(toSun + view)), 0.0), power) * (power + 8.0) / 26.0;
  color += mirror * sun * glint * lit * smoothstep(-0.05, 0.15, direct);
  vec3 bounced = reflect(-view, normal);
  color += mirror * (skyTo(bounced) + fill * 0.5 * it.metal) * open * mix(0.35, 1.0, it.gloss) * (0.25 + 0.75 * it.metal);

  // The light from behind draws the edges.
  float edge = pow(1.0 - facing, 2.6) * smoothstep(-0.35, 0.65, direct) * mix(lit, 1.0, 0.2);
  color += sun * edge * mix(it.color, vec3(1.0), 0.45) * 0.95 * open * (1.0 - it.thin);

  // And it goes through what is thin.
  float through = max(dot(normal, -toSun), 0.0) * 0.55 + pow(max(dot(-view, toSun), 0.0), 3.0) * 0.6;
  color += it.color * it.color * sun * through * it.thin * mix(lit, 1.0, 0.25) * 1.5;

  // The fire is a light too.
  vec3 toFire = fire - at;
  float far = dot(toFire, toFire);
  float wrap = max(dot(normal, toFire / sqrt(far)) * 0.65 + 0.35, 0.0) + it.thin * 0.4;
  color += (matte + mirror * 0.4) * fireLight * wrap / (1.8 + far) * mix(open, 1.0, 0.2);
  return color;
}
`;

/** Far things take the colour of the air, and more so towards the sun. */
export const AIR = /* glsl */ `
vec3 aired(vec3 color, float far, vec3 to) {
  float amount = 1.0 - exp(-max(far - 9.0, 0.0) * 0.0042);
  vec3 air = haze + sun * 0.13 * pow(max(dot(to, toSun), 0.0), 5.0);
  return mix(color, air, amount);
}
`;
