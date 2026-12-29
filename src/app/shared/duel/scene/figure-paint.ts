import { BackSide, DoubleSide, FrontSide, type IUniform, ShaderMaterial } from 'three';
import { AIR, type Light, LIGHT, PAINT } from './light';

/** What makes a figure different from the others. */
export interface Skin {
  /** Draws scales on it. */
  scales?: boolean;
  /** It is a cloth or a wing, seen from both sides and with light going through. */
  thin?: number;
  /** Swells with the air, in metres. */
  swell?: IUniform<number>;
  /** Its eyes and its throat shine in the dark, from 0 to 1. */
  glow?: IUniform<number>;
  /** Glows from inside around this place, in the space where it was sculpted. */
  ember?: IUniform;
}

const defines = ({ scales, thin, swell, glow }: Skin) => ({
  ...(scales && { SCALES: '' }),
  ...(thin && { THIN: thin.toFixed(2) }),
  ...(swell && { SWELL: '' }),
  ...(glow && { GLOW: '' }),
});
const own = ({ swell, glow, ember }: Skin) => ({
  ...(swell && { swell }),
  ...(glow && { glow }),
  ...(ember && { ember }),
});

const MOVE = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec4 _surface;
#ifdef SWELL
uniform float swell;
#endif

void move(out vec3 at, out vec3 turned) {
  #include <beginnormal_vertex>
  #include <begin_vertex>
  #ifdef SWELL
  transformed += objectNormal * _surface.z * swell;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  at = (modelMatrix * vec4(transformed, 1.0)).xyz;
  turned = normalize(mat3(modelMatrix) * objectNormal);
}
`;

/** The paint of the figures, with its trimmings and its scales. */
export function figurePaint(light: Light, skin: Skin = {}): ShaderMaterial {
  return new ShaderMaterial({
    defines: defines(skin),
    uniforms: { ...light.uniforms, ...own(skin) },
    side: skin.thin ? DoubleSide : FrontSide,
    vertexShader: /* glsl */ `
      ${MOVE}
      attribute vec4 color;
      centroid varying vec3 vAt, vNormal, vRest;
      centroid varying vec4 vColor, vSurface;
      void main() {
        vRest = position;
        vColor = color;
        vSurface = _surface;
        move(vAt, vNormal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT}
      ${PAINT}
      ${AIR}
      centroid varying vec3 vAt, vNormal, vRest;
      centroid varying vec4 vColor, vSurface;
      #ifdef GLOW
      uniform float glow;
      uniform vec4 ember;
      #endif

      #ifdef SCALES
      vec3 seedOf(vec3 p) {
        return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
      }
      // The distance to the border between a scale and the next one, and a number for each scale.
      vec2 scale(vec3 p) {
        vec3 cell = floor(p), inside = fract(p);
        float first = 9.0, second = 9.0, name = 0.0;
        for (int i = 0; i < 27; i++) {
          vec3 next = vec3(i % 3 - 1, (i / 3) % 3 - 1, i / 9 - 1);
          vec3 seed = seedOf(cell + next);
          vec3 away = next + 0.5 + (seed - 0.5) * 0.7 - inside;
          float d = dot(away, away);
          if (d < first) { second = first; first = d; name = seed.x; } else if (d < second) second = d;
        }
        return vec2(sqrt(second) - sqrt(first), name);
      }
      #endif

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 view = normalize(cameraPosition - vAt);
        #ifdef THIN
        if (dot(normal, view) < 0.0) normal = -normal;
        // Darker next to the fingers and at the edge, with veins that go from one to the other.
        float side = abs(vSurface.x - 0.5) * 2.0;
        float bend = vSurface.y * 9.0 + side * side * 1.6;
        float vein = smoothstep(0.16, 0.0, abs(fract(bend) - 0.5) / max(fwidth(bend), 0.25)) * 0.35;
        float skin = mix(1.0, 0.42, smoothstep(0.35, 1.0, side)) * (1.0 - vein) * mix(1.15, 0.7, vSurface.y);
        Paint it = Paint(vColor.rgb * skin, 0.25, 0.0, 1.0, THIN * skin);
        #else
        Paint it = Paint(vColor.rgb, vSurface.y, vSurface.z, vSurface.x, 0.0);
        #ifdef SCALES
        if (vSurface.w < 0.5 && vSurface.y > 0.42 && vSurface.y < 0.48) {
          vec2 plate = scale(vRest * vec3(11.0, 17.0, 17.0));
          float line = smoothstep(0.02, 0.2, plate.x);
          it.color *= mix(0.32, 0.86 + plate.y * 0.42, line);
          normal = normalize(normal + (plate.y - 0.5) * 0.12);
        }
        #endif
        // As in a watercolour, the pigment is not even.
        it.color *= 0.84 + 0.32 * texture(noise, vRest.xy * 0.7 + vRest.z * 0.4).g;
        // The golden trimming, with a line of ink on its edge.
        float soft = max(fwidth(vSurface.w), 0.0015);
        float gold = smoothstep(0.5 - soft, 0.5 + soft, vSurface.w);
        it.color = mix(it.color, vec3(0.86, 0.5, 0.11), gold);
        it.metal = mix(it.metal, 0.9, gold);
        it.gloss = mix(it.gloss, 0.62, gold);
        it.color *= 1.0 - 0.85 * smoothstep(1.7, 0.6, abs(vSurface.w - 0.5) / soft) * step(0.01, vSurface.w);
        #endif
        vec3 color = painted(vAt, normal, view, it);
        #ifdef GLOW
        // The gold of the eyes, and the fire that waits behind the throat.
        float eye = step(0.98, vSurface.y) * step(0.9, vColor.r);
        color += vec3(3.4, 1.5, 0.16) * eye * (0.25 + 0.75 * night);
        float throat = exp(-dot(vRest - ember.xyz, vRest - ember.xyz) * ember.w);
        color += vec3(9.0, 2.6, 0.4) * glow * throat * (0.35 + 0.65 * smoothstep(0.35, 0.65, vSurface.w));
        #endif
        color = aired(color, distance(cameraPosition, vAt), -view);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
}

/** The line of ink around a figure: the same figure, a little fatter and seen only from behind. */
export function ink(light: Light, skin: Skin = {}, width = 1.6): ShaderMaterial {
  return new ShaderMaterial({
    defines: defines({ ...skin, thin: undefined, scales: false, glow: undefined }),
    uniforms: { ...light.uniforms, ...own({ swell: skin.swell }), width: { value: width } },
    side: BackSide,
    vertexShader: /* glsl */ `
      ${MOVE}
      uniform float width;
      varying float vFar;
      void main() {
        vec3 at, turned;
        move(at, turned);
        // A pen does not press the same everywhere.
        float press = 0.72 + 0.5 * sin(position.x * 9.0 + position.y * 7.0) * sin(position.z * 11.0 + position.y * 5.0);
        vFar = distance(cameraPosition, at);
        at += turned * width * press * vFar * 0.00062;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHT}
      ${AIR}
      varying float vFar;
      void main() {
        gl_FragColor = vec4(aired(mix(vec3(0.028, 0.018, 0.016), vec3(0.004, 0.005, 0.011), night), vFar, vec3(0.0, 0.0, -1.0)), 1.0);
      }`,
  });
}

/** Only leaves its shadow. */
export function shade(skin: Skin = {}): ShaderMaterial {
  return new ShaderMaterial({
    defines: defines({ swell: skin.swell }),
    uniforms: own({ swell: skin.swell }),
    side: DoubleSide,
    colorWrite: false,
    vertexShader: /* glsl */ `
      ${MOVE}
      void main() {
        vec3 at, turned;
        move(at, turned);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
}
