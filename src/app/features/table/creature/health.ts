import { CreatureView, HealthShown, Wounds } from '../../../core/api/models';

const WOUNDS: Record<Wounds, string> = {
  UNHURT: 'Ileso',
  HURT: 'Herido',
  BLOODIED: 'Maltrecho',
  ALMOST_DOWN: 'En las últimas',
  DOWN: 'Caído',
};

/** What the players can see of the health of somebody else. */
export const SHOWN: readonly { is: HealthShown; name: string }[] = [
  { is: 'NOTHING', name: 'Nada' },
  { is: 'WORD', name: 'Una palabra' },
  { is: 'BAR', name: 'Una barra' },
  { is: 'NUMBERS', name: 'Los números' },
];

/** How much is left, from 0 to 1. Whoever only gets a word, or nothing, does not know. */
export function partOf({ health }: CreatureView): number | undefined {
  switch (health?.type) {
    case 'NUMBERS':
      return health.current / health.max;
    case 'BAR':
      return health.part / 100;
    default:
      return undefined;
  }
}

/** From half on, things look bad. */
export const toneOf = (part: number): string =>
  part > 0.5 ? '#4a9a52' : part > 0.2 ? '#dd9a1f' : '#c3281b';

/** As much as this person knows, said in a few words. */
export function healthOf(creature: CreatureView): string | undefined {
  const { health, fallen } = creature;
  if (fallen) {
    return WOUNDS.DOWN;
  }
  switch (health?.type) {
    case 'NUMBERS': {
      const { current, max, temporary } = health;
      return `${current} de ${max}${temporary ? ` y ${temporary} temporales` : ''}`;
    }
    case 'BAR':
      return `Le queda el ${health.part} %`;
    case 'WORD':
      return WOUNDS[health.wounds];
    default:
      return undefined;
  }
}
