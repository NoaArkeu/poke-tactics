/**
 * 纯函数，无 I/O。传入 pokedex_base.json 的 units[id]，每个战斗实例独立维护 hp。
 * 示例
 * const a = deriveCombatStats(dex.units['0130']);
 * const b = deriveCombatStats(dex.units['0149']);
 * const result = computeDamage({ attacker: a, defender: b, moveType: 'Water' });
 * b.hp = Math.max(0, b.hp - result.damage);
 */

// 第六世代起的基础相性。按攻击属性列出 2×、0.5×、0× 的防守属性，省略项为 1×。
const chart = {
  normal:   ['一般',   '',                           'rock steel',                                     'ghost'],
  fire:     ['火',     'grass ice bug steel',        'fire water rock dragon',                         ''],
  water:    ['水',     'fire ground rock',           'water grass dragon',                             ''],
  electric: ['电',     'water flying',               'electric grass dragon',                          'ground'],
  grass:    ['草',     'water ground rock',          'fire grass poison flying bug dragon steel',      ''],
  ice:      ['冰',     'grass ground flying dragon', 'fire water ice steel',                           ''],
  fighting: ['格斗',   'normal ice rock dark steel', 'poison flying psychic bug fairy',               'ghost'],
  poison:   ['毒',     'grass fairy',                'poison ground rock ghost',                       'steel'],
  ground:   ['地面',   'fire electric poison rock steel', 'grass bug',                                'flying'],
  flying:   ['飞行',   'grass fighting bug',         'electric rock steel',                            ''],
  psychic:  ['超能力', 'fighting poison',            'psychic steel',                                  'dark'],
  bug:      ['虫',     'grass psychic dark',         'fire fighting poison flying ghost steel fairy',  ''],
  rock:     ['岩石',   'fire ice flying bug',        'fighting ground steel',                          ''],
  ghost:    ['幽灵',   'psychic ghost',              'dark',                                           'normal'],
  dragon:   ['龙',     'dragon',                     'steel',                                          'fairy'],
  dark:     ['恶',     'psychic ghost',              'fighting dark fairy',                            ''],
  steel:    ['钢',     'ice rock fairy',             'fire water electric steel',                      ''],
  fairy:    ['妖精',   'fighting dragon dark',       'fire poison steel',                              '']
};

const aliases = new Map([['普通', 'normal'], ['超能', 'psychic']]);
const rows = new Map();
for (const [name, [zh, strong, weak, immune]] of Object.entries(chart)) {
  aliases.set(zh, name);
  aliases.set(name, name);
  const row = new Map();
  for (const [targets, value] of [[strong, 2], [weak, 0.5], [immune, 0]]) {
    if (targets) for (const target of targets.split(' ')) row.set(target, value);
  }
  rows.set(name, row);
}

function normalize(value) {
  const key = String(value).trim().toLowerCase().replace(/系$/, '');
  const name = aliases.get(key);
  if (!name) throw new RangeError('未知属性 ' + value);
  return name;
}

function typeList(input) {
  const list = Array.isArray(input) ? input : String(input).split(/[/／,，]/);
  if (list.length < 1 || list.length > 2) throw new RangeError('需要一或两个属性');
  return [...new Set(list.map(normalize))];
}

const styles = {
  0:    { label: '免疫', color: '#9ca3af', scale: 0.9 },
  0.25: { label: '抵抗', color: '#cbd5e1', scale: 0.85 },
  0.5:  { label: '抵抗', color: '#cbd5e1', scale: 0.85 },
  1:    { label: '', color: '#ffffff', scale: 1.0 },
  2:    { label: '克制!', color: '#facc15', scale: 1.25 },
  4:    { label: '4×超级克制!', color: '#fb923c', scale: 1.45 }
};

/** 属性名可用中英文，防守方可传数组或如 '火/飞行' 的字符串。 */
export function getTypeMultiplier(attackType, defenderTypes) {
  const row = rows.get(normalize(attackType));
  let multiplier = 1;
  for (const type of typeList(defenderTypes)) multiplier *= row.get(type) ?? 1;
  return { multiplier, ...styles[multiplier] };
}

function positive(value, field) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(field + ' 应为正数');
  return value;
}

/**
 * star、stage 从 1 开始。默认采用图鉴实际进化形态，不自动叠加进化奖励。
 * 每多一星增加 30%，每多一阶增加 15%，与 levelMult 相乘。
 * attackInterval 单位为秒，moveSpeed 单位为像素/秒。
 */
export function deriveCombatStats(speciesData, { star = 1, stage = 1, levelMult = 1 } = {}) {
  const { base_stats: base, types, ability, role } = speciesData;
  if (!Number.isInteger(star) || star < 1 || !Number.isInteger(stage) || stage < 1) {
    throw new RangeError('star 和 stage 应为从 1 开始的整数');
  }
  typeList(types);
  const growth = (1 + 0.30 * (star - 1) + 0.15 * (stage - 1)) * positive(levelMult, 'levelMult');
  const scaled = value => Math.max(1, Math.round(value * growth));
  const read = key => positive(base[key], key);
  const maxHp = scaled(100 + 4 * read('hp'));
  const spe = scaled(read('speed'));
  // 显式战斗定位优先，其余物种按两项原始攻击种族值判定。
  const physical = role?.includes('物攻') || (!role?.includes('特攻') && base.attack >= base.sp_attack);
  return {
    types: Array.isArray(types) ? [...types] : types,
    ability: typeof ability === 'object' ? ability?.name : ability,
    maxHp, hp: maxHp, atk: scaled(read('attack')), def: scaled(read('defense')),
    spa: scaled(read('sp_attack')), spd: scaled(read('sp_defense')), spe,
    attackInterval: 120 / (80 + spe), moveSpeed: 80 + spe,
    primaryCategory: physical ? 'physical' : 'special'
  };
}

function trait(unit) {
  const ability = unit.ability?.name ?? unit.ability ?? '';
  return String(ability).trim().toLowerCase().replace(/[ _-]/g, '');
}

function weatherFactor(weather, type) {
  const key = String(weather).trim().toLowerCase();
  if (key === 'rain' || key === '雨天') return type === 'water' ? 1.35 : type === 'fire' ? 0.65 : 1;
  if (key === 'sun' || key === '晴天') return type === 'fire' ? 1.35 : type === 'water' ? 0.65 : 1;
  return 1;
}

/**
 * 对手自带威吓时默认生效。原型可用 attacker.intimidated 显式传入光环判定，
 * 或用 defender.intimidate 覆盖对手特性。多个来源不叠加。
 * 满血检查使用 defender.currentHp 或 defender.hp（绝对值）。
 * 基础伤害为威力乘攻防比，只在最后四舍五入。视觉倍率仅表示属性相性。
 */
export function computeDamage({
  attacker, defender, moveType, category = attacker.primaryCategory,
  basePower = 60, weather = null, isCrit = false
}) {
  if (category !== 'physical' && category !== 'special') throw new RangeError('未知伤害类别 ' + category);
  if (!Number.isFinite(basePower) || basePower < 0) throw new RangeError('basePower 不能为负或非有限值');
  const type = normalize(moveType);
  const visual = getTypeMultiplier(type, defender.types);
  const isStab = typeList(attacker.types).includes(type);
  const physical = category === 'physical';
  const attack = positive(physical ? attacker.atk : attacker.spa, physical ? 'atk' : 'spa');
  const defense = positive(physical ? defender.def : defender.spd, physical ? 'def' : 'spd');
  const ability = trait(defender);
  const intimidated = attacker.intimidated ?? defender.intimidate ?? (ability === '威吓' || ability === 'intimidate');
  const multiscale = defender.multiscale ?? (ability === '多重鳞片' || ability === 'multiscale');
  const full = defender.maxHp > 0 && (defender.currentHp ?? defender.hp) === defender.maxHp;
  const raw = basePower * attack / defense * visual.multiplier
    * (physical && intimidated ? 0.7 : 1) * (isStab ? 1.25 : 1)
    * weatherFactor(weather, type) * (multiscale && full ? 0.5 : 1) * (isCrit ? 1.5 : 1);
  const damage = visual.multiplier === 0 || basePower === 0 ? 0 : Math.max(1, Math.round(raw));
  return { damage, ...visual, isCrit: Boolean(isCrit), isStab };
}
