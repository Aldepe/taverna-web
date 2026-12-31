import { Mark } from '../../core/api/models';

/** The places of a map, drawn in ink and a little colour, standing on their feet. They are 100 wide and 96 high, with some room around. */
const INK = '#2b1c12',
  WALL = '#f6ead0',
  SHADE = '#d3bd93',
  ROOF = '#b5402f',
  DARK = '#7e281d',
  STONE = '#d9cfba',
  GREY = '#a89c88',
  WOOD = '#8a5a33',
  LIGHT = '#ffd76a',
  HOLE = '#33241a';
const house = (x: number, y: number, w: number, h: number, roof = ROOF, dark = DARK, lit = true) =>
  `<path d="M${x} ${y}V${y - h}H${x + w}V${y}Z" fill="${WALL}"/><path d="M${x + w * 0.62} ${y}V${y - h}H${x + w}V${y}Z" fill="${SHADE}"/><path d="M${x - 3} ${y - h}L${x + w * 0.5} ${y - h - w * 0.62}L${x + w + 3} ${y - h}Z" fill="${roof}"/><path d="M${x + w * 0.5} ${y - h - w * 0.62}L${x + w + 3} ${y - h}H${x + w * 0.6}Z" fill="${dark}"/><path d="M${x + w * 0.38} ${y}v${-h * 0.5}h${w * 0.24}v${h * 0.5}" fill="${lit ? LIGHT : HOLE}"/>`;
const tower = (x: number, y: number, w: number, h: number, roof = ROOF, dark = DARK) =>
  `<path d="M${x} ${y}V${y - h}H${x + w}V${y}Z" fill="${WALL}"/><path d="M${x + w * 0.6} ${y}V${y - h}H${x + w}V${y}Z" fill="${SHADE}"/><path d="M${x - 3} ${y - h}L${x + w / 2} ${y - h - w * 1.25}L${x + w + 3} ${y - h}Z" fill="${roof}"/><path d="M${x + w / 2} ${y - h - w * 1.25}L${x + w + 3} ${y - h}H${x + w * 0.58}Z" fill="${dark}"/><path d="M${x + w * 0.5} ${y - h * 0.72}v${h * 0.16}" stroke-width="4"/>`;
const wall = (x: number, y: number, w: number, h: number, fill = STONE) => {
  const n = Math.round(w / 8),
    s = w / (n * 2 - 1);
  let d = `M${x} ${y}V${y - h}`;
  for (let i = 0; i < n * 2 - 1; i++) d += `${i % 2 ? `v5h${s}v-5` : `h${s}`}`;
  return `<path d="${d}V${y}Z" fill="${fill}"/>`;
};
const flag = (x: number, y: number, c = ROOF) =>
  `<path d="M${x} ${y}v-15"/><path d="M${x} ${y - 15}l12 4-12 4z" fill="${c}" stroke-width="1.800"/>`;

const DRAWN: Record<Exclude<Mark, 'REGION'>, string> = {
  LIGHTHOUSE: `<path d="M22 90Q30 74 50 74T80 90Z" fill="${GREY}"/><path d="M39 80L43.500 33H56.500L61 80Z" fill="${WALL}"/><path d="M42.400 45H57.600L58.700 56.500H41.300Z M40.200 68H59.800L61 80H39Z" fill="${ROOF}"/><path d="M54 33H56.500L61 80H55.500Z" fill="#0002" stroke="none"/><path d="M39.500 33H60.500V28H39.500Z" fill="${STONE}"/><path d="M43.500 28V17H56.500V28Z" fill="${LIGHT}"/><path d="M41 17L50 6L59 17Z" fill="${ROOF}"/><path d="M50 6V1" /><path d="M66 20L88 13M67 25L92 26M34 20L12 13M33 25L8 26" stroke="#c98a12" stroke-width="3"/><path d="M47.500 80V71.500q2.500-3 5 0V80" fill="${HOLE}"/>`,
  CITY: `${tower(42, 66, 16, 34, '#33548f', '#1f3566')}${flag(50, 13)}${house(20, 72, 18, 18)}${house(62, 72, 19, 20)}${tower(6, 90, 14, 34)}${tower(80, 90, 14, 34)}${wall(17, 90, 66, 24)}<path d="M42 90V79q8-9 16 0V90Z" fill="${HOLE}"/><path d="M46 90V76M50 90V74.500M54 90V76" stroke="${GREY}" stroke-width="1.500"/><path d="M26 82h6M68 80h7M30 76h5" stroke-width="1.500"/>`,
  PORT: `<path d="M66 60V16" stroke-width="3.500"/><path d="M68 20Q92 34 68 50Q76 34 68 20Z" fill="${WALL}"/><path d="M66 16l-11 3 11 4z" fill="${ROOF}" stroke-width="1.800"/><path d="M50 60H92Q90 76 80 76H58Q50 74 50 60Z" fill="${WOOD}"/>${house(8, 80, 20, 20)}${house(27, 82, 24, 26, '#33548f', '#1f3566')}<path d="M2 82H60V88H2Z" fill="${WOOD}"/><path d="M8 88v6M22 88v6M38 88v6M54 88v6" stroke-width="3.500"/><path d="M60 84q5-5 10 0t10 0 10 0 8 0M64 92q5-5 10 0t10 0 10 0" stroke="#2f6673" stroke-width="2.500"/>`,
  VILLAGE: `${house(36, 74, 22, 18, '#c8953f', '#8f6420')}${house(10, 86, 24, 20)}${house(58, 88, 27, 22)}<path d="M40 90q-4-8 3-9 2-7 8-3 7 0 4 8 0 4-5 4z" fill="#6f8a4a"/>`,
  TEMPLE: `<path d="M34 88V58H88V88Z" fill="${WALL}"/><path d="M30 58L38 42H84L92 58Z" fill="#33548f"/><path d="M60 42H84L92 58H66Z" fill="#1f3566"/><path d="M44 88V74q4-6 8 0V88M58 88V74q4-6 8 0V88M72 88V74q4-6 8 0V88" fill="${LIGHT}"/>${tower(14, 88, 21, 46, '#33548f', '#1f3566')}<path d="M24.500 15V3M19.500 8H29.500" stroke="#c98a12" stroke-width="3.500"/><circle cx="24.500" cy="55" r="4" fill="${LIGHT}"/>`,
  CASTLE: `<path d="M8 92Q16 74 32 72H70Q86 74 92 92Z" fill="${GREY}"/>${wall(34, 74, 32, 40, WALL)}<path d="M54 74V39H66V74Z" fill="${SHADE}" stroke="none"/>${flag(50, 34)}${wall(18, 78, 18, 34)}${wall(64, 78, 18, 34, GREY)}<path d="M43 78V65q7-8 14 0V78Z" fill="${HOLE}"/><path d="M27 58v7M73 58v7M44 49v6M56 49v6" stroke-width="3.500"/>`,
  RUINS: `<path d="M8 90h84" stroke-width="3"/><path d="M14 90V44h12V90Z" fill="${STONE}"/><path d="M10 44h20v-6H10z" fill="${WALL}"/><path d="M38 90V60l5-6 3 5 4-3V90Z" fill="${STONE}"/><path d="M62 90V36h12V90Z" fill="${STONE}"/><path d="M26 38Q46 14 70 30L66 38Q46 24 32 40Z" fill="${WALL}"/><path d="M80 90l4-14 8 4 2 10z" fill="${GREY}"/><path d="M18 50v34M22 50v34M66 44v40M70 44v40M42 64v22" stroke-width="1.500"/><path d="M12 38q-6 4-4 14M74 40q8 6 5 18" stroke="#5d7d44" stroke-width="3"/><circle cx="8" cy="54" r="3" fill="#6f8a4a"/><circle cx="80" cy="60" r="3" fill="#6f8a4a"/>`,
  CAVE: `<path d="M4 90Q8 58 26 50Q32 26 52 24Q74 24 80 48Q94 58 96 90Z" fill="${GREY}"/><path d="M58 26Q74 28 80 48Q94 58 96 90H76Q80 50 58 26Z" fill="#857966" stroke="none"/><path d="M28 90Q28 56 50 54Q72 56 72 90Z" fill="${HOLE}"/><path d="M36 60l3 9 4-12M50 54l3 12 4-11M64 62l-3 8" fill="${GREY}"/><path d="M16 74q6-10 12-12M38 40q6-8 16-7M82 66q4 6 5 14" stroke-width="1.800"/><circle cx="44" cy="78" r="2.500" fill="#8effc1" stroke="none"/><circle cx="55" cy="78" r="2.500" fill="#8effc1" stroke="none"/>`,
  WRECK: `<path d="M12 62Q30 74 56 70T94 48Q92 78 74 84H30Q14 80 12 62Z" fill="${WOOD}"/><path d="M36 74l6-9 7 10 5-9 5 12-12 4z" fill="${HOLE}"/><path d="M46 68L62 14" stroke-width="4"/><path d="M62 16Q88 26 70 48Q62 40 54 44Z" fill="${WALL}"/><path d="M66 34l6 4-3 5" stroke-width="1.800"/><path d="M26 68L18 40" stroke-width="3.500"/><path d="M4 84q6-6 12 0t12 0 12 0 12 0 12 0 12 0 12 0 8 0" stroke="#2f6673" stroke-width="3"/><path d="M12 93q6-6 12 0t12 0 12 0 12 0 12 0" stroke="#2f6673" stroke-width="2.500"/>`,
  INN: `${house(18, 88, 60, 34)}<path d="M80 40h12v14H80z" fill="${LIGHT}"/><path d="M78 36h16"/>`,

  TOWER: `<path d="M24 92Q32 80 50 80T76 92Z" fill="${GREY}"/><path d="M36 86L39 40H61L64 86Z" fill="${WALL}"/><path d="M54 40H61L64 86H57Z" fill="${SHADE}" stroke="none"/>${wall(33, 42, 34, 12, STONE)}<path d="M36 30L50 8L64 30Z" fill="#33548f"/><path d="M50 8L64 30H54Z" fill="#1f3566"/>${flag(50, 10)}<path d="M50 52v8M50 66v6" stroke-width="4"/><path d="M45 86V78q5-6 10 0V86Z" fill="${HOLE}"/>`,
  CAMP: `<path d="M8 88L34 40L60 88Z" fill="${WALL}"/><path d="M34 40L60 88H44Z" fill="${SHADE}"/><path d="M34 40L28 88H42Z" fill="${HOLE}"/><path d="M31 36L34 40L38 35" /><path d="M56 88L74 54L94 88Z" fill="#c8953f"/><path d="M74 54L94 88H80Z" fill="#8f6420"/><path d="M74 54L70 88H79Z" fill="${HOLE}"/><path d="M42 92q-1-9 6-14 7 6 6 14Z" fill="${LIGHT}" stroke="#c98a12" stroke-width="2.500"/><path d="M40 93h16" stroke-width="3.500"/>`,
  BRIDGE: `<path d="M4 84q8-6 16 0t16 0 16 0 16 0 16 0 12 0" stroke="#2f6673" stroke-width="3"/><path d="M4 54Q50 30 96 54V80H86Q84 62 71 62T56 80H44Q42 62 29 62T14 80H4Z" fill="${STONE}"/><path d="M4 54Q50 30 96 54" stroke-width="4"/><path d="M4 47Q50 23 96 47" /><path d="M16 42v7M32 37v7M50 35v7M68 37v7M84 42v7" /><path d="M12 92q8-6 16 0t16 0 16 0 16 0 12 0" stroke="#2f6673" stroke-width="2.500"/>`,
  MINE: `<path d="M4 90Q10 50 34 34Q50 24 66 36Q90 52 96 90Z" fill="${GREY}"/><path d="M58 31Q90 48 96 90H78Q80 54 58 31Z" fill="#857966" stroke="none"/><path d="M32 90V58H68V90Z" fill="${HOLE}"/><path d="M28 90L32 54M72 90L68 54M26 54H74" stroke="${WOOD}" stroke-width="7"/><path d="M28 90L32 54M72 90L68 54M26 54H74" stroke-width="1.500" opacity=".4"/><path d="M36 90L46 68M64 90L54 68M39 84h22M43 76h14" stroke="${GREY}" stroke-width="2.500"/><path d="M42 46L58 26M58 46L42 26" stroke-width="4"/><path d="M50 20q12 2 14 12M50 20q-12 2-14 12" stroke="${STONE}" stroke-width="4"/>`,
  FLAG: `<path d="M30 92h32" stroke-width="4"/><path d="M40 92V12" stroke-width="5"/><path d="M42 14Q60 6 84 16L76 30L84 44Q60 34 42 44Z" fill="${ROOF}"/><path d="M62 12Q74 12 84 16L76 30L84 44Q74 40 62 39.500Z" fill="${DARK}" stroke="none"/>`,
};

/** How each one is called, in the order in which they are offered. */
export const MARKS: Record<Mark, string> = {
  CITY: 'Ciudad',
  PORT: 'Puerto',
  VILLAGE: 'Pueblo',
  CASTLE: 'Castillo',
  TOWER: 'Torre',
  TEMPLE: 'Templo',
  LIGHTHOUSE: 'Faro',
  INN: 'Posada',
  CAMP: 'Campamento',
  BRIDGE: 'Puente',
  MINE: 'Mina',
  RUINS: 'Ruinas',
  CAVE: 'Cueva',
  WRECK: 'Naufragio',
  FLAG: 'Otra cosa',
  REGION: 'Región',
};

export const SHAPES = (Object.keys(MARKS) as Mark[]).filter((mark) => mark !== 'REGION');

/** As a picture of its own. A region does not have any, because it is only its name. */
export function drawingOf(mark: Mark): string {
  const inside = mark === 'REGION' ? LETTERS : DRAWN[mark];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 108 104" width="432" height="416"><g fill="none" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round">${inside}</g></svg>`;
}

const LETTERS =
  '<path d="M8 80L30 20H38L60 80M18 58H50M4 80H20M46 80H66" stroke-width="7"/><path d="M92 46Q72 40 70 62T92 74V44V80" stroke-width="6"/>';

/** For whoever shows it in a page. */
export const sourceOf = (mark: Mark) => 'data:image/svg+xml,' + encodeURIComponent(drawingOf(mark));
