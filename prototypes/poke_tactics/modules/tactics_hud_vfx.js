// Events are consumed once per simulation step. Drawing does not advance time.
export class TacticsVfxLayer {
  constructor() {
    this.effects = [];
    this.auras = [];
    this.counts = { skills: 0, damage: 0, ult: 0, auras: 0, passives: 0, items: 0 };
  }
  step(dt) {
    this.effects = this.effects.filter(e => (e.life -= dt) > 0);
  }
  add(kind, x, y, life, fields) {
    if (this.effects.length >= 144) this.effects.shift();
    this.effects.push({ kind, x, y, life, max: life, ...fields });
  }
  push(e, units) {
    if (e.type === 'auras') {
      this.auras = e.sources; this.counts.auras = e.sources.length;
      return;
    }
    const u = units[e.to], a = units[e.from];
    const pop = (who, text, color, size = 16, emphasis = false) => {
      if (!who) return;
      this.add('text', who.x, who.y - who.height - 43, emphasis ? 1.04 : 0.76, { text, color, size, emphasis });
    };
    if (e.type === 'damage') {
      this.counts.damage++;
      if (e.disguise) return;
      const mult = e.multiplier;
      const prominent = mult === 4 || mult === 0;
      const label = mult === 4 ? '4× 超级克制' : mult === 0 ? '0× 免疫' : mult && mult !== 1 ? mult + '×' : '';
      const amount = e.amount ? '−' + Math.ceil(e.amount) : '';
      const text = e.text && (e.absorbed || e.levitated) ? e.text : [prominent ? u?.label : '', label, amount].filter(Boolean).join('  ');
      if (text) pop(u, text, e.color || '#ffffff', mult === 0 ? 19 : Math.round(16 * (e.scale || 1)), prominent);
    } else if (e.type === 'skill' || e.type === 'ult') {
      const big = e.type === 'ult';
      this.counts[big ? 'ult' : 'skills']++;
      const color = big ? '#ffdc66' : e.skill === '蘑菇孢子' ? '#d3ff7b' : e.skill === '顺风' ? '#8df4ff' : '#b5e8ff';
      pop(a, e.skill, color, big ? 20 : 17);
      const center = big ? u : e.origin || u;
      if (center) this.add('burst', center.x, center.y - 12, 0.48, { r: e.radius || 48, color });
      if (!big) for (const i of e.targets || []) {
        const v = units[i];
        if (v) this.add('burst', v.x, v.y - 19, 0.32, { r: 25, color });
      }
    } else if (e.type === 'passive') {
      this.counts.passives++;
      pop(a, e.text || e.skill, '#a7f3d0', 15);
    } else if (e.type === 'item') {
      this.counts.items++;
      pop(a, e.text || e.skill, '#fbcfe8', 15);
    } else if (e.type === 'heal') {
      if (u) this.add('plus', u.x, u.y - 15, 0.55, {});
    } else if (e.type === 'disguise' || e.type === 'sash') {
      pop(u, e.text, '#ffe7ba');
    }
  }
  drawAuras(c, field, t) {
    const g = { units: this.auras };
    const box = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
    const ring = (x, y, r, stroke, fill, lw = 2, dash = []) => {
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      c.strokeStyle = stroke; c.lineWidth = lw; c.setLineDash(dash); c.stroke(); c.setLineDash([]);
    };
    for (const u of g.units.filter(u => u.life > 0)) {
      if (u.grassy || u.weatherSource === 'sand' || u.weatherSource === 'snow') {
        const snow = u.weatherSource === 'snow', sand = u.weatherSource === 'sand';
        const color = snow ? '#e3f5ff' : sand ? '#ffd062' : '#78ff84';
        ring(u.x, u.y, field.weather, color, color + '37', 3);
        ring(u.x, u.y, field.weather - 6, color, null, 2, [6, 9]);
        for (let k = 0; k < 45; k++) {
          const x = u.x + ((k * 67 + (sand ? 120 : 9) * t) % 352) - 176;
          const y = u.y + (((k * 103 + (snow ? 48 : sand ? 6 : -22) * t) % 348 + 348) % 348) - 174;
          if ((x - u.x) ** 2 + (y - u.y) ** 2 > 34000) continue;
          if (snow) { box(x - 3, y, 8, 2, color); box(x, y - 3, 2, 8, color); }
          else if (sand) box(x, y, 12, 3, color);
          else { box(x, y, 3, 6, '#ceffac'); box(x + 3, y - 2, 4, 4, color); }
        }
      } else if (u.weatherSource) {
        const rain = u.weatherSource === 'rain', r = field.weather;
        ring(u.x, u.y, r, rain ? '#5abaff' : '#ffad47', rain ? '#1d77ec39' : '#ff942e47', 3);
        ring(u.x, u.y, r - 6, rain ? '#c3eeff' : '#ffe596', null, 1.5, [12, 10]);
        for (let i = 0; i < 58; i++) {
          const dx = (((i * 71) % 337) - 169), dy = (((i * 83 + (rain ? 1 : -1) * t * 65) % 344 + 344) % 344) - 172;
          if (dx * dx + dy * dy > (r - 12) ** 2) continue;
          if (rain) { box(u.x + dx, u.y + dy, 2, 7, '#ceeeff99'); box(u.x + dx - 2, u.y + dy + 6, 2, 3, '#ceeeff99'); }
          else { box(u.x + dx, u.y + dy, 4, 4, '#ffdf7188'); }
        }
      }
      if (u.intimidates) {
        ring(u.x, u.y, field.aura, '#a93642', '#ff3c3912', 4, [11, 7]);
        ring(u.x, u.y, field.aura - 2, '#ffa190', null, 1.5, [11, 7]);
      }
    }
  }
  draw(c, field, units) {
    const g = { effects: this.effects, units };
    const box = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const ring = (x, y, r, stroke, fill, lw = 2, dash = []) => {
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      c.strokeStyle = stroke; c.lineWidth = lw; c.setLineDash(dash); c.stroke(); c.setLineDash([]);
    };
    function text(t, x, y, col = '#fff8dd', size = 16, outline = '#193642') {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold ' + size + 'px system-ui,sans-serif';
      c.lineJoin = 'round'; c.strokeStyle = outline; c.lineWidth = 4; c.strokeText(t, Math.round(x), Math.round(y));
      c.fillStyle = col; c.fillText(t, Math.round(x), Math.round(y));
    }
    function drawNumbers(effects, units) {
      const taken = units.filter(u => u.life > 0).map(u => ({ x: u.x, y: Math.max(19, u.y - u.height - 19) - 6, w: 44, h: u.selected ? 33 : 18 }));
      const rows = effects.filter(e => e.kind === 'text').sort((a, b) => Number(b.emphasis) - Number(a.emphasis) || b.life - a.life);
      c.save();
      for (const e of rows) {
        const alpha = e.life / e.max;
        c.font = 'bold ' + e.size + 'px system-ui,sans-serif';
        const w = Math.ceil(c.measureText(e.text).width / 2) + 5, h = Math.ceil(e.size / 2) + 4;
        const x = Math.max(w + 2, Math.min(field.width - w - 2, e.x));
        const start = Math.max(h + 3, e.y - (1 - alpha) * 42);
        let y = start;
        for (let i = 0; i < 14; i++) {
          const other = taken.find(b => Math.abs(x - b.x) < w + b.w && Math.abs(y - b.y) < h + b.h);
          if (!other) break;
          y = other.y - other.h - h;
          if (y < h + 2) {
            y = Math.min(field.height - h - 3, Math.max(start, e.y) + 50);
            for (let j = 0; j < 10; j++) {
              const next = taken.find(b => Math.abs(x - b.x) < w + b.w && Math.abs(y - b.y) < h + b.h);
              if (!next) break;
              y = next.y + next.h + h;
            }
            break;
          }
        }
        y = Math.min(field.height - h - 2, y);
        taken.push({ x, y, w, h });
        c.globalAlpha = Math.min(1, alpha * 2.7);
        if (e.emphasis) box(x - w, y - h, w * 2, h * 2, '#101c2ce8');
        text(e.text, x, y, e.emphasis && e.color === '#9ca3af' ? '#e3ebff' : e.color, e.size, e.emphasis ? '#101c2c' : '#193642');
      }
      c.restore();
    }
    for (const e of g.effects) {
      if (e.kind === 'text') continue;
      const a = e.life / e.max, p = 1 - a; c.save(); c.globalAlpha = Math.min(1, a * 2.7);
      if (e.kind === 'burst') {
        ring(e.x, e.y, e.r * (0.4 + 0.6 * p), e.color, e.color + '30', 4);
        for (let i = 0; i < 10; i++) box(e.x + Math.cos(i * 2.4) * e.r * p, e.y + Math.sin(i * 2.4) * e.r * p, 6, 6, e.color);
      } else if (e.kind === 'plus') {
        box(e.x - 7, e.y - p * 47, 18, 6, '#86ff89'); box(e.x - 1, e.y - p * 47 - 6, 6, 18, '#86ff89');
      }
      c.restore();
    }
    drawNumbers(g.effects, g.units);
  }
}

const say = (node, s) => { if (node.textContent !== s) node.textContent = s; };
export function renderRosterCards(root, roster, g, ui) {
  const { pic, categoryName, fee, items, icon, affinityRow, weatherNames, cost } = ui;
  if (root.renderedBattle !== g) {
    root.renderedBattle = g;
    root.style.setProperty('--n', roster.length);
    root.classList.toggle('dense', roster.length > 4);
    root.innerHTML = roster.map(u => {
      const pText = u.passive ? ` · 特性：${u.passive.name}(${u.passive.desc})` : '';
      return `<button class="member" data-slot="${u.slot}" title="${u.label} · ${u.types.join("/")} · ${categoryName(u)} · ${fee(u.id)} · ${u.skill} ${u.skillCdMax.toFixed(1)} 秒 · ${u.ultimate} · ${items[u.item]?.[0] ?? '无道具'}${pText}">
    ${pic(u.id)}<div class="info"><div class="name"><b>${u.cost === 5 ? '<span class="star">★</span>' : ''}${u.label}</b>${icon(u.item)}</div>
    ${affinityRow(u)}<span class="meter"><i></i></span><span class="meter energy"><i></i></span><small></small><span class="skill"><span></span><b></b></span></div></button>`;
    }).join('');
  }
  for (const u of roster) {
    const node = root.children[u.slot];
    if (node.getAttribute('aria-pressed') !== String(u.selected)) node.setAttribute('aria-pressed', u.selected);
    node.classList.toggle('down', !u.life); node.disabled = !u.life;
    const bars = node.querySelectorAll('i');
    bars[0].style.transform = 'scaleX(' + u.hp + ')'; bars[1].style.transform = 'scaleX(' + u.energy / 100 + ')';
    node.classList.toggle('charged', u.energy >= 100 && u.life > 0);
    const remaining = Math.max(0, u.skillCd);
    const badge = node.querySelector('.skill');
    const rescue = u.life < u.max * 0.55;
    say(badge.firstElementChild, u.life < u.max * 0.45 && u.stats.spe >= 100 ? '极速后撤' : rescue && u.durable ? '自我再生' : u.skill);
    say(badge.lastElementChild, !u.life ? '—' : remaining ? remaining.toFixed(1) + 's' : '就绪');
    badge.style.setProperty('--progress', Math.round(100 * (1 - remaining / u.skillCdMax)) + '%');
    const state = u.sleepUntil > g.time ? '睡眠 ' + (u.sleepUntil - g.time).toFixed(1) : u.hiddenUntil > g.time ? '隐匿' : u.windUntil > g.time ? '顺风 ↑' : u.slowUntil > g.time ? '减速 ↓' : u.guardUntil > g.time ? '铁壁' : u.healing ? '回复中' : u.command?.kind === 'rest' ? '脱战中' : u.physicalPenalty ? '威吓 ↓' : u.shield ? '护盾' : weatherNames[u.weather] || (u.terrain ? '青草场地' : (u.passive?.name || u.ultimate));
    say(node.querySelector('small'), !u.life ? '已倒下' : g.phase === 'ready' ? (u.passive?.name || u.ultimate) + ' · ' + cost(u.id) + ' 费' : u.energy >= 100 ? '点击释放 · ' + u.ultimate : Math.ceil(u.hp * 100) + '% · ' + state);
  }
}

export function renderPostBattleModal(pane, model, ui) {
  const { level, team, elapsed, total, won, offer, choice, plan } = model;
  const { pic, icon, label, fee, price, items, cost, seedLabel, options } = ui;
  if (model.summary) {
    const d = pane;
    d.classList.toggle('champion', won);
    d.innerHTML = `${won ? '<div class="crown" aria-hidden="true">★　♛　★</div>' : ''}<h2>${won ? '对战塔冠军！' : '第 ' + level + ' 层挑战结束'}</h2>
    <p class="muted">${seedLabel()} · ${Math.round(elapsed)} 秒战斗 · ${total} 次招牌技能 · ${team.length} 名队员</p>
    <div class="board">${team.map(u => `<div class="entry">${pic(u.id)}<div><b>${label(u.id)}</b><small>${items[u.item]?.[0] ?? '未携带道具'}</small></div>${icon(u.item)}</div>`).join('')}</div>
    ${won ? '<p class="victory">四层全胜 · 直接续战保留全队与道具</p><button class="primary" id="endless">继续无尽挑战（第 5 层起）</button> <button id="claim">先选战利品</button>' : ''}
    <div class="line"><a href="/">返回大厅</a><button class="primary" id="again">洗牌重开</button></div>`;
  } else {
    const full = team.length === 6;
    const { slots, limit, valid, warning } = plan;
    const recruits = offer.candidates.map(({ id, wild }, i) => [i, pic(id) + `<b>${label(id)}</b><small>${wild ? '野生支援 · ' + cost(id) + ' 费' : fee(id)} · ${ui.attackName(id)}</small>`]);
    const holders = slots.map(({ id, item }, i) => [i, `<b>${label(id)}</b><small>${item != null ? items[item][0] : '空位'}</small>`]);
    const routes = offer.routes.map((v, i) => [i, `<span class="pathName">${pic(v.leader)}<span><b>${v.name}</b><small>${v.perk}${v.affix ? ' · 词缀：' + v.affix.name : ''}</small></span></span>
      <span class="rivals">${v.enemy.map(u => `<span title="${label(u.id)} · ${fee(u.id)}">${pic(u.id)}</span>`).join('')}</span>`]);
    pane.innerHTML = `<div class="line"><h2 id="rewardTitle">第 ${level} 层胜利 · 战后收编</h2><span class="muted">${seedLabel()}</span><b>费用 ${price(slots)} / ${limit}</b></div>
    <h3>选择下一层路线</h3>${options('route', routes, choice.route)}
    <h3>${full ? '<button data-recruit="-1" id="retain" aria-pressed="' + (choice.recruit === -1) + '">保留原队</button>　或收编一只，继承原道具' : '收编一只'}</h3>${options('recruit', recruits, choice.recruit)}
    ${full && choice.recruit !== -1 ? '<h3>替换谁</h3>' + options('replace', team.map(({ id }, i) => [i, label(id)]), choice.replace) : ''}
    <h3>携带道具三选一</h3>${options('item', offer.prizes.map(i => [i, icon(i) + '<b>' + items[i][0] + '</b><small>' + items[i][1] + '</small>']), choice.item)}
    <h3>交给队员 <small>换下的道具存入背包</small></h3>${options('owner', holders, choice.owner)}
    <div id="confirmBar" class="line"><span class="muted">${warning || '阵容已就绪'}</span><button class="primary" id="confirm" ${valid ? '' : 'disabled'}>进入第 ${level + 1} 层　▶</button></div>`;
  }
  if (!pane.open) pane.showModal();
}
