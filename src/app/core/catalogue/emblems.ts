import {
  EmblemView,
  EquipmentCategory,
  MagicItemCategory,
  RuleFamily,
  SpellSchool,
} from '../api/models';

const SCHOOLS: Record<SpellSchool, EmblemView> = {
  ABJURATION: { drawing: 'magic-shield', enamel: 'SKY' },
  DIVINATION: { drawing: 'crystal-ball', enamel: 'BLUE' },
  CONJURATION: { drawing: 'magic-portal', enamel: 'TEAL' },
  ENCHANTMENT: { drawing: 'charm', enamel: 'WINE' },
  EVOCATION: { drawing: 'fireball', enamel: 'ORANGE' },
  ILLUSION: { drawing: 'duality-mask', enamel: 'PURPLE' },
  NECROMANCY: { drawing: 'raise-skeleton', enamel: 'BLACK' },
  TRANSMUTATION: { drawing: 'cauldron', enamel: 'GREEN' },
};

const MAGIC_ITEMS: Record<MagicItemCategory, EmblemView> = {
  RING: { drawing: 'diamond-ring', enamel: 'PURPLE' },
  WEAPON: { drawing: 'winged-sword', enamel: 'RED' },
  ARMOR: { drawing: 'breastplate', enamel: 'BLUE' },
  STAFF: { drawing: 'wizard-staff', enamel: 'BROWN' },
  WONDROUS: { drawing: 'magic-lamp', enamel: 'WINE' },
  SCROLL: { drawing: 'scroll-unfurled', enamel: 'COPPER' },
  POTION: { drawing: 'round-potion', enamel: 'GREEN' },
  ROD: { drawing: 'orb-wand', enamel: 'TEAL' },
  WAND: { drawing: 'fairy-wand', enamel: 'SKY' },
};

const EQUIPMENT: Record<EquipmentCategory, EmblemView> = {
  SIMPLE_MELEE: { drawing: 'wood-club', enamel: 'IRON' },
  SIMPLE_RANGED: { drawing: 'crossbow', enamel: 'IRON' },
  MARTIAL_MELEE: { drawing: 'crossed-swords', enamel: 'RED' },
  MARTIAL_RANGED: { drawing: 'high-shot', enamel: 'RED' },
  LIGHT_ARMOR: { drawing: 'leather-armor', enamel: 'BROWN' },
  MEDIUM_ARMOR: { drawing: 'scale-mail', enamel: 'BLUE' },
  HEAVY_ARMOR: { drawing: 'visored-helm', enamel: 'BLUE' },
  SHIELD: { drawing: 'viking-shield', enamel: 'BLUE' },
  ARTISAN_TOOL: { drawing: 'anvil-impact', enamel: 'TEAL' },
  OTHER_TOOL: { drawing: 'lockpicks', enamel: 'TEAL' },
  GEAR: { drawing: 'knapsack', enamel: 'OLIVE' },
};

const RULES: Record<RuleFamily, EmblemView> = {
  CONDITION: { drawing: 'manacles', enamel: 'WINE' },
  ACTION: { drawing: 'sprint', enamel: 'ORANGE' },
  GLOSSARY: { drawing: 'bookmarklet', enamel: 'BLUE' },
  PLAY: { drawing: 'dice-twenty-faces-twenty', enamel: 'PURPLE' },
  WEAPON: { drawing: 'swords-emblem', enamel: 'IRON' },
  DANGER: { drawing: 'wolf-trap', enamel: 'BLACK' },
  MAGIC: { drawing: 'magic-swirl', enamel: 'TEAL' },
  PRICE: { drawing: 'two-coins', enamel: 'OLIVE' },
};

/** An entry is only one of these. */
interface Entry {
  monster?: { emblem: EmblemView };
  spell?: { school: SpellSchool };
  equipment?: { category: EquipmentCategory };
  magicItem?: { category: MagicItemCategory };
  rule?: { family: RuleFamily };
  heroClass?: { emblem: EmblemView };
  species?: { emblem: EmblemView };
  background?: { emblem: EmblemView };
  feat?: { emblem: EmblemView };
  subclass?: object;
}

/** A subclass has the one of its class, for whoever knows which one it is. */
const SUBCLASS: EmblemView = { drawing: 'laurel-crown', enamel: 'WINE' };

/** What an entry has on its medal. A monster has its own, and the others have the one of their kind. */
export function emblemOf(entry: Entry): EmblemView {
  const { monster, spell, equipment, magicItem, rule } = entry;
  const option = entry.heroClass ?? entry.species ?? entry.background ?? entry.feat;
  return (
    (monster ?? option)?.emblem ??
    (entry.subclass && SUBCLASS) ??
    (spell && SCHOOLS[spell.school]) ??
    (equipment && EQUIPMENT[equipment.category]) ??
    (magicItem && MAGIC_ITEMS[magicItem.category]) ??
    RULES[rule?.family ?? 'GLOSSARY']
  );
}
