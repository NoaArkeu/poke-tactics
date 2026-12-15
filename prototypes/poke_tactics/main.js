import {buildTacticsPool} from './modules/roster_tower.js';
import {renderRosterCards,renderPostBattleModal} from './modules/tactics_hud_vfx.js';
import {loadKit} from '../../shared/poke_kit/poke_sprite.js';
import {requestUlt,price,limitAt,weatherNames,items,profile,field,createBattle,step,order,colors} from './battle.js';
import {freshRun,opening,rosterKey,spoils,planReward,setRunEvoData} from './run.js';
import {painter,portrait} from './arena.js';

const el=id=>document.getElementById(id),canvas=el('field'),paint=painter(canvas);
async function loadEvoData(inline=null){if(inline)return inline;const r=await fetch(new URL('./evo_data.json',import.meta.url));if(!r.ok)throw Error('evo_data.json HTTP '+r.status);return r.json();}
const kit=await loadKit();
const evoData=await loadEvoData();
setRunEvoData(evoData);
const dex=kit.dex.units;
const sheets=new Set(Object.values(kit.manifest.units).flatMap(u=>Object.values(u.actions).map(a=>a.src)));
if(kit.imagesLoaded!==sheets.size||Object.keys(dex).some(id=>!kit.units[id])||kit.errors.length)throw Error('精灵表未完整载入');
const photos=Object.fromEntries(Object.keys(kit.units).map(id=>[id,portrait(kit,id)]));
const pic=id=>`<img src="${photos[id]}" alt="">`;
const label=id=>kit.units[id].stats.name_zh;
const pool=buildTacticsPool(dex,evoData);
const cost=id=>pool.byId[id].cost;
const fee=id=>cost(id)+' 费';
// Colored type glyphs remain readable when the status line changes.
const glyphs={
  水:'M10 2C8 6 4 9 4 12a6 6 0 0 0 12 0c0-3-4-6-6-10ZM7 12q0 2 2 3',
  火:'M9 2c0 6-6 6-5 11 1 7 12 6 12-1 0-3-1-5-2-6l-1 4q0-5-4-8ZM10 11q-5 6 0 7 4-1 0-7Z',
  草:'M17 3C2 4 1 10 6 15c7 4 11-2 11-12ZM3 18 13 8M8 13v-3',
  毒:'M5 13H3C0 8 5 3 10 3s10 5 7 10h-2v4H5ZM8 14v3m4-3v3M6 9h1m6 0h1',
  电:'M11 2 4 11h5l-1 7 8-10h-6l2-6Z',
  飞行:'M3 16C3 4 9 4 18 3l-3 5H9l5 1-2 3H7l4 1-3 3Z',
  超能力:'M10 10c2 2 4-1 2-3-4-3-8 2-6 6 4 7 15 0 10-7C11-1 0 4 3 13q1 4 6 5',
  格斗:'M4 10V5h3v4-6h3v6-6h3v6-4h3v8l-3 4H7l-5-6 2-2 4 3',
  一般:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM13 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  龙:'M4 16 8 9 3 8l6-3 3-3v3q6 1 5 9l-4-3 1 6-5-3-5 2ZM10 8h1',
  幽灵:'M3 17V9a7 7 0 0 1 14 0v8l-4-2-3 2-3-2ZM7 8v2m6-2v2',
  钢:'M6 3h8l4 7-4 7H6l-4-7ZM13 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  恶:'M8 3a7 7 0 1 1 0 14Q19 10 8 3ZM5 5q-5 5 0 10',
  冰:'M10 2v16M3 6l14 8M3 14l14-8M7 4l3 2 3-2M7 16l3-2 3 2',
  虫:'M6 3l2 3h4l2-3M4 8l6 3 6-3v4a6 6 0 0 1-12 0ZM10 11v6',
  地面:'M2 16 9 3h3L5 16ZM9 16l5-9 4 9Z',
  岩石:'M2 13 6 5l8-2 4 9-5 5H7ZM6 5l5 6 3-8m-3 8 2 6',
  妖精:'M10 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z'
};
const categoryName=u=>u.physical?'物攻':'特攻';
function affinityRow(u){
  const signs=u.types.map(type=>`<svg class="type" viewBox="0 0 20 20" role="img" aria-label="${type}" style="background:${colors[type]}"><title>${type}</title><path d="${glyphs[type]}"/></svg>`).join('');
  return `<span class="affinity"><span class="category ${u.stats.primaryCategory}">${categoryName(u)}</span>${signs}</span>`;
}
const shapes=[
 '<path fill="#d57154" d="M4 2h3v4h4V2h3v4h2v10H2V6h2z"/><path fill="#ffb776" d="M3 8h12v3H3z"/><path fill="#702f45" d="M8 6h2v10H8z"/>',
 '<path fill="#ffecce" d="M1 6h7v1h2V6h7v6h-7V9H8v3H1z"/><path fill="#6288cc" d="M2 7h5v4H2zM11 7h5v4h-5z"/>',
 '<path fill="#f88861" d="M3 5h12v8h-2v2H5v-2H3z"/><path fill="#fff2be" d="M7 6h4v8H7z"/><path fill="#8bd465" d="M8 2h6v2h-4v2H8z"/>',
 '<path fill="#e45176" d="M1 3h5v2h5v2h6v5h-6v-2H6v4H2v-4h2V8H1z"/><path fill="#ffe3bb" d="M7 5h2v6H7z"/>',
 '<path fill="#be6de7" d="M5 2h8v2h2v2h2v7h-3v3H5v-2H2V5h3z"/><path fill="#fbe2fe" d="M5 5h5v3H5z"/>',
 '<path fill="#feab50" d="M1 5h16v7H1zM3 12h4v4H2z"/><path fill="#fff2a9" d="M1 7h16v2H1z"/>'
];
function icon(item){
  if(item==null||!items[item])return '';
  const col=items[item][2]?.color||'#f59e0b';
  const shape=shapes[item]??`<path fill="${col}" d="M4 2h10l2 4v6l-7 4-7-4V6z"/><path fill="#fff7d6" d="M7 6h4v5H7z"/>`;
  return `<svg class="ico" shape-rendering="crispEdges" viewBox="0 0 18 18" role="img" aria-label="${items[item][0]}"><title>${items[item][0]}</title>${shape}</svg>`;
}
let level,preset,team,enemy,g,choice,elapsed,total,history,frameAt=0,bank=0,lastUI=0,notification;
let run,batch,offer,routePath,routeName,feeBonus,initialEnergy,bag,starter,floorAffix=null;
const recent=[];
const seedLabel=()=>'Seed #'+run.seed;
const ui={pic,icon,categoryName,fee,items,affinityRow,weatherNames,cost,price,label,seedLabel,options,attackName:id=>pool.byId[id].attackLabel};
const view={drag:null,slow:false};
const ours=()=>g.units.filter(u=>!u.side);
const selected=()=>ours().filter(u=>u.life&&u.selected);
function notice(text){
  el('hint').textContent=text;el('hint').hidden=false;clearTimeout(notification);
  notification=setTimeout(()=>el('hint').hidden=true,1300);
}
function toggleSlow(value){
  view.slow=value;el('slow').setAttribute('aria-pressed',value);
  el('slow').innerHTML=value?'0.25× <kbd>Space</kbd>':'慢动作 <kbd>Space</kbd>';
}
function chooseOne(u,add=false){
  if(!add)for(const other of ours())other.selected=false;
  if(u&&u.life)u.selected=add?!u.selected:true;
  updateUI();
}
function prepare(){
  if(level===1){
    team=run.rolls[batch][preset].map(m=>({...m}));
    enemy=run.enemy.map(m=>({...m}));
    starter={seed:run.seed,team:rosterKey(team),enemy:rosterKey(enemy)};
  }
  g=createBattle(kit,team,enemy,level,feeBonus,initialEnergy,floorAffix,evoData);
  el('seed').textContent=seedLabel();
  el('bag').hidden=!bag.length;el('bag').textContent='背包 '+bag.length;
  el('bag').disabled=false;
  frameAt=bank=0;view.drag=null;toggleSlow(false);
  el('hint').hidden=el('tip').hidden=true;
  el('start').disabled=false;el('start').textContent='开始战斗　▶';
  el('level').textContent=level>4?`无尽 · 第 ${level} 层`:`第 ${level} / 4 层`;
  el('evoGen').textContent='Gen #'+(evoData.generation??0);
  el('evoGen').title=evoData.lastSummary||'';
  el('evoAffix').textContent=floorAffix?'词缀：'+floorAffix.name:'常规场地';
  el('evoAffix').classList.toggle('active',!!floorAffix);
  el('evoAffix').title=floorAffix?floorAffix.desc:'第 5 层无尽挑战起激活场地词缀';
  el('cost').textContent=`队伍费用 ${price(team)} / ${limitAt(level)+feeBonus}`;
  el('presets').innerHTML=level===1?run.presets.map(({name},i)=>`<button data-preset="${i}" aria-pressed="${i===preset}">${name}</button>`).join('')+
    `<button id="reroll" title="免费换一批开局队友，种子和敌方阵容不变" ${batch?'disabled':''}>${batch?'已换一批':'↻ 换一批 · 免费 1 次'}</button>`:
    `<b>${routeName}　·　${team.length} 对 ${team.length}</b>`;
  updateUI();paint(g,view,0);
}
function restart(k=0,provided=null){
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  if(starter){recent.unshift(starter);recent.length=Math.min(recent.length,8);}
  run=provided==null?freshRun(dex,recent):opening(dex,provided);
  preset=k;batch=0;level=1;total=0;history=[];elapsed=0;
  routePath='';routeName='';feeBonus=0;initialEnergy=0;bag=[];offer=choice=null;floorAffix=null;
  prepare();
}
el('seed').onclick=()=>{
  const form=el('replay');
  el('number').value=run.seed;
  form.showModal();el('number').select();
};
el('loadRun').onsubmit=e=>{
  e.preventDefault();const seed=Number(el('number').value);
  if(Number.isInteger(seed)&&seed>=100000&&seed<=999999)restart(0,seed);
};
el('cancel').onclick=()=>el('replay').close();
el('replay').onclose=()=>{frameAt=0;};
const say=(node,s)=>{if(node.textContent!==s)node.textContent=s;};
function updateUI(){
  const n=ours().filter(u=>u.life).length,m=g.units.filter(u=>u.life&&u.side).length;
  const status=`己方 ${n}　<em>敌方 ${m}</em>`;
  if(el('counts').innerHTML!==status)el('counts').innerHTML=status;
  say(el('clock'),'00:'+String(Math.max(0,Math.ceil(55-g.time))).padStart(2,'0'));
  const sel=selected();
  const tip=g.phase==='ready'?(level===1?'四队共享一次重抽':initialEnergy?'初始能量 +25':'队伍费用上限已增加 '+feeBonus):sel.length===1?
    `${sel[0].label} · ${sel[0].physical?'物攻':'特攻'} · ${sel[0].ultimate} · ${items[sel[0].item]?.[0]??'无道具'}`:
    sel.length?`已选 ${sel.length} 只 · 右键移动或指定敌人`:'拖动框选，退回左侧绿区可回复体力';
  say(el('strategy'),tip);
  renderRosterCards(el('team'),ours(),g,ui);
}
el('presets').onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  if(g.phase==='ready'&&level===1){
    if(btn.dataset.preset!=null){preset=+btn.dataset.preset;prepare();}
    else if(btn.id==='reroll'&&!batch){batch=1;prepare();notice('队友已更换，首层对手不变');}
  }
  if(btn.id==='release') {
    for(const u of selected().length?selected():ours())u.command=null;
    notice('恢复自主战斗');
  }
};
el('team').onclick=e=>{
  const card=e.target.closest('button');
  if(!card)return;
  const u=ours()[+card.dataset.slot];
  chooseOne(u,e.shiftKey);
  if(!e.shiftKey&&g.phase==='fight'&&u.energy>=100&&requestUlt(g,u))notice('招牌大招 · '+u.ultimate);
};
el('slow').onclick=()=>toggleSlow(!view.slow);
el('reset').onclick=()=>restart(preset);
el('start').onclick=()=>{
  if(g.phase==='fight'){
    const all=ours().filter(u=>u.life);
    const value=selected().length!==all.length;
    for(const u of all)u.selected=value;
    updateUI();return;
  }
  if(g.phase!=='ready')return;
  g.phase='fight';frameAt=bank=0;el('bag').disabled=true;
  el('presets').innerHTML='<button id="release">恢复自动</button>';
  el('start').textContent='全选 / 取消';el('hint').hidden=true;updateUI();
};
const point=e=>{
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};
};
function at(p,side){
  return g.units.filter(u=>u.life&&(side==null||u.side===side)&&u.contains(p.x,p.y)).sort((a,b)=>b.y-a.y)[0];
}
function command(p){
  if(g.phase!=='fight'){notice('点击开始战斗后下令');return;}
  const v=at(p,1);
  if(!order(g,selected(),p,v))notice('先点选己方队员');
  else if(v)notice('集火 · '+v.label);
  else if(p.x<field.rear)notice('脱战 2 秒后回复，满血自动归队');
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  e.preventDefault();const p=point(e);
  if(e.button===2){view.drag=null;command(p);return;}
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  view.drag={a:p,b:p,shift:e.shiftKey,touch:e.pointerType==='touch',unit:at(p,0)};
};
canvas.onpointermove=e=>{
  if(view.drag){view.drag.b=point(e);el('tip').hidden=true;return;}
  const u=at(point(e));
  el('tip').hidden=!u;
  if(u)el('tip').textContent=`${u.side?'敌方':'己方'} #${u.id} ${u.label} · ${fee(u.id)} · ${u.types.join('/')} · ${categoryName(u)} · ${u.ultimate}`;
};
canvas.onpointerup=e=>{
  if(!view.drag||e.button!==0)return;
  const {a,unit,shift,touch}=view.drag,b=point(e);view.drag=null;
  if(Math.hypot(a.x-b.x,a.y-b.y)<7){
    if(touch&&!unit&&selected().length)command(b);else chooseOne(unit,shift);
  }else{
    for(const u of ours())u.selected=!!u.life&&((shift&&u.selected)||((u.x-a.x)*(u.x-b.x)<=0&&(u.y-u.height*.4-a.y)*(u.y-u.height*.4-b.y)<=0));
  }
  updateUI();
};
canvas.onpointercancel=()=>view.drag=null;
canvas.onpointerleave=()=>el('tip').hidden=true;
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||document.querySelector('dialog[open]'))return;
  if(e.code==='Space'){e.preventDefault();toggleSlow(!view.slow);}
  if(e.key==='Escape'){view.drag=null;chooseOne(null);}
});
document.addEventListener('visibilitychange',()=>{frameAt=0;view.drag=null;});
window.addEventListener('blur',()=>{view.drag=null;frameAt=0;});

function options(group,list,selectedIndex){
  return `<div class="options" style="--cols:${list.length}">${list.map(([i,content])=>
    `<button class="${group}" data-${group}="${i}" aria-pressed="${selectedIndex===i}">${content}</button>`).join('')}</div>`;
}
function rewardPanel(){
  renderPostBattleModal(el('rewards'),{level,team,offer,choice,plan:planReward(team,offer,choice,bag)},ui);
}
function nextFloor(dest){
  level++;routePath=(routePath+dest.kind).slice(-32);routeName=dest.name;floorAffix=dest.affix??null;
  feeBonus=dest.feeBonus;initialEnergy=dest.energy;
  enemy=dest.enemy.map(u=>({...u}));
  offer=choice=null;
  prepare();
}
el('rewards').oncancel=e=>e.preventDefault();
el('rewards').onclick=e=>{
  if(g.phase!=='won'||!offer||!el('rewards').open)return;
  const btn=e.target.closest('button');
  if(!btn)return;
  for(const key of ['route','recruit','item','owner','replace'])if(btn.dataset[key]!=null){
    choice[key]=+btn.dataset[key];rewardPanel();return;
  }
  if(btn.id==='confirm'){
    const plan=planReward(team,offer,choice,bag);
    if(!plan.valid)return;
    const dest=plan.destination;
    team=plan.next;bag=plan.stash;
    Object.assign(history.at(-1),{recruit:offer.candidates[choice.recruit]?.id??null,item:choice.item,route:dest?.name??null});
    g.phase='advancing';btn.disabled=true;
    el('rewards').close();nextFloor(dest);
  }
};
function stashPanel(index=0){
  const pane=el('stash');
  pane.innerHTML=`<div class="line"><h2>道具背包</h2><button id="backToTeam">返回</button></div>
    <h3>选择道具</h3>${options('stored',bag.map((n,i)=>[i,icon(n)+items[n][0]]),index)}
    <h3>交给队员，原有道具会放回背包</h3>${options('equip',team.map((u,i)=>[i,pic(u.id)+label(u.id)+'<small>'+(items[u.item]?.[0]??'空位')+'</small>']))}`;
  pane.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    if(btn.id==='backToTeam')pane.close();
    if(btn.dataset.stored!=null)stashPanel(+btn.dataset.stored);
    if(btn.dataset.equip!=null){
      const slot=team[+btn.dataset.equip],previous=slot.item;
      slot.item=bag.splice(index,1)[0];
      if(previous!=null)bag.push(previous);
      pane.close();prepare();
    }
  };
  pane.onclose=()=>{frameAt=0;};
  if(!pane.open)pane.showModal();
}
el('bag').onclick=()=>{if(g.phase==='ready'&&bag.length)stashPanel()};

function finish(won){
  g.phase=won?'cleared':'lost';
  const d=el('summary');
  renderPostBattleModal(d,{summary:true,level,team,elapsed,total,won},ui);
  d.oncancel=e=>e.preventDefault();
  if(won){
    const champion=g;
    const continueRun=withRewards=>{
      if(g!==champion||g.phase!=='cleared'||level!==4||!d.open)return;
      g.phase='won';d.close();
      if(withRewards){rewardPanel();return;}
      const dest=offer.routes[0];
      history.at(-1).route=dest.name;
      nextFloor(dest);
    };
    el('endless').onclick=()=>continueRun(false);
    el('claim').onclick=()=>continueRun(true);
  }
  el('again').onclick=()=>restart(preset);
}
function result(){
  elapsed+=g.time;total+=g.ults;view.drag=null;
  history.push({level,time:g.time,phase:g.phase,damage:g.totalDamage,hits:g.hits,ultimates:g.ults});
  updateUI();
  if(g.phase==='won'){
    if(history.length>64)history.shift();
    choice=team.length===6?{recruit:-1}:{};
    offer=spoils(dex,run.seed,level,routePath,team,enemy,feeBonus);
    if(level===4)finish(true);else rewardPanel();
  }
  else finish(false);
}
el('guide').onclick=()=>{
  const d=el('help');
  d.innerHTML=`<div class="line"><h2>对战塔 · ${Object.keys(dex).length} 只图鉴</h2><button id="closeBook">返回战场</button></div>
    <div id="rules">
    <p>从 3 对 3 打到 6 对 6。首层准备时可免费换一批队友，四个预设共享一次。点击种子编号可重玩同一局。胜利后从对手和一名野生支援中收编一只，并分配一件道具。替补继承原队员的道具，换下的道具存入背包，可在准备时换装。</p><p>物种按种族值分为 1～5 费，前四层队伍上限为 15、19、23、27。登顶后可继续无尽挑战，保留原队或替换一只。每层胜利后可选路线。先手路线让全队下一战初始能量增加 25%，扩编路线让本局队伍费用上限增加 1，最多叠加 5 次。每层 55 秒，超时比较全队剩余体力比例之和，平手算挑战失败。</p>
    <p>自动追敌、拉开距离、满能量放招。左键点选或框选，右键点地面移动，点对手集火。触屏选中后轻点目标。空格切换四分之一速度。拉回绿区脱战 2 秒开始回复，再生力队员回复更快，快龙满血重获首击减伤一半的护盾。</p>
    <p>威吓圈令敌方物攻降低 30%，特攻不受影响。物攻看防御，特攻看特防。卡比兽特防高，适合抵挡特攻。天气圈重叠时以最近的天气源为准。雨天水招和晴天火招增强 35%，另一属性减弱 35%。雨天水、电充能加快，晴天草系移动和攻击加快。</p><p>同属性招式伤害提高 25%。对手有两种属性时，倍率相乘。电打水和飞行的暴鲤龙是 4× 超级克制，幽灵打一般属性的卡比兽是 0× 免疫。抵抗会减至 0.5× 或 0.25×。</p>
    <p>首次小技能在 1.5～3 秒后就绪，此后速度越高冷却越短。蘑菇孢子令周围敌人睡眠 1.8 秒，寄生种子吸血，电磁波减速。半血时，高敏队员可后撤脱离锁定，重装和再生力队员可回血。顺风令周围队友加速 3 秒。</p>
    <p>沙暴让岩石系特防提高 50%，降雪让冰系防御提高 50%。青草场地持续回复体力，草招增强 30%，可与天气共存。下方卡片显示自动技能和冷却，满能量后自动释放 1.85 倍范围大招，也可点击发光卡片优先出招。</p>
    </div><label class="searchBox">查找队员 <input id="searchDex" type="search" placeholder="名称、编号、属性或技能"></label><div id="book">${Object.entries(kit.dex.units).map(([id,d])=>{
      const p=profile(d,1,evoData);
      return `<div class="entry">${pic(id)}<div><b>#${id} ${d.name_zh}</b><small>${categoryName(p)} · ${d.types.join('/')} · ${cost(id)} 费</small><small>${p.skill} · ${p.skillPeriod.toFixed(1)} 秒${p.passive?' · '+p.passive.name:''}</small><small>大招 · ${d.ultimate}</small></div></div>`;
    }).join('')}</div>`;
  el('searchDex').oninput=e=>{
    for(const row of el('book').children)row.hidden=!row.textContent.includes(e.target.value.trim());
  };
  el('closeBook').onclick=()=>d.close();
  d.onclose=()=>{frameAt=0;};d.showModal();
};
restart();
let frames=0;
function loop(t){
  if(!document.hidden&&!el('help').open&&!el('replay').open&&!el('stash').open){
    const dt=frameAt?Math.min((t-frameAt)/1000,.12):0;frameAt=t;
    bank+=dt*(view.slow?.25:1);
    while(bank>=1/60){
      const prev=g.phase;
      step(g,1/60);bank-=1/60;
      if(prev==='fight'&&g.phase!=='fight'){result();break;}
    }
    if(g.phase==='fight'||g.phase==='ready'){
      paint(g,view,g.phase==='fight'?g.time:t/1000);frames++;
      if(t-lastUI>80){updateUI();lastUI=t;}
    }
  }
  requestAnimationFrame(loop);
}
Object.defineProperty(window,'__POKE_TACTICS_DEBUG__',{value:()=>({
  generation:evoData.generation??0,floorAffix:g.affix??null,passiveCount:Object.keys(evoData.speciesPassives||{}).length,extraItemsCount:Object.keys(evoData.extraItems||{}).length,itemsCount:items.length,poolSize:pool.all.length,routeName,vfx:{...g.vfx.counts},phase:g.phase,level,preset,seed:run.seed,rerolls:1-batch,routePath,feeBonus,initialEnergy,bag:[...bag],
  enemy:structuredClone(enemy),reward:g.phase==='won'?structuredClone(offer):null,time:g.time,scale:view.slow?.25:1,frames,loaded:Object.keys(kit.units).length,
  decoded:kit.imagesLoaded,errors:kit.errors.slice(),damage:g.totalDamage,hits:g.hits,ults:g.ults,metrics:{...g.metrics},
  artHeights:Object.fromEntries(Object.entries(kit.units).map(([id,d])=>[id,d.art_height])),
  skills:structuredClone(g.skills),events:structuredClone(g.events),history:history.map(h=>({...h})),cap:limitAt(level)+feeBonus,cost:price(team),team:structuredClone(team),shots:g.shots.length,
  units:g.units.map(u=>({id:u.id,name:u.label,side:u.side,index:u.index,item:u.item,x:u.x,y:u.y,life:u.life,max:u.max,hp:u.hp,
    cost:u.cost,levelMult:u.levelMult,skillCd:u.skillCd,attackCd:u.attackCd,spe:u.stats.spe,interval:u.interval,speed:u.speed,skill:u.skill,skillPeriod:u.skillPeriod,nextSkill:u.nextSkill,
    sleepUntil:u.sleepUntil,windUntil:u.windUntil,hiddenUntil:u.hiddenUntil,guardUntil:u.guardUntil,slowUntil:u.slowUntil,
    terrain:u.terrain,weatherSource:u.weatherSource,grassy:u.grassy,static:!!u.data.static,
    types:[...u.types],category:u.stats.primaryCategory,melee:u.melee,atk:u.stats.atk,spa:u.stats.spa,def:u.stats.def,spd:u.stats.spd,
    energy:u.energy,action:u.action,selected:u.selected,radius:u.radius,shield:u.shield,physical:u.physical,
    weather:u.weather,weatherBy:u.weatherBy,charge:u.charge,chargeRate:u.chargeRate,
    tempo:u.tempo,physicalPenalty:u.physicalPenalty,command:u.command?.kind,focus:u.command?.target?.index,healing:u.healing,healed:u.healed}))
})});
requestAnimationFrame(loop);
