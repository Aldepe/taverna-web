import { type Mesh, Vector3 } from 'three';
import { cloth } from './cloth';
import { type Ball, Fabric } from './fabric';
import { hair } from './hair';
import { type Horse, SPEED } from './horse';
import type { Knight } from './knight';
import type { Light } from './light';
import type { Joint } from './puppet';

/** The mane grows along the crest, from the poll to the withers. */
const CREST = [
  [1.09, 1.99],
  [1.02, 2.005],
  [0.94, 1.985],
  [0.84, 1.93],
  [0.74, 1.855],
  [0.64, 1.77],
  [0.54, 1.68],
  [0.45, 1.615],
] as const;

const GREY = { color: [0.72, 0.68, 0.62], dark: [0.2, 0.17, 0.16] } as const;
const RED = [0.62, 0.05, 0.045] as const;

/** Everything that hangs from the figures and goes with the wind: hairs and cloths. */
export class Hangings {
  readonly parts: { mesh: Mesh; shade: Mesh }[];

  private readonly mane = new Fabric(26, 7, {
    length: (n) => 0.38 + 0.14 * Math.sin((n / 26) * Math.PI) + 0.06 * Math.sin(n * 2.3),
    stiff: 0.14,
    light: 3.4,
    flap: 24,
  });
  private readonly tail = new Fabric(14, 11, {
    length: (n) => 0.95 + 0.14 * Math.sin(n * 1.9),
    stiff: 0.2,
    light: 3.4,
    flap: 18,
  });
  private readonly plume = new Fabric(5, 8, {
    length: (n) => 0.42 + 0.05 * Math.sin(n * 2.1),
    stiff: 0.22,
    light: 4.6,
    flap: 16,
  });
  private readonly cape = new Fabric(11, 13, {
    length: () => 1.28,
    apart: (_, knot) => 0.042 + 0.075 * (knot / 12),
    stiff: 0.04,
    light: 1.5,
    flap: 24,
  });
  private readonly pennon = new Fabric(4, 10, {
    length: () => 0.72,
    apart: (_, knot) => 0.075 * (1 - 0.3 * (knot / 9)),
    stiff: 0.05,
    light: 5,
    flap: 34,
  });

  constructor(
    light: Light,
    private readonly horse: Horse,
    private readonly knight: Knight,
  ) {
    const strand = { root: 0.026, end: 0.06, width: 0.0036 };
    this.parts = [
      hair(light, this.mane, { ...GREY, ...strand, each: 60, joined: true }),
      hair(light, this.tail, { ...GREY, each: 52, root: 0.03, end: 0.1, width: 0.0038 }),
      hair(light, this.plume, {
        color: [0.75, 0.08, 0.06],
        dark: [0.25, 0.02, 0.03],
        each: 30,
        root: 0.012,
        end: 0.075,
        width: 0.0045,
      }),
      cloth(light, this.cape, { color: RED, thin: 0.75, border: [0.07, 0.05] }),
      cloth(light, this.pennon, { color: RED, thin: 0.8, border: [0.13, 0.05], forked: true }),
    ];
  }

  /** The wind comes from the front, because the horse runs against the air. */
  blow(seconds: number, time: number): void {
    this.hang();
    const wind = new Vector3(
      -SPEED * 0.95,
      0.9 + 0.8 * Math.sin(time * 1.7),
      1.1 * Math.sin(time * 0.9) + 0.5 * Math.sin(time * 2.3),
    );
    const { neck, rider, rump } = this.bodies();
    this.mane.blow(seconds, time, wind, neck);
    this.tail.blow(seconds, time, wind, rump);
    this.plume.blow(seconds, time, wind);
    this.cape.blow(seconds, time, wind, [...rider, ...rump]);
    this.pennon.blow(seconds, time, wind);
  }

  private hang(): void {
    const { horse, knight, mane, tail, plume, cape, pennon } = this;
    for (let n = 0; n < mane.threads; n++) {
      const [x, y] = crestAt(n / (mane.threads - 1));
      const joint = horse.puppet.joint(
        x > 1 ? 'head' : x > 0.86 ? 'neck3' : x > 0.66 ? 'neck2' : 'neck1',
      );
      // Half of them come out to each side of the crest.
      const side = n % 2 ? 1 : -1;
      const out = new Vector3(-0.55, 0.75, 0.42 * side).applyQuaternion(joint.turn);
      mane.hook(n, joint.carry(new Vector3(x, y - 0.004, 0.014 * side)), out);
    }
    const dock = horse.puppet.joint('dock');
    for (let n = 0; n < tail.threads; n++) {
      const angle = (n / tail.threads) * Math.PI * 2;
      const [a, b] = [Math.cos(angle), Math.sin(angle)];
      tail.hook(
        n,
        dock.carry(new Vector3(-0.93 + 0.03 * a, 1.4 + 0.025 * b, 0.03 * Math.cos(angle * 2))),
      );
    }
    const head = knight.puppet.joint('head');
    for (let n = 0; n < plume.threads; n++) {
      plume.hook(n, head.carry(new Vector3(0.062, 2.6, 0.012 * (n - 2))));
    }
    const chest = knight.puppet.joint('chest');
    for (let n = 0; n < cape.threads; n++) {
      const side = (n / (cape.threads - 1)) * 2 - 1;
      const round = side * side;
      cape.hook(
        n,
        chest.carry(new Vector3(-0.055 + 0.045 * round, 2.17 - 0.03 * round, 0.2 * side)),
      );
    }
    const lance = knight.puppet.joint('lance');
    for (let n = 0; n < pennon.threads; n++) {
      pennon.hook(n, lance.carry(lance.rest.clone().add(new Vector3(2.32 - n * 0.075, 0, 0))));
    }
  }

  /** The horse and the knight, made of balls, so that nothing goes through them. */
  private bodies(): Record<'neck' | 'rider' | 'rump', Ball[]> {
    const ball = (joint: Joint, x: number, y: number, radius: number): Ball => ({
      at: joint.carry(new Vector3(x, y, 0)),
      radius,
    });
    const horse = (name: string) => this.horse.puppet.joint(name);
    const knight = (name: string) => this.knight.puppet.joint(name);
    return {
      neck: [
        ball(horse('neck1'), 0.62, 1.52, 0.15),
        ball(horse('neck2'), 0.78, 1.7, 0.13),
        ball(horse('neck3'), 0.95, 1.85, 0.1),
      ],
      rider: [
        ball(knight('chest'), 0.05, 2.0, 0.2),
        ball(knight('waist'), 0.03, 1.82, 0.2),
        ball(knight('hips'), -0.02, 1.62, 0.23),
        ball(horse('back'), -0.24, 1.66, 0.17),
        ball(horse('back'), -0.3, 1.28, 0.29),
      ],
      rump: [ball(horse('pelvis'), -0.6, 1.32, 0.26), ball(horse('pelvis'), -0.8, 1.25, 0.22)],
    };
  }
}

function crestAt(part: number): [x: number, y: number] {
  const place = part * (CREST.length - 1);
  const i = Math.min(Math.floor(place), CREST.length - 2);
  const [[ax, ay], [bx, by]] = [CREST[i], CREST[i + 1]];
  return [ax + (bx - ax) * (place - i), ay + (by - ay) * (place - i)];
}
