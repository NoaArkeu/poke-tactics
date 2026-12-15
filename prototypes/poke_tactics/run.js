import {buildTacticsPool,getStarterPresets,generateTowerFloor,rollVictoryRewards,setTowerEvoData} from './modules/roster_tower.js';
import {items,price,limitAt,setBattleEvoData} from './battle.js';

let defaultEvoData=null;
export function setRunEvoData(evo){
  defaultEvoData=evo||null;
  setTowerEvoData(evo);
  setBattleEvoData(evo);
}
const resolveEvo=evo=>evo??defaultEvoData;

export const rosterKey=team=>team.map(u=>u.id).sort().join('-');
const member=u=>({...u,item:null});
export function opening(dex,seed,evoData=null){
  const evo=resolveEvo(evoData);
  const presets=getStarterPresets(dex,seed,evo);
  const base=presets.map(p=>p.team.map(member));
  const enemy=generateTowerFloor(1,dex,[],seed,evo).enemies.map(member);
  const pool=buildTacticsPool(dex,evo);
  const rerolled=base.map((team,k)=>{
    const blocked=new Set(team.concat(enemy).map(u=>u.id));
    const choices=pool.all.filter(u=>!blocked.has(u.id));
    const draw=getStarterPresets(dex,seed+'/reroll/'+k,evo)[3].team;
    const result=k===1?[team[0]]:k===2?[team[0],team[1]]:[];
    for(const u of draw.concat(choices)){
      if(result.length===3)break;
      if(!blocked.has(u.id)&&!result.some(v=>u.id===v.id))result.push(member(u));
    }
    return result;
  });
  return {seed,presets,rolls:[base,rerolled],enemy};
}
export function freshRun(dex,recent=[],evoData=null){
  const evo=resolveEvo(evoData);
  for(let n=0;n<64;n++){
    const seed=100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000;
    const run=opening(dex,seed,evo);
    if(!recent.some(p=>p.seed===seed||p.enemy===rosterKey(run.enemy)))return run;
  }
  throw Error('请重新洗牌');
}
export function spoils(dex,seed,level,path,team,enemy,bonus,evoData=null){
  const evo=resolveEvo(evoData);
  const key=seed+'/'+path;
  const rolled=rollVictoryRewards(enemy,team,level,key,evo);
  const candidates=rolled.recruits.map(member);
  const blocked=new Set([...team,...enemy].map(u=>u.id));
  const pool=buildTacticsPool(dex,evo).all.filter(u=>!blocked.has(u.id));
  const index=(seed+level*73+Number(path.slice(-4)))%pool.length;
  candidates.push({...member(pool[index]),wild:true});
  const prizes=rolled.items.map(name=>items.findIndex(i=>i[0]===name));
  if(prizes.includes(-1))throw Error('未知战利品');
  const routes=[1,2].map(kind=>{
    const floor=generateTowerFloor(level+1,dex,team,key+'/'+kind,evo);
    const feeBonus=Math.min(5,bonus+Number(kind===2));
    return {kind,enemy:floor.enemies.map(member),leader:floor.enemies[0].id,feeBonus,
      limit:limitAt(level+1)+feeBonus,energy:kind===1?25:0,affix:floor.affix??null,
      name:floor.theme||(kind===1?'先手路线':'扩编路线'),isBoss:floor.isBoss,levelMult:floor.levelMult,
      perk:kind===1?'全队初始能量 +25':bonus===feeBonus?'费用加成已满':'本局费用上限 +1'};
  });
  return {candidates,prizes,routes,limit:limitAt(level+1)+bonus};
}
export function planReward(team,offer,choice,bag=[]){
  const {recruit,replace,item,owner,route}=choice;
  const next=team.map(u=>({...u})),stash=bag.slice();
  const destination=offer.routes[route];
  const limit=destination?.limit??offer.limit;
  const incoming=offer.candidates[recruit];
  const full=team.length===6;
  const index=full?replace:team.length;
  let warning='';
  if(full&&recruit===-1){ /* keep the current six */ }
  else if(!incoming)warning='选择一只宝可梦';
  else if(full&&!next[index])warning='选择要替换的队员';
  else next[index]={...incoming,levelMult:1,item:next[index]?.item??null};
  if(!warning&&offer.routes.length&&!destination)warning='选择下一层路线';
  if(!warning&&price(next)>limit)warning='费用超限，请换路线或收编对象';
  if(!warning&&!offer.prizes.includes(item))warning='选择一件道具';
  if(!warning&&!next[owner])warning='选择携带道具的队员';
  const slots=next.map(u=>({...u}));
  if(!warning){
    if(next[owner].item!=null)stash.push(next[owner].item);
    next[owner].item=item;
  }
  return {valid:!warning,warning,slots,next,limit,stash,destination};
}
