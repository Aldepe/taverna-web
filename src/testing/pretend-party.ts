import {
  AnswerRollRequest,
  AskForRollsRequest,
  CastSpellRequest,
  CreatureView,
  GiftRequest,
  HeroMessage,
  HeroRequestView,
  HeroRollRequest,
  HeroView,
  PlayHeroRequest,
  Portion,
  RollDiceRequest,
  RollMessage,
  RollView,
  StrikeCharacterRequest,
  TableMessage,
  TallyResponse,
  TokenRollRequest,
  WholeHeroView,
  WriteHeroRequest,
} from '../app/core/api/models';
import some from './heroes.json' with { type: 'json' };
import { type Answered } from './pretend-story';

/**
 * Sir Aldric is a paladin and Jon plays with him, Lía is a wizard and Lucía plays with her, and Téa is a druid of the
 * DM. All of their numbers are the ones that the real server says.
 */
const { heroes: HEROES, characters: CHARACTERS } = some as unknown as {
  heroes: HeroView[];
  characters: CreatureView[];
};
export const ALDRIC = 'aldric';
export const LIA = 'lia';
export const TEA = 'tea';
const PLAYERS: Readonly<Record<string, string>> = { jon: 'jon', lucia: 'lucia' };

const LOST: Answered = { refused: { status: 404, reason: 'HERO_NOT_FOUND' } };
const AT = '2026-12-29T19:30:00Z';

/** The characters of a campaign and everything that is rolled in it, as whoever is looking gets it. */
export class PretendParty {
  tell: (message: HeroMessage | RollMessage | TableMessage) => void = () => undefined;
  level = 5;
  readonly heroes = new Map<string, HeroView>();
  readonly characters = new Map<string, CreatureView>();
  rolls: RollView[] = [];
  requests: HeroRequestView[] = [];
  evenings: TallyResponse[] = [];
  /** What comes out in the next dice, one after another. Without any, it is always a 10. */
  luck: number[] = [];
  private stamp = 1;

  constructor(
    private readonly me: string,
    private readonly dm: boolean,
  ) {}

  /** The accounts can have other identifiers in each test. */
  with(who: string, owner?: string): this {
    const hero = HEROES.find(({ id }) => id === who)!;
    const creature = CHARACTERS.find(({ id }) => id === who)!;
    this.heroes.set(who, structuredClone(hero));
    this.characters.set(who, {
      ...structuredClone(creature),
      owner: owner ?? PLAYERS[creature.owner ?? ''],
    });
    return this;
  }

  whole(id: string): WholeHeroView {
    return this.heroes.get(id)!.whole!;
  }

  private isTheirs(id: string): boolean {
    return this.dm || this.characters.get(id)?.owner === this.me;
  }

  private seen(id: string): HeroView {
    const { whole, ...hero } = this.heroes.get(id)!;
    return this.isTheirs(id) ? { ...hero, whole } : hero;
  }

  private seenCreature(id: string): CreatureView {
    const { sheet, health, ...creature } = this.characters.get(id)!;
    return this.isTheirs(id)
      ? { ...creature, sheet, health }
      : { ...creature, health: { type: 'WORD', wounds: 'UNHURT' } };
  }

  /** Everybody hears about it, each one in their way. */
  private changed(id: string): void {
    this.tell({ type: 'HERO', hero: this.seen(id) });
    this.stirred(id);
  }

  private stirred(id: string): void {
    this.tell({
      ...{ type: 'CHARACTER', stamp: ++this.stamp, by: this.me },
      character: this.seenCreature(id),
    });
  }

  answer(
    method: string,
    [place, id = '', part = '', piece = '']: string[],
    body: unknown,
  ): Answered | undefined {
    switch (place) {
      case 'heroes':
        return this.aboutHeroes(method, id, part, piece, body);
      case 'characters':
        return this.aboutCharacters(method, id, part, piece, body);
      case 'roll-requests':
        return this.aboutRequests(method, id, body);
      case 'rolls':
        return this.aboutRolls(method, id, part, body);
      default:
        return undefined;
    }
  }

  // The sheets

  private aboutHeroes(
    method: string,
    id: string,
    part: string,
    piece: string,
    body: unknown,
  ): Answered {
    if (!id) {
      return {
        body: { level: this.level, heroes: [...this.heroes.keys()].map((it) => this.seen(it)) },
      };
    }
    if (id === 'level') {
      this.level = (body as { level: number }).level;
      this.heroes.forEach(({ whole }) => (whole!.granted = this.level));
      this.tell({ type: 'PARTY_LEVEL', level: this.level });
      this.heroes.forEach((_, each) => this.changed(each));
      return {};
    }
    if (id === 'reckonings') {
      return { body: HEROES[0].whole!.numbers };
    }
    if (id === 'beasts') {
      return { body: BEASTS };
    }
    if (method === 'PUT' && !part) {
      return this.write(id, body as WriteHeroRequest);
    }
    const hero = this.heroes.get(id);
    if (!hero || !this.isTheirs(id)) {
      return LOST;
    }
    const whole = hero.whole!;
    switch (`${method} ${part}`) {
      case 'GET ':
        return { body: this.seen(id) };
      case 'DELETE ':
        this.heroes.delete(id);
        this.characters.delete(id);
        this.tell({ type: 'HERO_GONE', hero: id });
        return {};
      case 'PATCH play':
        this.play(whole, body as PlayHeroRequest);
        break;
      case 'PUT level':
        whole.granted = (body as { level: number }).level;
        break;
      case 'POST rests':
        whole.play = {
          ...{ hitDice: {}, inspired: false, pactSlots: 0, slots: {}, used: {} },
          deathSaves: { successes: 0, failures: 0 },
        };
        break;
      case 'POST gifts': {
        const { things, purse } = body as GiftRequest;
        whole.build.things.push(...things);
        this.tell({ type: 'GIFT', hero: id, things, purse });
        break;
      }
      case 'PUT form':
        whole.play.form = { beast: (body as { beast: string }).beast, size: 1 };
        break;
      case 'DELETE form':
        whole.play.form = undefined;
        break;
      case 'POST companions': {
        const { id: other, entry, name } = body as { id: string; entry: string; name?: string };
        whole.companions.push({ id: other, entry });
        this.characters.set(other, {
          ...{ id: other, name: name ?? 'Lobo', size: 1, fallen: false, states: [] },
          ...{ owner: this.characters.get(id)!.owner, emblem: BEASTS[0].emblem },
          health: { type: 'NUMBERS', max: 11, current: 11, temporary: 0 },
        });
        this.stirred(other);
        break;
      }
      case 'DELETE companions':
        whole.companions = whole.companions.filter((each) => each.id !== piece);
        this.tell({ type: 'COMPANION_GONE', hero: id, companion: piece });
        return {};
      case 'POST rolls':
        this.rollFor(id, body as HeroRollRequest);
        return {};
      case 'POST casts': {
        const { spell, slot, payment, ...roll } = body as CastSpellRequest;
        if (payment === 'SLOT') {
          whole.play.slots[slot!] = (whole.play.slots[slot!] ?? 0) + 1;
        }
        const known = whole.numbers.spells.find(({ key }) => key === spell)!;
        const kind = known.attack === undefined ? 'DAMAGE' : 'ATTACK';
        this.rollFor(id, { ...roll, kind, key: spell });
        break;
      }
      default:
        return LOST;
    }
    this.changed(id);
    return {};
  }

  private write(id: string, { name, emblem, owner, build, version }: WriteHeroRequest): Answered {
    const before = this.heroes.get(id);
    if (before && before.whole!.version !== version) {
      return { refused: { status: 409, reason: 'HERO_CHANGED' } };
    }
    const like = before ?? structuredClone(HEROES[0]);
    this.heroes.set(id, {
      ...{ ...like, id },
      whole: { ...like.whole!, build, version: before ? version + 1 : 0 },
    });
    this.characters.set(id, {
      ...(this.characters.get(id) ?? structuredClone(CHARACTERS[0])),
      ...{ id, name, emblem },
      owner: this.dm ? owner : this.me,
    });
    this.changed(id);
    return {};
  }

  private play(whole: WholeHeroView, change: PlayHeroRequest): void {
    const { play } = whole;
    whole.play = {
      ...{ ...play, ...change },
      ...{ slots: { ...play.slots, ...change.slots }, used: { ...play.used, ...change.used } },
      hitDice: { ...play.hitDice, ...change.hitDice },
      concentration: change.concentration
        ? change.concentration.name
          ? change.concentration
          : undefined
        : play.concentration,
    };
  }

  private aboutCharacters(
    method: string,
    id: string,
    part: string,
    piece: string,
    body: unknown,
  ): Answered {
    if (!id) {
      const all = [...this.characters.keys()].map((each) => this.seenCreature(each));
      return { body: { stamp: this.stamp, characters: all } };
    }
    const creature = this.characters.get(id)!;
    if (part === 'blows' && method === 'POST' && creature.health?.type === 'NUMBERS') {
      const { kind, amount } = body as StrikeCharacterRequest;
      const { current, max } = creature.health;
      const left = kind === 'HURT' ? current - amount : current + amount;
      creature.health = { ...creature.health, current: Math.max(0, Math.min(max, left)) };
      creature.fallen = creature.health.current === 0;
    } else if (part === 'states') {
      const condition = piece as CreatureView['states'][number]['condition'];
      const { level = 1 } = (body ?? {}) as { level?: number };
      creature.states = [
        ...creature.states.filter((state) => state.condition !== condition),
        ...(method === 'PUT' ? [{ condition, level }] : []),
      ];
    }
    this.stirred(id);
    return {};
  }

  // The dice

  /** Whatever the tests want, but told as the real server tells it. */
  roll(roll: Partial<RollView>): RollView {
    const natural = roll.natural ?? this.luck.shift() ?? 10;
    const told: RollView = {
      ...{
        id: `roll ${this.rolls.length + 1}`,
        at: AT,
        by: this.me,
        name: 'Alguien',
        kind: 'FREE',
      },
      ...{ byHand: false, covered: false, edge: 'NONE', enamel: 'RED', secrecy: 'EVERYBODY' },
      formulas: ['1d20'],
      pieces: [{ dice: [{ sides: 20, value: natural }], bonus: 0, total: natural }],
      ...{ natural, total: natural },
      ...roll,
    };
    this.rolls.push(told);
    this.tell({ type: 'ROLL', roll: told });
    return told;
  }

  rollFor(hero: string, { id, kind, key, target, byHand, slot }: HeroRollRequest): RollView {
    const { numbers } = this.whole(hero);
    const attack = numbers.attacks.find((each) => each.key === key);
    const spell = numbers.spells.find((each) => each.key === key);
    const isD20 = !['DAMAGE', 'HEALING', 'EFFECT', 'HIT_DIE'].includes(kind);
    const bonus = isD20
      ? (attack?.hit.total ??
        spell?.attack ??
        numbers.skills.find(({ skill }) => skill === key)?.check.bonus.total ??
        0)
      : (attack?.damage.total ?? 0);
    const value = byHand?.[0] ?? this.luck.shift() ?? (isD20 ? 10 : 5);
    const total = value + bonus;
    const save = spell?.save;
    return this.roll({
      ...{ id, kind, creature: hero, name: this.characters.get(hero)!.name, total },
      ...{ key: isD20 && !attack ? key : undefined, label: attack?.name ?? spell?.name },
      natural: isD20 ? value : undefined,
      byHand: !!byHand,
      pieces: [
        {
          ...{ dice: [{ sides: isD20 ? 20 : 8, value }], bonus, total },
          type: isD20 ? undefined : (attack?.type ?? spell?.dice[0]?.type),
        },
      ],
      aim: target
        ? {
            ...{ token: target, name: 'Merrow', settled: isD20 },
            outcome: kind === 'ATTACK' ? (total >= 12 ? 'HIT' : 'MISS') : undefined,
          }
        : undefined,
      against:
        !isD20 && save ? { save, difficulty: spell.difficulty ?? 10, half: true } : undefined,
      formulas: [slot ? `${slot}d8` : '1d20'],
    });
  }

  /** What a monster does, with the numbers that the web says. */
  rollForToken(
    token: string,
    { id, kind, label, bonus, pieces, target, against }: TokenRollRequest,
  ) {
    const natural = this.luck.shift() ?? 10;
    const total = kind === 'ATTACK' ? natural + (bonus ?? 0) : 9;
    return this.roll({
      ...{ id, kind, label, against, total, name: 'Merrow', creature: `creature of ${token}` },
      natural: kind === 'ATTACK' ? natural : undefined,
      formulas: pieces?.map(({ formula }) => formula) ?? ['1d20'],
      aim: target
        ? {
            ...{ token: target, name: 'Sir Aldric', settled: kind === 'ATTACK' },
            outcome: kind === 'ATTACK' ? (total >= 19 ? 'HIT' : 'MISS') : undefined,
          }
        : undefined,
    });
  }

  private aboutRolls(method: string, id: string, part: string, body: unknown): Answered {
    if (id === 'evenings') {
      return { body: this.evenings };
    }
    if (part === 'portion') {
      const { portion } = body as { portion: Portion };
      const roll = this.rolls.find((each) => each.id === id)!;
      roll.aim = { ...roll.aim!, settled: true, portion };
      this.tell({ type: 'ROLL_SETTLED', roll: { ...roll } });
      return {};
    }
    if (method === 'POST') {
      const { formula, label, secret, ...roll } = body as RollDiceRequest;
      return {
        body: this.roll({
          ...{ id: roll.id, label, formulas: [formula], name: 'Alguien' },
          secrecy: secret ? 'ONLY_DM' : 'EVERYBODY',
        }),
      };
    }
    return { body: this.rolls };
  }

  /** The ones who have a player wait for them, and the others have already rolled. */
  ask({ id, kind, key, label, blind, difficulty, damage, ...who }: AskForRollsRequest): void {
    const asked = [...who.characters, ...who.tokens].map((each) => {
      const hero = each.replace('token of ', '');
      const name = this.characters.get(hero)?.name ?? each;
      return {
        ...{ creature: hero, name, token: who.tokens.includes(each) ? each : undefined },
        ...(this.characters.get(hero)?.owner ? {} : { total: 9, natural: 9, passed: false }),
      };
    });
    const request: HeroRequestView = {
      ...{ id, at: AT, kind, key, label, blind },
      waiting: asked.filter(({ total }) => total === undefined).map(({ creature }) => creature),
      whole: this.dm ? { asked, difficulty, damage } : undefined,
    };
    this.requests.push(request);
    this.tell({ type: 'REQUEST', request });
  }

  /** Somebody has rolled what they were asked for. */
  passes(request: string, hero: string, total: number): void {
    const before = this.requests.find(({ id }) => id === request)!;
    const { whole, waiting } = before;
    const now = {
      ...before,
      waiting: waiting.filter((each) => each !== hero),
      whole: whole && {
        ...whole,
        asked: whole.asked.map((each) =>
          each.creature === hero
            ? { ...each, total, natural: total, passed: total >= (whole.difficulty ?? 0) }
            : each,
        ),
      },
    };
    this.requests = this.requests.map((each) => (each === before ? now : each));
    this.tell({ type: 'REQUEST', request: now });
  }

  private aboutRequests(method: string, id: string, body: unknown): Answered {
    if (method === 'GET') {
      return { body: this.requests };
    }
    if (!id) {
      this.ask(body as AskForRollsRequest);
    } else if (method === 'DELETE') {
      this.requests = this.requests.filter((each) => each.id !== id);
      this.tell({ type: 'REQUEST_GONE', request: id });
    } else {
      const { hero } = body as AnswerRollRequest;
      const { blind, kind, key } = this.requests.find((each) => each.id === id)!;
      const secrecy = blind ? 'BLIND' : 'EVERYBODY';
      const name = this.characters.get(hero)!.name;
      const covered = blind && !this.dm;
      this.roll({
        ...{ creature: hero, name, kind, key, covered, secrecy, request: id },
        ...(covered && { total: undefined, natural: undefined, pieces: undefined }),
      });
      this.passes(id, hero, 10);
    }
    return {};
  }
}

export const BEASTS = [
  {
    ...{ id: 'wolf', name: 'Lobo', challenge: '1/4', armorClass: 12, hitPoints: 11, speed: '12 m' },
    emblem: { drawing: 'wolf-head', enamel: 'BROWN' as const },
  },
];
