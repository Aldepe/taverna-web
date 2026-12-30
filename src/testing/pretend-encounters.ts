import {
  AddEnemyRequest,
  ArrivalsRequest,
  ChangeEnemyRequest,
  EncounterMessage,
  EncounterView,
  EnemyView,
  MonsterView,
  PowerView,
  SpotsRequest,
  TokenView,
} from '../app/core/api/models';
import { PretendCatalogue } from './pretend-catalogue';
import { type Answered } from './pretend-story';

/** How many squares each size takes up. */
const SQUARES: Record<MonsterView['sizes'][number], number> = {
  ...{ TINY: 0.5, SMALL: 1, MEDIUM: 1 },
  ...{ LARGE: 2, HUGE: 3, GARGANTUAN: 4 },
};

/** Somebody of the story, as an encounter needs them. */
export interface Fighter {
  name: string;
  monster?: string;
}

/**
 * The encounters of the server, for the tests of the web: enough of them to prepare one and take it to the map. The
 * rules have their own tests in the backend.
 */
export class PretendEncounters {
  /** What is said about them to the DM. */
  tell: (message: EncounterMessage) => void = () => undefined;
  /** Whoever comes to the map, for the test that has one. */
  arrive: (map: string, tokens: TokenView[]) => void = () => undefined;
  private readonly all = new Map<string, EncounterView>();

  constructor(
    private readonly catalogue: PretendCatalogue,
    private readonly person: (page: string) => Fighter,
  ) {}

  of(page: string): EncounterView {
    return this.all.get(page) ?? { page, characters: 4, level: 3, inLair: false, enemies: [] };
  }

  /** So many of a monster, which are waiting there from before. */
  with(page: string, name: string, count = 1, more: Partial<EnemyView> = {}): this {
    const entry = this.catalogue.entries.find((each) => each.name === name)!;
    const id = `${page}-${this.of(page).enemies.length + 1}`;
    const enemy = { ...this.enemy(id, entry.id, name), count, ...more };
    this.all.set(page, { ...this.of(page), enemies: [...this.of(page).enemies, enemy] });
    return this;
  }

  /** What is asked to it, such as "PUT /encounters/lair/party". */
  answer(method: string, address: readonly string[], body: unknown): Answered {
    const [page, part, id, spots] = address;
    const before = this.of(page);
    if (method === 'GET') {
      return { body: before };
    }
    if (method === 'POST') {
      return this.add(page, body as AddEnemyRequest);
    }
    const change = method === 'DELETE' ? undefined : (body as ChangeEnemyRequest & SpotsRequest);
    this.save({
      ...before,
      ...(part !== 'enemies' && (body as Partial<EncounterView>)),
      enemies: before.enemies.flatMap((enemy) => {
        if (enemy.id !== id) {
          return enemy;
        }
        if (!change) {
          return [];
        }
        const { hitPoints, armorClass } = change;
        return spots ? { ...enemy, ...change } : { ...enemy, ...change, hitPoints, armorClass };
      }),
    });
    return {};
  }

  /** They come to a map, each one with its numbers. */
  bring(map: string, { arrivals, hidden, kind, encounter = '' }: ArrivalsRequest): Answered {
    const seen = new Map<string, number>();
    const tokens = arrivals.map(({ token, who, x, y }): TokenView => {
      const enemy =
        kind === 'ENEMY' ? this.of(encounter).enemies.find(({ id }) => id === who) : undefined;
      const person = kind === 'PERSON' ? this.person(who) : undefined;
      const monster = enemy?.monster ?? person?.monster ?? who;
      const entry = this.catalogue.entry(monster)!;
      const name = enemy?.name ?? person?.name ?? entry.name;
      const many = arrivals.filter((each) => each.who === who).length;
      const number = (seen.get(who) ?? 0) + 1;
      seen.set(who, number);
      return {
        ...{ id: token, x, y, rotation: 0, hidden, version: 0 },
        creature: creatureOf(token, many > 1 ? `${name} ${number}` : name, monster, {
          ...entry.monster!,
          hitPoints: enemy?.hitPoints ?? entry.monster!.hitPoints,
          armorClass: enemy?.armorClass ?? entry.monster!.armorClass,
        }),
      };
    });
    if (encounter) {
      this.save({ ...this.of(encounter), begunAt: '2026-12-30T20:15:00Z' });
    }
    this.arrive(map, tokens);
    return {};
  }

  private add(page: string, { id, kind, who }: AddEnemyRequest): Answered {
    const person = kind === 'PERSON' ? this.person(who) : undefined;
    const monster = person ? person.monster : who;
    if (!monster) {
      return { refused: { status: 409, reason: 'WITHOUT_A_SHEET' } };
    }
    const enemy = this.enemy(id, monster, person?.name, person && who);
    this.save({ ...this.of(page), enemies: [...this.of(page).enemies, enemy] });
    return {};
  }

  private enemy(id: string, monster: string, name?: string, person?: string): EnemyView {
    const entry = this.catalogue.entry(monster)!;
    const { emblem, challenge, experience, armorClass, hitPoints, sizes } = entry.monster!;
    return {
      ...{ id, monster, person, name: name ?? entry.name, monsterName: entry.name, count: 1 },
      ...{ emblem, challenge, experience, size: SQUARES[sizes[0]], spots: [] },
      ...{ monsterArmorClass: armorClass, monsterHitPoints: hitPoints },
    };
  }

  private save(encounter: EncounterView): void {
    this.all.set(encounter.page, encounter);
    this.tell({ type: 'ENCOUNTER', encounter });
  }
}

/** A creature with everything that its sheet says, as the DM gets it. */
export function creatureOf(
  id: string,
  name: string,
  monster: string,
  sheet: MonsterView,
): TokenView['creature'] {
  const { emblem, sizes, hitPoints: max, armorClass, initiative, speed } = sheet;
  return {
    ...{ id: `creature of ${id}`, name, emblem, size: SQUARES[sizes[0]] },
    ...{ fallen: false, states: [] },
    health: { type: 'NUMBERS', max, current: max, temporary: 0 },
    sheet: {
      ...{ version: 0, armorClass, initiativeBonus: initiative, speed },
      secrets: { notes: '', nature: { monster, powers: powersOf(sheet) } },
    },
  };
}

function powersOf(sheet: MonsterView): PowerView[] {
  const features = [...(sheet.traits ?? []), ...(sheet.actions ?? [])];
  const powers = features.flatMap(({ name, text, uses }): PowerView[] => [
    ...(uses
      ? [
          {
            ...{ kind: 'FEATURE' as const, name, times: uses.times, used: 0, from: uses.from },
            comeback: uses.per,
          },
        ]
      : []),
    ...[...text.matchAll(/^- \*\*(\d+)\/día[^*]*\*\*(.*)$/gm)].flatMap(([, times, spells]) =>
      [...spells.matchAll(/\*([^*]+)\*/g)].map(([, spell]) => ({
        ...{ kind: 'SPELL' as const, name: spell, comeback: 'DAY' as const },
        ...{ times: Number(times), used: 0 },
      })),
    ),
  ]);
  const { times } = sheet.legendary ?? {};
  return [
    ...powers,
    ...(times
      ? [
          {
            kind: 'LEGENDARY_ACTIONS' as const,
            name: '',
            comeback: 'TURN' as const,
            times,
            used: 0,
          },
        ]
      : []),
  ];
}
