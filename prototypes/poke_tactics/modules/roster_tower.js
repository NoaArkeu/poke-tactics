import { deriveCombatStats } from '../../../shared/poke_kit/battle_rules.js';

const axes = ['hp', 'attack', 'defense', 'sp_attack', 'sp_defense', 'speed'];
const thresholds = [450, 500, 530, 570];
const baseItemNames = ['剩饭', '讲究头带', '讲究眼镜', '生命宝珠', '突击背心', '气势披带'];
const abilityTags = new Map([
  ['降雨', 'rain_aura'], ['日照', 'sun_aura'], ['扬沙', 'sand_aura'],
  ['降雪', 'snow_aura'], ['青草制造者', 'grassy_aura'], ['威吓', 'intimidate'],
  ['再生力', 'regenerator'], ['多重鳞片', 'multiscale'], ['画皮', 'disguise'],
  ['顺风', 'tailwind'], ['蘑菇孢子', 'spore_cc']
]);

let defaultEvoData = null;
export function setTowerEvoData(evo) {
  defaultEvoData = evo || null;
}

const resolveEvo = evo => evo ?? defaultEvoData ?? {};
const clampMult = (v, lo = 0.75, hi = 1.35) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 1;

function idOf(value) {
  const raw = typeof value === 'object' ? value?.dex_id ?? value?.id : value;
  if (!/^\d{1,4}$/.test(String(raw))) throw new TypeError('无效的图鉴编号 ' + raw);
  return String(raw).padStart(4, '0');
}

function validateFloor(floor) {
  if (!Number.isSafeInteger(floor) || floor < 1) throw new RangeError('楼层必须是正整数');
}

function randomStream(seed, domain) {
  let x = 2166136261;
  for (const c of String(seed) + '/' + domain) {
    x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  }
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), x | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeUnit(entry, levelMult = 1, evoData = null) {
  const evo = resolveEvo(evoData);
  const id = idOf(entry);
  const rawBase = entry.raw_base_stats ?? entry.base_stats;
  const bst = axes.reduce((sum, axis) => sum + rawBase[axis], 0);
  const cost = 1 + thresholds.filter(min => bst >= min).length;
  const tuning = evo?.speciesTuning?.[id] ?? null;
  const tunedBase = {
    hp: Math.max(20, Math.round(rawBase.hp * clampMult(tuning?.hpMult ?? 1))),
    attack: Math.max(10, Math.round(rawBase.attack * clampMult(tuning?.atkMult ?? 1))),
    defense: Math.max(10, Math.round(rawBase.defense * clampMult(tuning?.defMult ?? 1))),
    sp_attack: Math.max(10, Math.round(rawBase.sp_attack * clampMult(tuning?.spaMult ?? 1))),
    sp_defense: Math.max(10, Math.round(rawBase.sp_defense * clampMult(tuning?.spdMult ?? 1))),
    speed: Math.max(15, Math.round(rawBase.speed * clampMult(tuning?.speMult ?? 1)))
  };
  const tags = new Set(entry.tags ?? []);
  const ability = entry.ability?.name ?? entry.ability;
  if (abilityTags.has(ability)) tags.add(abilityTags.get(ability));
  const passive = evo?.speciesPassives?.[id] ?? entry.passive ?? null;
  if (passive?.effect) tags.add('passive_' + passive.effect);
  const species = {
    id, dex_id: id, name_zh: entry.name_zh, types: [...entry.types],
    role: entry.role, base_stats: tunedBase, raw_base_stats: { ...rawBase }, tags: [...tags],
    ability: typeof entry.ability === 'string' ? entry.ability : { ...entry.ability },
    passive: passive ? { ...passive, params: passive.params ? { ...passive.params } : {} } : null,
    tuning: tuning ? { ...tuning } : null,
    range: entry.range, move_speed: entry.move_speed, collision_radius: entry.collision_radius,
    ultimate: entry.ultimate, ultimate_type: entry.ultimate_type ?? entry.types[0]
  };
  const stats = deriveCombatStats(species, { levelMult });
  const category = stats.primaryCategory;
  return { ...species, bst, cost, levelMult, stats, category,
    attackLabel: category === 'physical' ? '物攻' : '特攻' };
}

export function buildTacticsPool(pokedex, evoData = null) {
  const all = [], byId = {}, byCost = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const byTag = Object.create(null);
  const source = pokedex.units ?? pokedex;
  for (const entry of Object.values(source)) {
    const unit = makeUnit(entry, 1, evoData);
    if (byId[unit.id]) throw new RangeError('重复的图鉴编号 ' + unit.id);
    byId[unit.id] = unit;
    all.push(unit);
  }
  all.sort((a, b) => Number(a.id) - Number(b.id));
  for (const unit of all) {
    byCost[unit.cost].push(unit);
    for (const tag of unit.tags) (byTag[tag] ??= []).push(unit);
  }
  return { all, byId, byCost, byTag };
}

export function getStarterPresets(pokedex, seed = pokedex.seed ?? 0, evoData = null) {
  const { all, byId } = buildTacticsPool(pokedex, evoData);
  const blind = shuffle(all, randomStream(seed, 'blind')).slice(0, 3).map(u => u.id);
  return [
    ['balanced', '御三家均衡队', ['0003', '0006', '0009']],
    ['rain', '雨天快攻队', ['0279', '0658', '0135']],
    ['sun', '晴天/威吓强攻队', ['0038', '0059', '0254']],
    ['blind', '随机全图鉴盲盒队', blind]
  ].map(([key, name, ids]) => ({
    key, name, team: ids.map(id => {
      if (!byId[id]) throw new RangeError('开局预设缺少物种 ' + id);
      return makeUnit(byId[id], 1, evoData);
    })
  }));
}

const hasType = (...types) => u => u.types.some(t => types.includes(t));
const elites = [
  { name: '沙暴重装队', leader: u => u.tags.includes('sand_aura'),
    partner: hasType('岩石', '钢', '地面') },
  { name: '雪天强攻队', leader: u => u.tags.includes('snow_aura'),
    partner: hasType('冰') },
  { name: '悖谬极速队', leader: u => ['古代活性', '夸克充能'].includes(u.stats.ability),
    partner: u => u.stats.spe >= 110 }
];

const budgets = [[1, 1, 2], [1, 2, 2, 3], [2, 2, 3, 3, 4], [2, 3, 3, 4, 4, 5]];
function targetCosts(floor) {
  if (floor <= 4) return budgets[floor - 1];
  const upgrades = Math.min(6, Math.floor((floor - 5) / 2) + 1);
  return Array.from({ length: 6 }, (_, i) => i < upgrades ? 5 : 4);
}

export function pickFloorAffix(floor, seed, evoData = null) {
  if (floor < 5) return null;
  const evo = resolveEvo(evoData);
  const entries = Object.entries(evo?.floorAffixes ?? {})
    .filter(([, v]) => v && v.enabled !== false && (v.minFloor ?? 5) <= floor);
  if (!entries.length) return null;
  const rng = randomStream(seed, 'affix/' + floor);
  const totalWeight = entries.reduce((s, [, v]) => s + Math.max(0.1, Number(v.weight ?? 1)), 0);
  let pick = rng() * totalWeight;
  for (const [id, spec] of entries) {
    pick -= Math.max(0.1, Number(spec.weight ?? 1));
    if (pick <= 0) return { id, ...spec };
  }
  const [id, spec] = entries[0];
  return { id, ...spec };
}

export function generateTowerFloor(floor, pokedex, excludeIds = [], seed = pokedex.seed ?? 0, evoData = null) {
  validateFloor(floor);
  const isEndless = floor >= 5;
  const isBoss = floor % 5 === 0;
  const levelMult = isEndless ? 1 + (floor - 4) * 0.14 : 1;
  const excluded = new Set(Array.from(excludeIds, idOf));
  const pool = buildTacticsPool(pokedex, evoData).all.filter(u => !excluded.has(u.id));
  const costs = targetCosts(floor);
  if (pool.length < costs.length) throw new RangeError('排除指定物种后无法组成完整敌队');
  const available = shuffle(pool, randomStream(seed, 'floor/' + floor));
  let elite;
  if (isBoss) {
    const start = (floor / 5 - 1) % elites.length;
    for (let offset = 0; offset < elites.length; offset++) {
      const candidate = elites[(start + offset) % elites.length];
      if (available.some(candidate.leader)) { elite = candidate; break; }
    }
    elite ??= { name: '精英突击队', leader: () => true, partner: u => u.cost >= 4 };
  }
  const enemies = costs.map((cost, slot) => {
    const preferred = elite && (slot === 0 ? elite.leader : elite.partner);
    const score = u => Math.abs(u.cost - cost) + (preferred && !preferred(u) ? 6 : 0);
    let best = 0;
    for (let i = 1; i < available.length; i++) {
      if (score(available[i]) < score(available[best])) best = i;
    }
    return makeUnit(available.splice(best, 1)[0], levelMult, evoData);
  });
  const affix = pickFloorAffix(floor, seed, evoData);
  return { floor, isEndless, isBoss, theme: elite?.name ?? null, levelMult, enemies,
    totalCost: enemies.reduce((sum, u) => sum + u.cost, 0), affix };
}

export function rollVictoryRewards(defeatedEnemies, playerRoster, floor, seed = 0, evoData = null) {
  validateFloor(floor);
  const evo = resolveEvo(evoData);
  const owned = new Set(playerRoster.map(idOf));
  const recruits = [];
  for (const enemy of defeatedEnemies) {
    const id = idOf(enemy);
    if (owned.has(id)) continue;
    recruits.push(makeUnit(enemy, 1, evoData));
    owned.add(id);
  }
  const extraNames = Object.values(evo?.extraItems ?? {})
    .filter(x => x && x.enabled !== false && x.name && !baseItemNames.includes(x.name))
    .map(x => x.name);
  const poolNames = [...baseItemNames, ...extraNames];
  const battleKey = defeatedEnemies.map(idOf).sort().join('-');
  const items = shuffle(poolNames, randomStream(seed, 'loot/' + floor + '/' + battleKey)).slice(0, 3);
  return { recruits, items, requiresReplacement: playerRoster.length >= 6 };
}
