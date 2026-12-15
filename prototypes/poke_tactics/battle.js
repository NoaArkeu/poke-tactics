import {getTypeMultiplier,deriveCombatStats} from '../../shared/poke_kit/battle_rules.js';
import {PokeSprite,separateUnits,direction8} from '../../shared/poke_kit/poke_sprite.js';
import {initCombatUnit,tickCombatSkills,executeAttackOrUlt,updateCombatFields} from './modules/skill_engine.js';
import {TacticsVfxLayer} from './modules/tactics_hud_vfx.js';

export const teamSize=level=>Math.min(6,level+2);
export const limitAt=level=>Math.min(30,15+(level-1)*4);
export const price=team=>team.reduce((s,u)=>s+u.cost,0);
export const items=[
  ['突击背心','特攻减伤 35%'],
  ['讲究眼镜','特攻伤害提高 35%'],
  ['剩饭','每秒回复 1.6% 体力'],
  ['气势披带','首次致命伤保留 1 点体力'],
  ['生命宝珠','伤害提高 32%，出手消耗 2% 体力'],
  ['讲究头带','物攻伤害提高 35%']
];
let currentEvoData=null;
export function setBattleEvoData(evo){
  currentEvoData=evo||null;
  items.length=6;
  for(const spec of Object.values(currentEvoData?.extraItems??{})){
    if(spec&&spec.enabled!==false&&spec.name&&!items.some(x=>x[0]===spec.name)){
      items.push([spec.name,spec.desc||spec.name,spec]);
    }
  }
}
export const field={width:1152,height:536,rear:162,aura:142,weather:195};
export const bounds={left:44,right:1108,top:128,bottom:498};
export const basicPower=14;
const elements={'0080':'超能力','0727':'恶','0149':'一般','0279':'飞行'};
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const clampMult=(v,lo=.75,hi=1.35)=>Number.isFinite(v)?clip(v,lo,hi):1;
export const weatherNames={rain:'降雨',sun:'日照',sand:'沙暴',snow:'降雪',grassy:'青草场地'};
const auraKinds=['rain','sun','sand','snow'];
function skillFor(entry){
  const {tags,types}=entry;
  if(tags.includes('spore_cc'))return '蘑菇孢子';
  if(tags.includes('tailwind')||tags.some(t=>t.endsWith('_aura')))return '顺风';
  if(types.some(t=>['草','毒','幽灵'].includes(t)))return '寄生种子';
  if(types.includes('妖精'))return '魅惑之声';
  if(types.includes('电')||types.includes('超能力'))return '电磁波';
  return entry.range<90?'突袭':'能量弹';
}

export function profile(entry,levelMult=1,evoData=currentEvoData) {
  const id=entry.dex_id;
  const evo=evoData??currentEvoData;
  const tuning=evo?.speciesTuning?.[id]??null;
  const rawBase=entry.raw_base_stats??entry.base_stats;
  const tunedBase=tuning?{
    hp:Math.max(20,Math.round(rawBase.hp*clampMult(tuning.hpMult??1))),
    attack:Math.max(10,Math.round(rawBase.attack*clampMult(tuning.atkMult??1))),
    defense:Math.max(10,Math.round(rawBase.defense*clampMult(tuning.defMult??1))),
    sp_attack:Math.max(10,Math.round(rawBase.sp_attack*clampMult(tuning.spaMult??1))),
    sp_defense:Math.max(10,Math.round(rawBase.sp_defense*clampMult(tuning.spdMult??1))),
    speed:Math.max(15,Math.round(rawBase.speed*clampMult(tuning.speMult??1)))
  }:entry.base_stats;
  const tunedEntry=tuning?{...entry,base_stats:tunedBase}:entry;
  const {range,tags}=tunedEntry;
  const stats=deriveCombatStats(tunedEntry,{levelMult});
  const {spe,spa,primaryCategory,maxHp,moveSpeed,attackInterval}=stats;
  const melee=range<90;
  const cdMult=clampMult(tuning?.skillCdMult??1,.7,1.35);
  const skillPeriod=600/(70+spe*.45)*cdMult;
  const passive=evo?.speciesPassives?.[id]??entry.passive??null;
  return {stats,physical:primaryCategory==='physical',melee,reach:melee?range+9:range+17,
    speed:moveSpeed,interval:attackInterval,windup:Math.max(.06,.39-spe*.002),
    projectile:melee?0:320+spa*1.8,charge:5.1+spe*.028,max:maxHp,
    weatherSource:auraKinds.find(t=>tags.includes(t+'_aura'))||null,
    grassy:tags.includes('grassy_aura'),intimidates:tags.includes('intimidate'),
    regenerator:tags.includes('regenerator'),durable:tags.includes('tank')||tags.includes('regenerator'),
    passive:passive?{...passive,params:passive.params?{...passive.params}:{}}:null,
    tuning:tuning?{...tuning}:null,
    skill:skillFor(tunedEntry),skillPeriod,ultimateType:entry.ultimate_type||elements[entry.dex_id]||entry.types[0]};
}
const alive=u=>u.life>0;
const living=(list,side)=>list.filter(u=>u.side===side&&alive(u));
export function createBattle(kit,team,enemy,level,feeBonus=0,initialEnergy=0,affix=null,evoData=currentEvoData) {
  const evo=evoData??currentEvoData;
  if(evo&&items.length===6)setBattleEvoData(evo);
  if(team.length!==teamSize(level) || enemy.length!==team.length || price(team)>limitAt(level)+feeBonus)throw Error('阵容费用或人数超限');
  const units=[];
  for (const [side,list] of [team,enemy].entries()) list.forEach(({id,item,cost,levelMult=1},i)=>{
    const entry=kit.units[id].stats;
    const role=profile(entry,side?levelMult:1,evo);
    const lane=i%3;
    const x=(list.length>3?(i<3?258:375):(lane===1?359:244))+(role.melee?37:0);
    const sprite=new PokeSprite(kit,id,{x:side?1152-x:x,y:166+lane*150+(i>=3?26:0),
      scale:kit.units[id].art_height>46?2:3,facing:side?'SW':'SE'});
    const itemData=item!=null?(items[item]?.[2]??null):null;
    Object.assign(sprite,role,{energy:side?0:initialEnergy,side,item,itemData,itemEffect:itemData?.effect??null,
      cost,index:units.length,slot:i,life:role.max,levelMult:side?levelMult:1,cast:null,command:null,
      physicalPenalty:false,weather:null,weatherBy:null,affix:affix??null,hasRetreated:false,
      shield:role.stats.ability==='多重鳞片',usedSash:false,autoAttack:false,inCombat:true,bounds,
      basePower:basicPower*(item===4?1.32:((item===1&&!role.physical)||(item===5&&role.physical))?1.35:1),
      initialSkillCd:1.5+(Number(id)*37%91)/60,sporeRadius:175,vest:item===0,sash:item===3,
      tags:entry.tags,skillRange:role.reach,lastSkill:null,flash:0,hitAt:-99,actedAt:-99,healing:false,
      remain:0,deadTime:0,damage:0,healed:0,label:entry.name_zh,element:entry.types[0],
      ultimate:entry.ultimate,types:entry.types,lock:null,pending:false});
    initCombatUnit(sprite);
    syncState(sprite,0);
    sprite.elapsed=i*91%sprite.clip.duration;
    units.push(sprite);
  });
  const game={level,units,time:0,phase:'ready',shots:[],vfx:new TacticsVfxLayer(),hits:0,ults:0,totalDamage:0,
    affix:affix??null,evoData:evo??null,generation:evo?.generation??0,
    markers:[],events:[],skills:[],metrics:{attacks:0,skills:0,snow:0,sand:0,grassy:0,superEffective:0,immune:0,rain:0,sun:0,penalty:0,shieldHits:0,regenerated:0,rearmed:0,passivesTriggered:0,itemsTriggered:0,affixTriggered:0}};
  game.sides=[units.filter(u=>!u.side),units.filter(u=>u.side)];
  refreshFields(game);
  return game;
}
function syncState(u,t){
  const s=u.statusEffects;
  u.sleepUntil=t+s.sleep;u.hiddenUntil=t+s.hidden;u.windUntil=t+s.tailwind;
  u.slowUntil=t+s.slow;u.guardUntil=t+s.shield;u.nextSkill=t+u.skillCd;
  u.skillPeriod=u.skillCdMax;
}
export function refreshFields(g){
  const out=[];
  updateCombatFields(g.units,out);
  for(const event of out)g.vfx.push(event,g.units);
  const affixCharge=Number(g.affix?.mods?.chargeMult??1);
  for(const u of g.units)if(alive(u)){
    u.chargeRate=u.charge*(u.weather==='rain'&&u.types.some(t=>t==='水'||t==='电')?1.5:1)*affixCharge;
    if(u.terrain)g.metrics.grassy++;
    if(u.weather)g.metrics[u.weather]++;
    if(u.physicalPenalty)g.metrics.penalty++;
  }
}
function heal(g,u,amount){
  if(!alive(u))return;
  const actual=Math.min(u.max-u.life,amount);
  u.life+=actual;u.healed+=actual;
  if(u.life>=u.max&&u.stats.ability==='多重鳞片'&&!u.shield&&u.healing) {
    u.shield=true;g.metrics.rearmed++;g.vfx.add('text',u.x,u.y-u.height-44,.8,{text:'多重鳞片',color:'#98edff',size:16});
  }
}
function processEvents(g,events){
  for(const e of events){
    const a=g.units[e.from],v=g.units[e.to];
    g.vfx.push(e,g.units);
    if(e.type==='skill'){
      g.metrics.skills++;if(a)a.actedAt=g.time;
      g.skills.push({...e,t:g.time});
      if(g.skills.length>64)g.skills.shift();
    }else if(e.type==='passive'){
      g.metrics.passivesTriggered++;
    }else if(e.type==='item'){
      g.metrics.itemsTriggered++;
    }else if(e.type==='attack'||e.type==='ult'){
      if(e.type==='ult')g.ults++;else g.metrics.attacks++;
      if(a){
        a.actedAt=g.time;
        if(a.item===4&&alive(a)&&!['rock_head','magic_guard'].includes(a.passive?.effect))
          a.life=Math.max(Math.min(1,a.life),a.life-a.max*.02);
        if(e.type==='ult'&&['0002','0148'].includes(a.id))
          for(const ally of g.sides[a.side])if(distance(a,ally)<155)heal(g,ally,ally.max*.11);
      }
    }else if(e.type==='damage'){
      if(e.multiplier===0)g.metrics.immune++;
      if(e.multiplier===4)g.metrics.superEffective++;
      if(e.amount>0&&v){
        if(v.shield){v.shield=false;g.metrics.shieldHits++;}
        v.hitAt=g.time;v.flash=.115;if(a)a.damage+=e.amount;g.totalDamage+=e.amount;g.hits++;
        if(v.action!=='attack')v.play('hurt');
        if(!alive(v)){
          v.cast=v.command=null;v.selected=false;v.stop();v.play('hurt');
          g.vfx.add('burst',v.x,v.y-v.height*.35,.46,{color:'#fff8be',r:46});
        }
      }
    }
    if(e.type!=='heal'){
      g.events.push({...e,t:g.time});
      if(g.events.length>128)g.events.shift();
    }
  }
}
export const colors={水:'#55caff',火:'#ff884e',草:'#aeed4f',电:'#ffe352',钢:'#bad4fa',一般:'#fff2d0',龙:'#a98dff',超能力:'#ff92cb',幽灵:'#c293ff',格斗:'#ff6556',恶:'#cd91eb',飞行:'#8aeeed',毒:'#da8cf5',地面:'#e2b478',岩石:'#d3bd8a',虫:'#c5e271',冰:'#95ecff',妖精:'#ffabe7'};
function hit(g,s){
  const a=s.owner;
  a.pending=false;
  const out=[];
  executeAttackOrUlt(a,s.victim,g.sides[a.side],g.sides[1-a.side],s.big,out);
  processEvents(g,out);
}
function release(g,u){
  const {target:v,big}=u.cast;
  u.cast=null;
  if(!alive(v)||v.untargetable)return;
  const shot={owner:u,victim:v,big,color:colors[big?u.ultimateType:u.element],
    x:u.x,y:u.y-u.height*.42,speed:u.projectile};
  if(u.melee){
    if(distance(u,v)<=u.reach+u.radius+v.radius+24)hit(g,shot);
  }else{
    u.pending=true;g.shots.push(shot);
  }
}
export function requestUlt(g,u){
  if(g.phase!=='fight'||u.side||!alive(u)||u.energy<100||!u.tempo||u.pending||u.cast?.big)return false;
  const v=choose(g,u);
  if(!v)return false;
  u.command={kind:'focus',target:v};u.lock=v;
  u.attackCd=0;
  if(u.cast)u.cast.big=true;
  return true;
}
function choose(g,u){
  if(u.command?.kind==='focus') {
    if(alive(u.command.target)&&!u.command.target.untargetable)return u.command.target;
    u.command=null;
  }
  let candidates=living(g.units,1-u.side).filter(v=>!v.untargetable);
  const front=candidates.filter(v=>v.command?.kind!=='rest'&&!(v.command?.x<=field.rear));
  if(u.side&&front.length)candidates=front;
  const type=u.energy>=100?u.ultimateType:u.element;
  const ai=g.evoData?.aiTuning??{};
  const lowHpW=Number(ai.focusLowHpWeight??90);
  const advW=Number(ai.typeAdvantageWeight??32);
  const immW=Number(ai.avoidImmuneWeight??2000);
  const woundedBonus=u.side?Number(ai.focusWoundedBonus??40):0;
  let best,lowest=Infinity;
  for(const v of candidates){
    const {multiplier}=getTypeMultiplier(type,v.types);
    const hpRatio=v.life/v.max;
    const score=distance(u,v)+lowHpW*hpRatio-(u.lock===v?40:0)-(hpRatio<.35?woundedBonus:0)
      -(multiplier===0?-immW:Math.log2(multiplier)*advW);
    if(score<lowest){lowest=score;best=v;}
  }
  return best;
}
function decide(g,u,dt){
  let vx=0,vy=0;
  const go=(p,rate=1)=>{
    const d=distance(p,u);
    if(d>.01){
      const speed=Math.min(u.speed*u.tempo*rate,d/dt);
      vx=(p.x-u.x)*speed/d;vy=(p.y-u.y)*speed/d;
    }
  };
  u.healing=false;
  u.flash=Math.max(0,u.flash-dt);
  u.energy=Math.min(100,u.energy+u.chargeRate*dt*.42);
  if(u.item===2)heal(g,u,u.max*.016*dt);
  if(u.terrain)heal(g,u,u.max*.009*dt);
  const out=[];
  tickCombatSkills(u,g.sides[u.side],g.sides[1-u.side],dt,out);
  processEvents(g,out);
  if(!alive(u))return;
  if(!u.tempo){u.update(dt,0,0);return;}
  const ai=g.evoData?.aiTuning??{};
  if(u.side&&ai.enemyRetreatEnabled&&!u.hasRetreated&&!u.command&&!u.cast&&!u.tags?.includes('tank')&&
     u.life/u.max<=Number(ai.retreatHpThreshold??.30)){
    const nearThreat=living(g.units,0).sort((a,b)=>distance(u,a)-distance(u,b))[0];
    if(nearThreat&&distance(u,nearThreat)<140){
      u.hasRetreated=true;
      u.command={kind:'move',x:clip(u.x+110,field.rear+30,bounds.right-20),
        y:clip(u.y+(u.slot%2?45:-45),bounds.top+12,bounds.bottom-12),
        until:g.time+Number(ai.retreatCooldownSec??.85)};
    }
  }
  if(u.command?.kind==='move'){
    const cmd=u.command;
    if(distance(u,cmd)>5 && g.time<cmd.until) go(cmd);
    else u.command=(!u.side&&cmd.x<=field.rear)?{kind:'rest',since:g.time}:null;
  } else if(u.command?.kind==='rest'){
    if(u.x>field.rear)go({x:field.rear-42,y:u.y});
    else {
      u.remain=Math.max(0,2-(g.time-Math.max(u.command.since,u.hitAt,u.actedAt)));
      if(!u.remain){
        u.healing=true;
        const regen=(u.regenerator?.25:.105)*dt*u.max;
        g.metrics.regenerated+=Math.min(u.max-u.life,regen);
        heal(g,u,regen);
        if(Math.floor(g.time*6)!==Math.floor((g.time-dt)*6))g.vfx.add('plus',u.x+Math.sin(g.time*19)*21,u.y-18,.62,{});
        if(u.life>=u.max)u.command=null;
      }
    }
  } else if (u.cast){
    u.cast.left-=dt*u.tempo;
    if(u.cast.left<=0)release(g,u);
  } else {
    const v=u.lock=choose(g,u);
    if(v){
      const d=distance(u,v),reach=Math.max(u.radius+v.radius+9,u.reach+(u.melee?u.radius+v.radius-36:0));
      if(d>reach)go(v);
      else if(!u.pending&&u.attackCd<=0){
        const big=u.energy>=100;
        u.cast={target:v,big,left:u.windup};
        u.play('attack');
      } else if(!u.melee&&d<reach*.68&&u.attackCd>.19){
        const dx=(u.x-v.x)/Math.max(1,d),dy=(u.y-v.y)/Math.max(1,d);
        go({x:clip(u.x+dx*55,u.side?45:field.rear+8,1106),y:clip(u.y+dy*55,132,492)},.58);
      }
      if(!vx&&!vy)u.facing=direction8(v.x-u.x,v.y-u.y,u.facing);
    }
  }
  u.update(dt,vx,vy);
}
export function order(g,group,p,enemy=null){
  if(g.phase!=='fight')return false;
  const list=group.filter(u=>u.side===0&&alive(u)).sort((a,b)=>a.y-b.y);
  if(!list.length)return false;
  const cols=list.length>3?2:1,rows=Math.ceil(list.length/cols);
  const mid=clip(p.y,bounds.top+(rows-1)*50,bounds.bottom-(rows-1)*50);
  list.forEach((u,i)=>{
    u.cast=null;u.lock=null;u.healing=false;
    const x=clip(p.x+(i%cols-(cols-1)/2)*84,p.x<=field.rear?45:field.rear+5,p.x<=field.rear?field.rear-8:1100);
    const y=mid+(Math.floor(i/cols)-(rows-1)/2)*100;
    u.command=enemy?{kind:'focus',target:enemy}:{kind:'move',x,y,until:g.time+distance(u,{x,y})/u.speed+1.35};
  });
  g.markers=[{x:enemy?.x??p.x,y:enemy?.y??p.y,enemy:!!enemy,life:.65}];
  return true;
}
export function step(g,dt){
  if(g.phase==='ready'){for(const u of g.units)u.update(dt,0,0);return;}
  if(g.phase!=='fight')return;
  g.time+=dt;g.vfx.step(dt);
  const deadCount=[g.sides[0].filter(u=>!alive(u)).length,g.sides[1].filter(u=>!alive(u)).length];
  for(const u of g.units)u.fallenAllies=deadCount[u.side];
  refreshFields(g);
  for(const u of g.units){
    if(alive(u))decide(g,u,dt);
    else u.deadTime+=dt;
  }
  separateUnits(g.units.filter(alive),bounds,5,.8);
  for(const s of g.shots){
    const v=s.victim,dx=v.x-s.x,dy=v.y-v.height*.4-s.y,d=Math.hypot(dx,dy);
    if(d<s.speed*dt+3){hit(g,s);s.done=true;}
    else {s.x+=dx*s.speed*dt/d;s.y+=dy*s.speed*dt/d;}
  }
  g.shots=g.shots.filter(s=>!s.done);
  g.markers=g.markers.filter(e=>(e.life-=dt)>0);
  for(const u of g.units){
    syncState(u,g.time);u.hp=u.life/u.max;
    if(u.tags.includes('multiscale'))u.shield=u.hp===1;
    g.metrics.affixTriggered=Math.max(g.metrics.affixTriggered,u.affixTriggers||0);
  }
  const a=living(g.units,0),b=living(g.units,1);
  if(!a.length||!b.length||g.time>=55){
    const score=list=>list.reduce((n,u)=>n+u.hp,0);
    g.phase=score(a)>score(b)?'won':'lost';
  }
}
