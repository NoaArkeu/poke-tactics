import { computeDamage, getTypeMultiplier } from '../../../shared/poke_kit/battle_rules.js';

/**
 * Seed A 单位按秒推进。开战前每只调用 initCombatUnit 一次，每帧各调用 tickCombatSkills 一次。
 * 支持 evo_data.json 外置特性 (speciesPassives)、无尽场地词缀 (affix) 与扩展携带道具 (itemData)。
 */
const EPS = 1e-8;
const RANGE = { intimidate: 142, weather: 195, wind: 218, spore: 110, splash: 117, ruin: 155 };
const WEATHERS = ['rain', 'sun', 'sand', 'snow'];
const clip = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sheet = u => u.stats ?? u;
const species = u => u.data?.stats ?? u.speciesData ?? u.species ?? {};
const speedStat = u => u.spe ?? sheet(u).spe ?? species(u).base_stats?.speed ?? 0;
const id = u => u.id ?? u.dex_id ?? species(u).dex_id;
const key = u => u.index ?? u.uid ?? id(u);
const hp = u => u.life ?? u.hp;
const maxHp = u => u.max ?? u.maxHp ?? sheet(u).maxHp;
const alive = u => u != null && hp(u) > 0;
const pos = u => ({ x: u.x ?? 0, y: u.y ?? 0 });
const distance = (a, b) => Math.hypot((a.x ?? 0) - (b.x ?? 0), (a.y ?? 0) - (b.y ?? 0));
const list = units => [...new Set(units)].filter(alive);
function types(u) {
  const t = u.types ?? sheet(u).types ?? species(u).types;
  return Array.isArray(t) ? t : String(t).split(/[/／,，]/);
}
const basicType = u => u.moveType ?? u.element ?? types(u)[0];
const ultType = u => u.ultimateType ?? u.ultimate_type ?? species(u).ultimate_type ?? basicType(u);
const passiveInfo = u => u.passive ?? species(u).passive ?? null;
const passiveEffect = u => passiveInfo(u)?.effect ?? passiveInfo(u)?.id ?? null;
const passiveParams = u => passiveInfo(u)?.params ?? {};
const hasPassive = (u, ...effects) => effects.includes(passiveEffect(u));
const category = u => u.category ?? u.primaryCategory ?? sheet(u).primaryCategory ??
  (sheet(u).atk >= sheet(u).spa ? 'physical' : 'special');
const tagged = (u, t) => [u.tags, sheet(u).tags, species(u).tags].some(a => a?.has?.(t) || a?.includes?.(t));
function trait(u, tag, name) {
  const a = u.ability ?? sheet(u).ability ?? species(u).ability;
  return tagged(u, tag) || u[tag] === true || (a?.name ?? a) === name;
}
function underIntimidate(u, foes) {
  return category(u) === 'physical' && foes.some(f =>
    (trait(f, 'intimidate', '威吓') || f.intimidates) && distance(u, f) <= RANGE.intimidate);
}
const active = (u, k) => (u.statusEffects?.[k] ?? 0) > EPS;
const visible = u => alive(u) && !active(u, 'hidden');
const ready = u => visible(u) && !active(u, 'sleep');
const regenerates = u => trait(u, 'regenerator', '再生力');
const weatherSource = u => u.weatherSource || WEATHERS.find(w => tagged(u, w + '_aura'));
function weatherAt(u, units) {
  let best = Infinity, weather = u.weather ?? null;
  for (const a of units) {
    const w = weatherSource(a), d = distance(u, a);
    if (w && d <= RANGE.weather && d < best) { best = d; weather = w; }
  }
  return weather;
}
function setHp(u, value) {
  const amount = Math.max(0, Math.min(maxHp(u), value));
  if (u.life != null) {
    u.life = amount;
    u.hp = amount / maxHp(u);
  } else u.hp = amount;
}
function heal(u, value) {
  if (!alive(u) || !Number.isFinite(value) || value <= 0) return 0;
  const before = hp(u);
  setHp(u, before + value);
  return hp(u) - before;
}
function emit(out, type, a, b, fields) {
  const e = { type, actor: id(a), target: id(b), from: key(a), to: key(b), ...pos(b), ...fields };
  out.push(e);
  return e;
}
function emitPassive(out, owner, target, label, fields = {}) {
  owner.passiveTriggers = (owner.passiveTriggers || 0) + 1;
  return emit(out, 'passive', owner, target ?? owner, { skill: label, text: label, ...fields });
}
function trickRoomScale(u) {
  const tr = u.affix?.mods?.trickRoom;
  if (!tr) return 1;
  const cfg = tr === true ? {} : tr;
  const pivot = cfg.pivotSpeed ?? 95;
  const minScale = cfg.minScale ?? 0.78;
  const maxBoost = cfg.maxBoost ?? 1.45;
  return clip(pivot / Math.max(30, speedStat(u)), minScale, maxBoost);
}
function syncTempo(u) {
  const tr = trickRoomScale(u);
  const affixTempo = Number(u.affix?.mods?.tempoMult ?? 1);
  let pTempo = 1;
  const eff = passiveEffect(u);
  const p = passiveParams(u);
  if (eff === 'speed_boost') pTempo *= 1 + Math.min(p.maxStacks ?? 5, u.speedBoostStacks || 0) * (p.perStack ?? 0.08);
  else if (eff === 'chlorophyll' && u.weather === 'sun') pTempo *= 1 + (p.boost ?? 0.30);
  else if (eff === 'sand_rush' && u.weather === 'sand') pTempo *= 1 + (p.boost ?? 0.28);
  else if (eff === 'swift_swim' && u.weather === 'rain') pTempo *= 1 + (p.boost ?? 0.28);
  else if ((eff === 'protosynthesis' || eff === 'quark_drive') && (u.weather === 'sun' || u.energy >= 50)) pTempo *= 1 + (p.tempo ?? 0.15);
  else if (eff === 'unburden' && (u.item == null || u.usedSash || u.wpTriggered)) pTempo *= 1 + (p.boost ?? 0.20);

  let iTempo = 1;
  if (u.itemEffect === 'weakness_policy' && u.wpTriggered) iTempo *= Number(u.itemData?.params?.tempoBoost ?? 1.15);
  else if (u.itemEffect === 'choice_scarf') iTempo *= Number(u.itemData?.params?.tempoBoost ?? 1.25);

  const tempo = ready(u) ? (u.sunTempo ?? 1) * tr * affixTempo * pTempo * iTempo *
    (active(u, 'slow') ? 0.6 : 1) * (active(u, 'tailwind') ? 1.25 : 1) : 0;
  u.tempo = u.moveSpeedMult = u.attackSpeedMult = tempo;
  u.moveSpeed = u.baseMoveSpeed * tempo;
  u.attackInterval = tempo ? u.baseAttackInterval / tempo : Infinity;
  u.skillRate = tr * Number(u.affix?.mods?.skillCooldownRate ?? 1) *
    (eff === 'prankster' ? 1.2 : 1) * (u.itemEffect === 'choice_scarf' ? 1.15 : 1);
  u.damageMult = active(u, 'slow') ? 0.8 : 1;
  u.damageTakenMult = active(u, 'shield') ? 0.65 : 1;
  u.untargetable = active(u, 'hidden');
}
function apply(u, k, seconds, source = null, out = null, reflected = false) {
  if (!alive(u) || !seconds || seconds <= 0) return false;
  if (k === 'sleep' || k === 'slow') {
    if (hasPassive(u, 'good_as_gold')) {
      if (out) emitPassive(out, u, u, passiveInfo(u).name || '黄金之躯');
      return false;
    }
    if (hasPassive(u, 'magic_bounce')) {
      if (out) emitPassive(out, u, u, passiveInfo(u).name || '魔法镜');
      if (source && !reflected && alive(source)) apply(source, 'slow', 2, u, out, true);
      return false;
    }
    if (k === 'sleep' && hasPassive(u, 'inner_focus')) {
      if (out) emitPassive(out, u, u, passiveInfo(u).name || '精神力');
      return false;
    }
    if (hasPassive(u, 'natural_cure', 'shed_skin')) seconds *= 0.5;
    if (!reflected && k === 'slow' && source && alive(source) && hasPassive(u, 'synchronize')) {
      apply(source, 'slow', 2, u, out, true);
      if (out) emitPassive(out, u, source, passiveInfo(u).name || '同步');
    }
  }
  if (source && hasPassive(source, 'serene_grace')) seconds *= 1.35;
  u.statusEffects[k] = Math.max(u.statusEffects[k] || 0, seconds);
  syncTempo(u);
  return true;
}
export function initCombatUnit(unit) {
  const u = unit, spe = speedStat(u);
  if (!(maxHp(u) > 0)) throw new RangeError('需要正数 maxHp 或 max');
  if (u.life == null && u.max != null) u.life = u.max;
  setHp(u, hp(u) ?? sheet(u).hp ?? maxHp(u));
  u.energy = Math.min(100, Math.max(0, u.energy ?? 0));
  const cdMult = clip(Number(u.tuning?.skillCdMult ?? 1), 0.7, 1.35);
  u.skillCdMax = 6 * (100 / (70 + spe * 0.45)) * cdMult;
  u.skillCd = (u.initialSkillCd ?? 1.5 + Math.random() * 1.5) * (hasPassive(u, 'prankster') ? 0.45 : 1);
  u.attackCd = 0;
  u.disguiseReady = trait(u, 'disguise', '画皮');
  u.sturdyReady = hasPassive(u, 'sturdy');
  u.flashFireBoost = false;
  u.sapSipperBoost = false;
  u.thermalBoost = false;
  u.ambushReady = hasPassive(u, 'illusion');
  u.speedBoostStacks = 0;
  u.hitCounter = 0;
  u.attackCount = 0;
  u.wpTriggered = false;
  u.passiveTriggers = 0;
  u.affixTriggers = 0;
  u.itemTriggers = 0;
  u.fallenAllies = u.fallenAllies ?? 0;
  u.statusEffects = { sleep: 0, slow: 0, leechSeed: null, tailwind: 0, shield: 0, hidden: 0 };
  u.baseMoveSpeed = u.baseMoveSpeed ?? sheet(u).moveSpeed ?? u.speed ?? 80 + spe;
  u.baseAttackInterval = u.baseAttackInterval ?? sheet(u).attackInterval ?? u.interval ?? 120 / (80 + spe);
  u.combatRemaining = 0;
  if (u.ambushReady) u.statusEffects.hidden = 1.2;
  syncTempo(u);
  return u;
}

function hurt(a, v, raw, out, fields) {
  const before = hp(v), blocked = !fields.isReflect && raw > 0 && v.disguiseReady;
  if (blocked) {
    v.disguiseReady = false;
    emit(out, 'disguise', a, v, { text: '画皮', color: '#e9d5ff', scale: 1.2 });
  }
  const moldBreaker = !fields.isReflect && hasPassive(a, 'mold_breaker');
  const sturdy = !blocked && !fields.isReflect && !moldBreaker && v.sturdyReady &&
    before >= maxHp(v) * 0.5 && raw >= before;
  if (sturdy) {
    v.sturdyReady = false;
    apply(v, 'shield', 2.5, v, out);
    emitPassive(out, v, v, passiveInfo(v).name || '结实');
  }
  const sash = !blocked && !sturdy && !fields.isReflect && v.sash && !v.usedSash && raw >= before;
  if (sash) {
    v.usedSash = true;
    emit(out, 'sash', a, v, { text: '气势披带' });
  }
  const focusBand = !blocked && !sturdy && !sash && !fields.isReflect && v.itemEffect === 'focus_band' &&
    raw >= before && ((v.hitCounter || 0) % 5 === 0);
  const keepOne = sturdy || sash || focusBand;
  const amount = blocked ? 0 : Math.min(Math.max(0, before - (keepOne ? 1 : 0)), raw);
  setHp(v, before - amount);
  a.combatRemaining = v.combatRemaining = 2;
  const text = blocked ? '画皮' : [fields.label, amount ? '−' + Math.ceil(amount) : ''].filter(Boolean).join(' ');
  return emit(out, 'damage', a, v, {
    ...fields, rawDamage: raw, damage: amount, amount, before, after: hp(v),
    disguise: !!blocked, sash, sturdy, text
  });
}

function advance(u, dt, out) {
  const s = u.statusEffects;
  let left = dt;
  while (left > EPS && alive(u)) {
    const seed = s.leechSeed;
    let step = Math.min(left, seed?.next ?? Infinity);
    for (const k of ['sleep', 'slow', 'tailwind', 'shield', 'hidden']) {
      if (s[k] > EPS) step = Math.min(step, s[k]);
    }
    u.attackCd = Math.max(0, u.attackCd - step * u.tempo);
    u.skillCd = Math.max(0, u.skillCd - step * (u.skillRate || 1));
    const free = u.inCombat === true ? 0 : u.inCombat === false ? step : Math.max(0, step - u.combatRemaining);
    u.combatRemaining = Math.max(0, u.combatRemaining - step);
    if (free && regenerates(u) && hp(u) < maxHp(u)) {
      const amount = heal(u, free * 0.18 * maxHp(u));
      if (amount) emit(out, 'heal', u, u, { skill: '再生力', amount });
    }
    const affixHeal = Number(u.affix?.mods?.healPerSecRatio ?? 0);
    if (affixHeal > 0 && hp(u) < maxHp(u)) {
      heal(u, step * affixHeal * maxHp(u));
    }
    if (u.itemEffect === 'black_sludge') {
      if (types(u).includes('毒')) heal(u, step * 0.022 * maxHp(u));
      else if (!hasPassive(u, 'magic_guard')) setHp(u, Math.max(1, hp(u) - step * 0.01 * maxHp(u)));
    }
    for (const k of ['sleep', 'slow', 'tailwind', 'shield', 'hidden']) s[k] = Math.max(0, s[k] - step);
    if (seed) {
      seed.remaining -= step;
      seed.next -= step;
      if (seed.next <= EPS && alive(seed.source)) {
        if (!hasPassive(u, 'magic_guard')) {
          const hit = hurt(seed.source, u, maxHp(u) * 0.04, out, {
            skill: '寄生种子', color: '#a3e635', scale: 1, label: '', dot: true, isReflect: true
          });
          const amount = heal(seed.source, hit.damage);
          if (amount) emit(out, 'heal', seed.source, seed.source, { skill: '寄生种子', amount });
        }
        seed.next = 1;
      }
      if (seed.remaining <= EPS || !alive(seed.source)) s.leechSeed = null;
    }
    left -= step;
    syncTempo(u);
  }
}

function resolveHit(a, v, moveType, power, weather, intimidated, out, info) {
  const moldBreaker = hasPassive(a, 'mold_breaker');
  const effA = passiveEffect(a);
  const effV = passiveEffect(v);
  const pA = passiveParams(a);
  const pV = passiveParams(v);

  let actualType = moveType;
  let adjustedPower = power * clip(Number(a.tuning?.powerMult ?? 1), 0.75, 1.35);

  if (effA === 'pixilate' && actualType === '一般') {
    actualType = '妖精';
    adjustedPower *= 1.2;
  }

  const absorbMap = {
    flash_fire: '火',
    water_absorb: '水',
    volt_absorb: '电',
    sap_sipper: '草'
  };
  if (absorbMap[effV] === actualType) {
    const healAmt = heal(v, maxHp(v) * (pV.healRatio ?? 0.15));
    if (effV === 'flash_fire') v.flashFireBoost = true;
    if (effV === 'sap_sipper') v.sapSipperBoost = true;
    if (healAmt > 0) emit(out, 'heal', v, v, { skill: passiveInfo(v).name, amount: healAmt });
    emitPassive(out, v, v, passiveInfo(v).name);
    return emit(out, 'damage', a, v, {
      ...info, rawDamage: 0, damage: 0, amount: 0, before: hp(v), after: hp(v),
      multiplier: 0, isCrit: false, isStab: false, label: '免疫', color: '#9ca3af', scale: 0.9,
      absorbed: true, moveType: actualType, text: passiveInfo(v).name + ' 吸收'
    });
  }
  if (effV === 'levitate' && actualType === '地面' && !moldBreaker && !v.affix?.mods?.groundHitsFlying) {
    emitPassive(out, v, v, passiveInfo(v).name || '飘浮');
    return emit(out, 'damage', a, v, {
      ...info, rawDamage: 0, damage: 0, amount: 0, before: hp(v), after: hp(v),
      multiplier: 0, isCrit: false, isStab: false, label: '免疫', color: '#9ca3af', scale: 0.9,
      levitated: true, moveType: actualType, text: '飘浮 0×'
    });
  }

  let effIntimidated = intimidated;
  if (effA === 'defiant' && effIntimidated) {
    effIntimidated = false;
    adjustedPower *= 1.25;
    emitPassive(out, a, v, passiveInfo(a).name || '不服输');
  } else if (hasPassive(a, 'inner_focus', 'clear_body', 'mirror_armor')) {
    effIntimidated = false;
  }

  if (effA === 'technician' && (info.basePower <= 25 || info.skill === '突袭' || info.skill === '能量弹')) {
    adjustedPower *= pA.mult ?? 1.25;
  }
  if ((effA === 'overgrow' && actualType === '草') ||
      (effA === 'blaze' && actualType === '火') ||
      (effA === 'torrent' && actualType === '水')) {
    if (hp(a) / maxHp(a) < 0.45) adjustedPower *= 1.3;
  }
  if (effA === 'solar_power' && weather === 'sun' && category(a) === 'special') adjustedPower *= 1.3;
  if (a.flashFireBoost && actualType === '火') adjustedPower *= 1.25;
  if (a.sapSipperBoost) adjustedPower *= 1.15;
  if (a.thermalBoost) adjustedPower *= 1.2;
  if (effA === 'sheer_force' || effA === 'iron_fist' || effA === 'skill_link' || effA === 'libero' || effA === 'adaptability') {
    adjustedPower *= pA.mult ?? 1.2;
  }
  if (effA === 'guts' && (active(a, 'slow') || a.statusEffects?.leechSeed || hp(a) / maxHp(a) < 0.7)) adjustedPower *= 1.25;
  if (effA === 'supreme_overlord' && (a.fallenAllies || 0) > 0) adjustedPower *= 1 + Math.min(0.4, a.fallenAllies * 0.1);
  if ((effA === 'protosynthesis' || effA === 'quark_drive') && (weather === 'sun' || a.energy >= 50)) adjustedPower *= 1.18;
  if (a.ambushReady) {
    adjustedPower *= 1.3;
    a.ambushReady = false;
  }
  if (effA === 'stance_change' && (hp(a) / maxHp(a) < 0.55 || info.isUlt)) adjustedPower *= 1.22;
  if (effA === 'rock_head' && a.melee) adjustedPower *= 1.12;
  if (effA === 'no_guard') adjustedPower *= 1.15;
  if (effA === 'magnet_pull' && types(v).includes('钢')) adjustedPower *= 1.18;

  if (a.itemEffect === 'weakness_policy' && a.wpTriggered) {
    adjustedPower *= Number(a.itemData?.params?.damageBoost ?? 1.35);
  }

  if (!moldBreaker && effV === 'thick_fat' && (actualType === '火' || actualType === '冰')) adjustedPower *= 0.65;
  if (!moldBreaker && effV === 'bulletproof' && !a.melee) adjustedPower *= 0.65;
  if (effV === 'stance_change' && hp(v) / maxHp(v) >= 0.55) adjustedPower *= 0.82;
  if (effV === 'no_guard') adjustedPower *= 1.10;
  if (effV === 'thermal_exchange' && actualType === '火') {
    v.thermalBoost = true;
    emitPassive(out, v, v, passiveInfo(v).name || '热交换');
  }

  const mods = a.affix?.mods ?? v.affix?.mods ?? {};
  if (mods.damageMult) adjustedPower *= Number(mods.damageMult);
  if (category(a) === 'physical' && mods.physicalDamageMult) adjustedPower *= Number(mods.physicalDamageMult);
  if (category(a) === 'special' && mods.specialDamageMult) adjustedPower *= Number(mods.specialDamageMult);
  if (a.melee && mods.meleeDamageMult) adjustedPower *= Number(mods.meleeDamageMult);
  if (!a.melee && mods.rangedDamageMult) adjustedPower *= Number(mods.rangedDamageMult);

  let def = sheet(v).def * (v.weather === 'snow' && types(v).includes('冰') ? 1.5 : 1);
  let spd = sheet(v).spd * (v.weather === 'sand' && types(v).includes('岩石') ? 1.5 : 1);
  if (v.ruinedDef) { def *= 0.82; spd *= 0.90; }
  if (hasPassive(a, 'sniper', 'infiltrator')) { def *= 0.85; spd *= 0.85; }

  const vestFactor = (v.vest && category(a) === 'special') ? (hasPassive(a, 'infiltrator') ? 0.8 : 0.65) : 1;
  const effectivePower = adjustedPower * a.damageMult * v.damageTakenMult *
    vestFactor * (a.terrain && actualType === '草' ? 1.3 : 1);

  const isCrit = (effA === 'super_luck' && ((a.attackCount || 0) % 4 === 0)) ||
    (mods.critChanceBonus && ((a.attackCount || 0) % Math.max(2, Math.round(1 / mods.critChanceBonus)) === 0));

  const result = computeDamage({
    attacker: { ...sheet(a), types: types(a), intimidated: effIntimidated },
    defender: {
      ...sheet(v), def, spd, types: types(v), maxHp: maxHp(v), currentHp: hp(v),
      multiscale: !moldBreaker && trait(v, 'multiscale', '多重鳞片')
    },
    moveType: actualType, category: category(a), weather, basePower: effectivePower, isCrit
  });

  let finalDamage = result.damage;
  if (finalDamage > 0 && a.itemEffect === 'expert_belt' && result.multiplier >= 2) {
    finalDamage = Math.round(finalDamage * Number(a.itemData?.params?.boost ?? 1.22));
  }
  if (finalDamage > 0 && result.multiplier >= 2 && mods.superEffectiveMult) {
    finalDamage = Math.round(finalDamage * Number(mods.superEffectiveMult));
    a.affixTriggers = (a.affixTriggers || 0) + 1;
  } else if (finalDamage > 0 && result.multiplier > 0 && result.multiplier < 1 && mods.resistMult) {
    finalDamage = Math.max(1, Math.round(finalDamage * Number(mods.resistMult)));
    a.affixTriggers = (a.affixTriggers || 0) + 1;
  }

  const dmgEvent = hurt(a, v, finalDamage, out, {
    ...result, ...info, effectivePower, def, spd, moveType: actualType,
    category: category(a), weather, intimidated: effIntimidated
  });

  if (dmgEvent.amount > 0 && !info.isReflect) {
    v.hitCounter = (v.hitCounter || 0) + 1;
    if (effV === 'pressure') a.energy = Math.max(0, a.energy - 4);
    if (a.itemEffect === 'shell_bell' && alive(a)) {
      const h = heal(a, dmgEvent.amount * Number(a.itemData?.params?.healRatio ?? 0.15));
      if (h > 0) emit(out, 'heal', a, a, { skill: '贝壳之铃', amount: h });
    }
    if (v.itemEffect === 'weakness_policy' && !v.wpTriggered && result.multiplier >= 2 && alive(v)) {
      v.wpTriggered = true;
      v.itemTriggers = (v.itemTriggers || 0) + 1;
      syncTempo(v);
      emit(out, 'item', v, v, { skill: v.itemData?.name || '弱点保险', text: '弱点保险' });
    }
    if (a.melee && alive(a) && (effV === 'rough_skin' || effV === 'iron_barbs')) {
      const refl = Math.max(6, Math.round(dmgEvent.amount * (pV.reflect ?? 0.15)));
      hurt(v, a, refl, out, {
        skill: passiveInfo(v).name, label: '', color: '#fda4af', scale: 0.9,
        multiplier: 1, isCrit: false, isStab: false, isReflect: true
      });
      emitPassive(out, v, a, passiveInfo(v).name);
    }
    if (a.melee && alive(a) && v.itemEffect === 'rocky_helmet') {
      const refl = Math.max(v.itemData?.params?.minDamage ?? 8, Math.round(dmgEvent.amount * (v.itemData?.params?.reflect ?? 0.18)));
      v.itemTriggers = (v.itemTriggers || 0) + 1;
      hurt(v, a, refl, out, {
        skill: '凸凸头盔', label: '', color: '#fdba74', scale: 0.9,
        multiplier: 1, isCrit: false, isStab: false, isReflect: true
      });
      emit(out, 'item', v, a, { skill: '凸凸头盔', text: '凸凸头盔' });
    }
    if (alive(a) && (v.hitCounter % 2 === 0)) {
      if (effV === 'static' || effV === 'flame_body') {
        apply(a, 'slow', 1.8, v, out);
        emitPassive(out, v, a, passiveInfo(v).name);
      } else if (effV === 'cursed_body') {
        a.attackCd += 0.45;
        emitPassive(out, v, a, passiveInfo(v).name || '诅咒之躯');
      }
    }
  }
  return dmgEvent;
}

/** isUlt 为显式释放指令，传 null/undefined 时由能量决定。返回主目标伤害事件。 */
export function executeAttackOrUlt(unit, target, allies, enemies, isUlt, eventsOut = []) {
  const a = unit;
  if (!ready(a) || !visible(target) || a === target) return null;
  const big = isUlt ?? (a.energy >= 100);
  if (big && a.energy < 100) return null;
  a.attackCount = (a.attackCount || 0) + 1;
  const moveType = big ? ultType(a) : basicType(a);
  const skill = big ? a.ultimate ?? species(a).ultimate ?? '招牌大招' : '平A';
  const foes = list([target, ...enemies]);
  const weather = weatherAt(a, list([a, ...allies, ...foes]));
  const intimidated = underIntimidate(a, foes);
  const power = (a.basePower ?? 14) * (big ? 1.85 : 1);
  const targets = foes.filter(v => v === target || (big && visible(v) && distance(v, target) <= RANGE.splash));
  a.energy = big ? 0 : Math.min(100, a.energy + 12.5);
  a.attackCd = a.baseAttackInterval;
  if (hasPassive(a, 'speed_boost') && a.speedBoostStacks < (passiveParams(a).maxStacks ?? 5)) {
    a.speedBoostStacks++;
    syncTempo(a);
    if (a.speedBoostStacks === 1 || a.speedBoostStacks % 2 === 1) {
      emitPassive(eventsOut, a, a, passiveInfo(a).name || '加速');
    }
  }
  emit(eventsOut, big ? 'ult' : 'attack', a, target, {
    skill, moveType, energy: a.energy, targets: targets.map(key),
    radius: big ? RANGE.splash : 0
  });
  let main;
  for (const v of targets) {
    const e = resolveHit(a, v, moveType, power, weather, intimidated, eventsOut,
      { skill, isUlt: big, splash: v !== target, basePower: power });
    if (v === target) main = e;
  }
  return main;
}

function retreat(u, threat, enemies) {
  const p = pos(u), d = distance(u, threat);
  const enemy = pos(threat);
  const dx = d ? (p.x - enemy.x) / d : u.side ? 1 : -1;
  const dy = d ? (p.y - enemy.y) / d : 0;
  const bounds = u.bounds;
  const limit = (n, min, max) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
  u.x = limit(p.x + 90 * dx, bounds?.left, bounds?.right);
  u.y = limit(p.y + 90 * dy, bounds?.top, bounds?.bottom);
  u.cast = u.lock = null;
  u.stop?.();
  apply(u, 'hidden', 0.85);
  for (const f of enemies) {
    if (f.lock === u) f.lock = null;
    if (f.target === u) f.target = null;
    if (f.cast?.target === u) f.cast = null;
    if (f.command?.target === u) f.command = null;
  }
  return p;
}
function cast(u, team, foes, out) {
  const low = hp(u) / maxHp(u), near = foes[0];
  const reach = u.skillRange ?? u.range ?? u.reach ?? species(u).range ?? 180;
  const targets = foes.filter(v => distance(u, v) <= reach);
  const has = (...names) => names.some(n => types(u).includes(n));
  function fire(skill, victims, duration, extra = {}) {
    u.skillCd = u.skillCdMax;
    u.lastSkill = skill;
    return emit(out, 'skill', u, victims[0], {
      skill, name: skill, targets: victims.map(key),
      origin: pos(u), duration, cd: u.skillCd, ...extra
    });
  }
  if (low < 0.45 && speedStat(u) >= 100 && near && distance(u, near) <= Math.max(180, reach)) {
    const origin = retreat(u, near, foes);
    return fire('极速后撤', [u], 0.85, { origin, destination: pos(u) });
  }
  if (low < 0.55 && (u.role === 'tank' || species(u).role === 'tank' || tagged(u, 'tank') || regenerates(u))) {
    const amount = heal(u, maxHp(u) * 0.18);
    apply(u, 'shield', 3, u, out);
    return fire('自我再生', [u], 3, { amount, reduction: 0.35 });
  }
  if (tagged(u, 'spore_cc')) {
    const affected = foes.filter(v => distance(u, v) <= (u.sporeRadius ?? RANGE.spore));
    if (!affected.length) return null;
    for (const v of affected) {
      if (apply(v, 'sleep', 1.8, u, out)) {
        v.cast = null;
        v.vx = v.vy = 0;
        v.stop?.();
      }
    }
    return fire('蘑菇孢子', affected, 1.8, { radius: u.sporeRadius ?? RANGE.spore });
  }
  if (tagged(u, 'tailwind') || weatherSource(u) || tagged(u, 'weather_aura') || tagged(u, 'grassy_aura')) {
    const affected = team.filter(v => distance(u, v) <= RANGE.wind);
    for (const v of affected) apply(v, 'tailwind', 3, u, out);
    return fire('顺风', affected, 3, { radius: RANGE.wind });
  }
  if (!targets.length) return null;
  if (has('草', '毒', '幽灵', 'Grass', 'Poison', 'Ghost', 'grass', 'poison', 'ghost')) {
    const v = targets.find(f => !f.statusEffects.leechSeed && !hasPassive(f, 'good_as_gold', 'magic_bounce'));
    if (!v) return null;
    v.statusEffects.leechSeed = { source: u, next: 1, remaining: 4 };
    u.combatRemaining = v.combatRemaining = 2;
    return fire('寄生种子', [v], 4);
  }
  const v = targets[0];
  if (has('电', '超能力', '超能', '妖精', 'Electric', 'Psychic', 'Fairy', 'electric', 'psychic', 'fairy')) {
    apply(v, 'slow', 3, u, out);
    return fire(has('妖精', 'Fairy', 'fairy') ? '魅惑之声' : '电磁波', [v], 3, { slow: 0.4, weaken: 0.2 });
  }
  const name = reach < 90 ? '突袭' : '能量弹';
  const event = fire(name, [v], 0);
  const weather = weatherAt(u, [...team, ...foes]);
  const intimidated = underIntimidate(u, foes);
  const techMult = hasPassive(u, 'technician') ? 1.25 : 1;
  resolveHit(u, v, basicType(u), (u.basePower ?? 14) * 1.55 * techMult, weather, intimidated, out,
    { skill: name, isUlt: false, splash: false, basePower: (u.basePower ?? 14) * 1.55 });
  return event;
}

export function tickCombatSkills(unit, allies, enemies, dt, eventsOut = []) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt 必须是非负秒数');
  const u = unit;
  if (!alive(u)) return null;
  advance(u, dt, eventsOut);
  if (!alive(u) || !ready(u) || ['move', 'rest'].includes(u.command?.kind)) return null;
  const team = list([u, ...allies]);
  const foes = list(enemies).filter(visible).sort((a, b) => distance(u, a) - distance(u, b));
  if (u.skillCd <= EPS) {
    const event = cast(u, team, foes, eventsOut);
    if (event) return event;
  }
  if (!u.autoAttack || u.attackCd > EPS) return null;
  const reach = u.reach ?? u.range ?? species(u).range ?? 180;
  const move = u.energy >= 100 ? ultType(u) : basicType(u);
  const inRange = foes.filter(v => distance(u, v) <= reach);
  const target = inRange.find(v => getTypeMultiplier(move, types(v)).multiplier > 0) ?? inRange[0];
  return target ? executeAttackOrUlt(u, target, team, foes, u.energy >= 100, eventsOut) : null;
}

export function updateCombatFields(units, out) {
  const live = units.filter(alive);
  const sources = live.filter(u => weatherSource(u) || u.grassy || u.intimidates);
  const ruinSources = live.filter(u => hasPassive(u, 'sword_of_ruin'));
  for (const u of live) {
    const zones = sources.filter(o => weatherSource(o) && distance(u, o) <= RANGE.weather)
      .sort((a, b) => distance(u, a) - distance(u, b) || a.index - b.index);
    u.weather = zones.length ? weatherSource(zones[0]) : null;
    u.weatherBy = zones[0]?.index ?? null;
    u.terrain = sources.some(o => o.grassy && distance(u, o) <= RANGE.weather);
    u.physicalPenalty = !hasPassive(u, 'defiant', 'inner_focus', 'clear_body', 'mirror_armor', 'good_as_gold') &&
      underIntimidate(u, sources.filter(o => o.side !== u.side));
    u.ruinedDef = ruinSources.some(o => o.side !== u.side && distance(u, o) <= RANGE.ruin);
    u.sunTempo = u.weather === 'sun' && types(u).includes('草') ? 1.32 : 1;
    syncTempo(u);
  }
  out.push({
    type: 'auras',
    sources: sources.map(u => ({
      x: u.x, y: u.y, life: hp(u),
      weatherSource: weatherSource(u), grassy: u.grassy, intimidates: u.intimidates
    }))
  });
}
