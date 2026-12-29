import { CreatureView } from '../../../core/api/models';
import { pretendToken } from '../../../../testing/pretend-token';
import { healthOf, partOf } from './health';

const { creature } = pretendToken('goblin', 'Trasgo', { points: 5, most: 20 });

describe('the health of somebody', () => {
  it('is said with as much detail as the server gives', () => {
    const said = (health: CreatureView['health']) => healthOf({ ...creature, health });

    expect(said({ type: 'NUMBERS', max: 20, current: 5, temporary: 0 })).toBe('5 de 20');
    expect(said({ type: 'NUMBERS', max: 20, current: 5, temporary: 3 })).toBe(
      '5 de 20 y 3 temporales',
    );
    expect(said({ type: 'BAR', part: 35 })).toBe('Le queda el 35 %');
    expect(said({ type: 'WORD', wounds: 'BLOODIED' })).toBe('Maltrecho');
    expect(said(undefined)).toBeUndefined();
    // Everybody can tell, also when they cannot know anything else.
    expect(healthOf({ ...creature, health: undefined, fallen: true })).toBe('Caído');
  });

  it('only fills a bar for whoever gets one', () => {
    expect(partOf(creature)).toBe(0.25);
    expect(partOf({ ...creature, health: { type: 'BAR', part: 35 } })).toBe(0.35);
    expect(partOf({ ...creature, health: { type: 'WORD', wounds: 'HURT' } })).toBeUndefined();
  });
});
