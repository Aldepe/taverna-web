import { type IUniform, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { type Light, LIGHT } from './light';

/**
 * What is far away: the sky with the sun or the moon, some rows of hills and a castle.
 * Each row is a painted board that stands at its real distance, so they go by at the right speed.
 */
const BACKDROP = /* glsl */ `
uniform vec2 bright;

float hill(float x, float size, float seed) {
  return texture(noise, vec2(x / size, seed)).r * 0.75 + texture(noise, vec2(x / size * 4.0, seed + 0.3)).r * 0.25;
}

// How much of a pixel is inside of a shape, and the ink on its border.
float inside(float d, float pixel) { return smoothstep(pixel, -pixel, d); }
float line(float d, float pixel, float width) { return smoothstep(width + pixel, width - pixel, abs(d)); }

float box(vec2 p, vec2 size) {
  vec2 d = abs(p) - size;
  return max(d.x, d.y);
}
float roof(vec2 p, float wide, float tall) {
  return max(abs(p.x) * tall / wide + p.y - tall, -p.y) * 0.55;
}

// A tower with its battlements and its pointed roof. The result is its colour and how solid it is.
void tower(vec2 p, float wide, float tall, float pixel, vec3 wall, vec3 tile, inout vec4 all) {
  float body = box(p - vec2(0.0, tall * 0.5), vec2(wide, tall * 0.5));
  float crown = box(p - vec2(0.0, tall), vec2(wide * 1.22, wide * 0.42));
  crown = max(crown, -box(vec2(mod(p.x, wide * 0.62) - wide * 0.31, p.y - tall - wide * 0.42), vec2(wide * 0.15, wide * 0.3)));
  float top = roof(p - vec2(0.0, tall + wide * 0.35), wide * 1.08, wide * 2.9);
  float side = smoothstep(-wide, wide, p.x);
  vec3 stone = wall * mix(1.25, 0.62, side);
  float brick = step(0.93, fract(p.y * 1.6)) * 0.12;
  float shape = min(body, crown);
  all = mix(all, vec4(stone * (1.0 - brick), 1.0), inside(shape, pixel));
  all.rgb *= 1.0 - 0.8 * line(shape, pixel, 0.1);
  all = mix(all, vec4(tile * mix(1.3, 0.55, side), 1.0), inside(top, pixel));
  all.rgb *= 1.0 - 0.8 * line(top, pixel, 0.1);
  // A window, with somebody awake at night.
  float window = min(box(p - vec2(0.0, tall * 0.72), vec2(wide * 0.16, wide * 0.3)), length(p - vec2(0.0, tall * 0.72 + wide * 0.3)) - wide * 0.16);
  all.rgb = mix(all.rgb, mix(vec3(0.03, 0.025, 0.03), vec3(4.2, 2.1, 0.5), night), inside(window, pixel));
  // The golden ball and the pennon at the top.
  vec2 tip = p - vec2(0.0, tall + wide * 3.25);
  all = mix(all, vec4(vec3(1.0, 0.62, 0.14) * bright.x, 1.0), inside(length(tip) - wide * 0.14, pixel));
  vec2 flag = tip - vec2(0.0, wide * 0.75);
  all = mix(all, vec4(vec3(0.02), 1.0), inside(box(flag, vec2(0.05, wide * 0.7)), pixel));
  float wave = sin(flag.x * 2.2 + time * 5.0) * 0.16 * -flag.x;
  float cloth = max(max(flag.x, -flag.x - wide * 1.5), abs(flag.y - wide * 0.42 + wave) - wide * 0.26 * (1.0 + flag.x / wide / 1.9));
  all = mix(all, vec4(vec3(0.7, 0.07, 0.05) * bright.y, 1.0), inside(cloth, pixel));
}

vec4 castle(vec2 p, float pixel) {
  vec4 all = vec4(0.0);
  vec3 wall = vec3(0.6, 0.5, 0.42) * bright.y, tile = vec3(0.09, 0.17, 0.46) * bright.y, red = vec3(0.5, 0.1, 0.07) * bright.y;
  tower(p - vec2(3.2, 0.0), 1.5, 14.0, pixel, wall * 0.85, tile, all);
  tower(p - vec2(-4.6, 0.0), 1.2, 11.0, pixel, wall * 0.85, red, all);
  tower(p - vec2(-0.8, 0.0), 2.3, 17.0, pixel, wall, tile, all);
  tower(p - vec2(7.6, 0.0), 1.3, 9.0, pixel, wall * 0.9, red, all);
  float face = box(p - vec2(0.6, 2.4), vec2(10.0, 3.2));
  face = max(face, -box(vec2(mod(p.x, 1.5) - 0.75, p.y - 5.6), vec2(0.36, 0.55)));
  all = mix(all, vec4(wall * mix(1.15, 0.7, smoothstep(-10.0, 10.0, p.x)) * (1.0 - step(0.92, fract(p.y * 1.4)) * 0.12), 1.0), inside(face, pixel));
  all.rgb *= 1.0 - 0.8 * line(face, pixel, 0.1);
  float gate = min(box(p - vec2(0.6, 1.0), vec2(1.1, 1.6)), length(p - vec2(0.6, 2.6)) - 1.1);
  all.rgb = mix(all.rgb, mix(vec3(0.05, 0.03, 0.02), vec3(1.6, 0.7, 0.16), night), inside(gate, pixel));
  tower(p - vec2(-9.2, 0.0), 1.7, 8.0, pixel, wall, tile, all);
  tower(p - vec2(10.6, 0.0), 1.7, 8.5, pixel, wall, tile, all);
  return all;
}

// Round trees, full of leaves, as the ones in the margins of the old books.
float wood(vec2 p, float cell, float size, out float leaf) {
  float name = floor(p.x / cell);
  float any = fract(sin(name * 91.7) * 4375.85);
  vec2 q = vec2(p.x - (name + 0.5 + (any - 0.5) * 0.5) * cell, p.y);
  float big = size * (0.7 + 0.6 * any);
  vec2 crown = q - vec2(0.0, big * 1.55);
  float edge = length(crown * vec2(1.0, 0.86)) - big * (0.94 + 0.07 * sin(atan(crown.y, crown.x) * 11.0));
  leaf = texture(noise, q / size * 0.21 + any).b + 0.5 * dot(crown / big, vec2(-0.5, 0.75));
  return min(edge, box(q - vec2(0.0, big * 0.4), vec2(big * 0.09, big * 0.5)));
}

vec3 star(vec2 p, vec3 color) {
  vec2 cell = floor(p);
  vec3 any = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(113.5, 271.9)))) * 43758.5453);
  vec2 q = fract(p) - 0.2 - 0.6 * any.xy;
  float size = mix(0.05, 0.15, any.z * any.z * any.z);
  float angle = atan(q.y, q.x), ray = abs(cos(angle * 4.0));
  float shape = length(q) - size * mix(0.32, 1.0, pow(ray, 5.0));
  float pixel = fwidth(p.x);
  float blink = 0.65 + 0.35 * sin(time * (1.0 + any.x * 2.0) + any.y * 40.0);
  return color + vec3(1.5, 0.95, 0.3) * inside(shape, pixel) * blink * (0.4 + any.z);
}

vec3 heavens(vec3 to) {
  float up = clamp(to.y, 0.0, 1.0);
  vec3 color = skyAt(up);
  float near = max(dot(to, toSun), 0.0);
  vec3 across = normalize(cross(toSun, vec3(0.0, 1.0, 0.0)));
  vec2 disc = vec2(dot(to, across), dot(to, cross(across, toSun))) / max(near, 0.01);
  float far = length(disc), angle = atan(disc.y, disc.x), pixel = fwidth(to.y) * 1.2;
  if (night > 0.01) {
    vec3 starry = star(vec2(atan(to.x, -to.z), to.y) * 15.0, color);
    // The moon, growing, with its golden edge.
    float moon = max(length(disc) - 0.052, 0.046 - length(disc - vec2(0.024, 0.012)));
    starry += vec3(2.4, 2.2, 1.7) * inside(moon, pixel);
    starry += vec3(0.16, 0.24, 0.42) * exp(-far * 9.0);
    color = mix(color, starry, night);
  }
  if (night < 0.99) {
    // The sun has straight rays and wavy ones, in turns.
    float ray = angle * 16.0 / 6.2831853;
    float turn = abs(fract(ray + 0.5 + sin(far * 90.0) * 0.1 * step(0.5, fract(floor(ray + 0.5) * 0.5))) - 0.5) * 2.0;
    float tongue = turn * 0.07 + far - 0.16 + 0.026 * fract(floor(ray + 0.5) * 0.5) * 2.0;
    vec3 day = color + sun * (0.1 * pow(near, 18.0) + 0.24 * pow(near, 120.0));
    day = mix(day, vec3(3.6, 1.75, 0.3), inside(max(tongue, 0.066 - far) * 0.6, pixel) * 0.75);
    day = mix(day, vec3(11.0, 7.4, 3.0), inside(far - 0.056, pixel));
    color = mix(day, color, night);
  }
  // Clouds as thin brush strokes.
  vec2 wind = vec2(atan(to.x, -to.z) * 0.42 + way * 0.0002 + time * 0.0006, to.y * 2.1);
  float cloud = texture(noise, wind).r * 0.6 + texture(noise, wind * vec2(2.0, 3.0) + 0.37).g * 0.4;
  float veil = smoothstep(0.52, 0.8, cloud) * smoothstep(0.04, 0.2, up);
  vec3 lit = mix(fill * 1.5 + low * 0.3, sun * 0.6, 0.25 + 0.75 * pow(near, 4.0));
  return mix(color, lit, veil * mix(0.7, 0.35, night));
}

vec3 backdrop(vec3 to) {
  vec3 color = heavens(to);
  if (to.z > -0.05) return color;
  vec2 slope = to.xy / -to.z;
  vec3 air = haze + sun * 0.16 * pow(max(dot(to, toSun), 0.0), 4.0);
  float pixel = fwidth(slope.y) * 0.8;

  // Blue mountains.
  float x = slope.x * 520.0 + way, y = slope.y * 520.0;
  float d = y - 26.0 - 62.0 * pow(hill(x, 1024.0, 0.13), 1.6) - 10.0 * abs(texture(noise, vec2(x / 256.0, 0.7)).r - 0.5);
  vec3 blue = mix(vec3(0.12, 0.23, 0.44) * bright.y, air, 0.66 - 0.2 * smoothstep(-60.0, 0.0, d));
  color = mix(color, blue, inside(d, pixel * 520.0));
  color *= 1.0 - 0.5 * line(d, pixel * 520.0, 0.35);

  // Green hills with the castle.
  x = slope.x * 230.0 + way; y = slope.y * 230.0;
  float ridge = 9.0 + 24.0 * hill(x, 512.0, 0.41);
  float spot = mod(x + 128.0, 256.0) - 128.0;
  float peak = 9.0 + 24.0 * hill(x - spot, 512.0, 0.41);
  ridge = mix(ridge, peak + 3.0, exp(-spot * spot / 420.0));
  vec4 keep = abs(spot) < 20.0 ? castle(vec2(spot, y - peak - 2.0) * 0.86, pixel * 230.0) : vec4(0.0);
  color = mix(color, mix(keep.rgb, air, 0.3 * (1.0 - night * 0.6)), keep.a);
  d = y - ridge;
  float field = texture(noise, vec2(x / 90.0, y / 26.0)).g;
  vec3 green = mix(vec3(0.13, 0.27, 0.13), vec3(0.3, 0.36, 0.12), field) * bright.y;
  color = mix(color, mix(green, air, 0.48), inside(d, pixel * 230.0));
  color *= 1.0 - 0.6 * line(d, pixel * 230.0, 0.16);

  // The last hill, with trees.
  x = slope.x * 105.0 + way; y = slope.y * 105.0;
  ridge = 2.2 + 8.0 * hill(x, 256.0, 0.83);
  float leaf;
  float trees = wood(vec2(x, y - ridge + 0.5), 8.0, 1.9, leaf);
  vec3 crown = mix(vec3(0.05, 0.14, 0.06), vec3(0.3, 0.42, 0.11), smoothstep(0.35, 0.95, leaf)) * bright.y;
  color = mix(color, mix(crown, air, 0.3), inside(trees, pixel * 105.0));
  color *= 1.0 - 0.7 * line(trees, pixel * 105.0, 0.09);
  d = y - ridge;
  field = texture(noise, vec2(x / 40.0, y / 9.0)).g;
  green = mix(vec3(0.12, 0.27, 0.07), vec3(0.34, 0.43, 0.11), field) * bright.y;
  color = mix(color, mix(green, air, 0.32), inside(d, pixel * 105.0));
  color *= 1.0 - 0.7 * line(d, pixel * 105.0, 0.09);
  return color;
}
`;

/** How bright the painted boards are: their gold and their colours. */
export function brightness(night: number): [number, number] {
  return [3 - 1.2 * night, 1.55 - 1.36 * night];
}

export function backdrop(light: Light, bright: IUniform): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { ...light.uniforms, bright },
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vTo;
        void main() {
          vec4 far = projectionMatrix * vec4(0.0, 0.0, -300.0, 1.0);
          gl_Position = vec4(position.xy, far.z / far.w, 1.0);
          vec4 seen = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
          vTo = (inverse(viewMatrix) * vec4(seen.xyz / seen.w, 0.0)).xyz;
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${BACKDROP}
        varying vec3 vTo;
        void main() { gl_FragColor = vec4(backdrop(normalize(vTo)), 1.0); }`,
    }),
  );
  mesh.frustumCulled = false;
  // After everything else, so that only what is still empty is painted.
  mesh.renderOrder = 5;
  return mesh;
}
