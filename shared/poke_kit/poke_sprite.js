// Canvas pixels, +x right, +y down. Time steps are seconds, sheet durations milliseconds.
export const directions = Object.freeze(['E','SE','S','SW','W','NW','N','NE']);
export function direction8(vx, vy, previous='S') {
  if (Math.hypot(vx,vy)<0.001) return previous;
  return directions[(Math.round(Math.atan2(vy,vx)*4/Math.PI)+8)%8];
}
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const actions = ['idle','walk','attack','hurt'];
const duration = a => a.durations_ms.reduce((s,t)=>s+t,0);

export async function loadKit({base, manifest, dex, images, ids}={}) {
  const root = base ? new URL(base,document.baseURI) : images ? null : new URL('./',import.meta.url);
  async function read(name) {
    const res = await fetch(new URL(name,root));
    if (!res.ok) throw new Error(name+' HTTP '+res.status);
    return res.json();
  }
  [manifest,dex] = await Promise.all([manifest??read('sprite_manifest.json'),dex??read('pokedex_base.json')]);
  const cache = new Map(), units = {}, errors=[], missing=[];
  function load(src) {
    if (!cache.has(src)) cache.set(src,(async()=>{
      const img = new Image();
      if (images && !images[src]) throw Error('missing embedded image');
      img.src = images ? images[src] : new URL(src,root).href;
      await img.decode();
      return img;
    })());
    return cache.get(src);
  }
  await Promise.all((ids??Object.keys(manifest.units)).map(async id=>{
    const entry = manifest.units[id], stats = dex.units[id];
    if (!entry || !stats) throw Error('Unknown unit '+id);
    if (entry.source==='missing') {
      missing.push(id);
      return;
    }
    const ready = {};
    await Promise.all(actions.map(async key=>{
      const a=entry.actions[key];
      if (!a) return;
      try {
        const image=await load(a.src);
        if (a.frame_width*a.durations_ms.length!==image.naturalWidth ||
            (1+Math.max(...Object.values(a.rows)))*a.frame_height!==image.naturalHeight ||
            directions.some(d=>!Number.isInteger(a.rows[d]) || a.rows[d]<0) ||
            !a.durations_ms.every(t=>Number.isFinite(t)&&t>0)) throw Error('invalid animation geometry or timing');
        ready[key]={...a,image,duration:duration(a)};
      } catch (e) { errors.push({id,action:key,reason:e.message}); }
    }));
    const safe=ready.walk??ready.idle;
    if (!safe) throw Error(id+' has no decodable walk/idle sheet');
    const fallback={};
    for (const key of actions) {
      ready[key]??=safe;
      if (ready[key].sheet_action!==key) fallback[key]=ready[key].sheet_action;
    }
    const art_height=entry.auto_anchor ? alignToFeet(ready) : entry.art_height;
    units[id]={...entry,label:stats.name_zh,stats,actions:ready,fallback,art_height};
  }));
  return {units,errors,missing:missing.sort(),manifest,dex,imagesLoaded: (await Promise.allSettled(cache.values())).filter(r=>r.status==='fulfilled').length};
}

// Estimate one stable ground line from resting poses. Action poses retain
// frame-centre offsets, so raised feet do not pull a jumping sprite down.
function alignToFeet(ready) {
  const base=ready.idle;
  const w=base.frame_width, h=base.frame_height;
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingEnabled=false;
  const bottoms=[],heights=[];
  for (const row of new Set(Object.values(base.rows))) {
    for(let i=0;i<base.durations_ms.length;i++) {
      g.clearRect(0,0,w,h);
      g.drawImage(base.image,i*w,row*h,w,h,0,0,w,h);
      const rgba=g.getImageData(0,0,w,h).data;
      let lo=h,hi=-1;
      for(let p=3;p<rgba.length;p+=4) if(rgba[p]>=64) {
        const y=Math.floor(p/(4*w));lo=Math.min(lo,y);hi=Math.max(hi,y);
      }
      if(hi>=lo){bottoms.push(hi+1);heights.push(hi-lo+1);}
    }
  }
  if(!bottoms.length) throw Error('Empty resting frames');
  bottoms.sort((a,b)=>a-b);
  const offset=bottoms[Math.floor(bottoms.length/2)]-Math.floor(h/2);
  for(const sheet of Object.values(ready))
    sheet.anchor=[Math.floor(sheet.frame_width/2),Math.floor(sheet.frame_height/2)+offset];
  return Math.max(...heights);
}

// Static front artwork faces right. Mirror around the foot pivot, leaving
// shadows, selection and collision positions independent of the pose.
const whiteMasks=new WeakMap();
function drawStatic(c,u,x,y,flash){
  const a=u.clip,img=a.image,s=u.scale,t=u.elapsed/a.duration;
  const walk=u.action==='walk'?Math.abs(Math.sin(t*Math.PI*2)):0;
  const hit=u.action==='attack'?Math.sin(t*Math.PI)**2:0;
  const dx=u.facing.includes('E')?1:u.facing.includes('W')?-1:0;
  const dy=u.facing.includes('S')?1:u.facing.includes('N')?-1:0;
  const w=Math.round(a.frame_width*s*(1+.14*hit));
  const h=Math.round(a.frame_height*s*(1-.08*hit));
  c.save();
  c.translate(x+Math.round(dx*hit*8*s),y+Math.round((dy*hit*5-walk*2.5)*s));
  if(dx<0)c.scale(-1,1);
  const left=-Math.round(a.anchor[0]*w/a.frame_width),top=-Math.round(a.anchor[1]*h/a.frame_height);
  c.drawImage(img,left,top,w,h);
  const alpha=Math.max(flash,u.action==='hurt'?.92*(1-t):0);
  if(alpha>0){
    if(!whiteMasks.has(img)){
      const mask=document.createElement('canvas');
      mask.width=a.frame_width;mask.height=a.frame_height;
      const g=mask.getContext('2d');g.drawImage(img,0,0);
      g.globalCompositeOperation='source-in';g.fillStyle='white';g.fillRect(0,0,mask.width,mask.height);
      whiteMasks.set(img,mask);
    }
    c.globalAlpha*=alpha;c.drawImage(whiteMasks.get(img),left,top,w,h);
  }
  c.restore();
}

export class PokeSprite {
  constructor(kit,id,{x=0,y=0,scale=2,facing='S',hp=1,energy=0,selected=false}={}) {
    if (!kit.units[id] || !directions.includes(facing)) throw Error('Invalid unit or direction');
    this.data=kit.units[id];
    Object.assign(this,{id,x,y,hp,energy,selected,facing,scale});
    this.speed=this.data.stats.move_speed;
    this.vx=this.vy=this.elapsed=0;
    this.target=null;
    this.action='idle';
  }
  set scale(value) {
    if (!Number.isInteger(value)||value<1) throw RangeError('scale must be a positive integer');
    this._scale=value;
  }
  get scale(){ return this._scale; }
  get radius(){ return Math.max(this.data.stats.collision_radius,Math.ceil(this.data.art_height*0.43))*this.scale; }
  get height(){ return this.data.art_height*this.scale; }
  get clip(){ return this.data.actions[this.action]; }
  get frame(){
    let t=this.elapsed;
    const durations=this.clip.durations_ms;
    for (let i=0;i<durations.length;i++) {
      if (t<durations[i]) return i;
      t-=durations[i];
    }
    return durations.length-1;
  }
  play(action) {
    if (!actions.includes(action)) throw RangeError('Unknown action '+action);
    this.action=action;
    this.elapsed=0;
  }
  moveTo(x,y) {
    this.target={x,y};
    this.closest=Infinity;
    this.stalled=0;
  }
  stop() { this.target=null; this.vx=this.vy=0; }
  // Supply velocity directly, or omit both components for target following.
  update(dt,vx,vy) {
    if (!Number.isFinite(dt)||dt<0) throw RangeError('dt in seconds');
    if (vx!==undefined || vy!==undefined) {
      this.target=null;
      this.vx=vx??0; this.vy=vy??0;
    } else if (this.target) {
      const dx=this.target.x-this.x,dy=this.target.y-this.y,d=Math.hypot(dx,dy);
      if (d<0.7) {
        Object.assign(this,this.target);
        this.stop();
      } else {
        const v=Math.min(this.speed,d*9);
        const w=1-Math.exp(-dt*18);
        this.vx+=(dx/d*v-this.vx)*w;
        this.vy+=(dy/d*v-this.vy)*w;
        if (Math.hypot(this.vx,this.vy)*dt>=d) {
          this.vx=dx/dt; this.vy=dy/dt;
        }
      }
    }
    this.x+=this.vx*dt;
    this.y+=this.vy*dt;
    const normal=Math.hypot(this.vx,this.vy)>0.001?'walk':'idle';
    this.facing=direction8(this.vx,this.vy,this.facing);
    this.elapsed+=dt*1000;
    if (this.action==='hurt'||this.action==='attack') {
      if (this.elapsed<this.clip.duration) return;
      this.play(normal);
    } else if (this.action!==normal) this.play(normal);
    this.elapsed%=this.clip.duration;
  }
  contains(x,y) {
    return Math.abs(x-this.x)<=Math.max(this.radius*0.83,10*this.scale) &&
           y>=this.y-this.height && y<=this.y+4*this.scale;
  }
  draw(ctx,{bars=true,shadow=true,ring=this.selected,flash=0}={}) {
    const {clip:a,scale:s}=this, x=Math.round(this.x),y=Math.round(this.y);
    const w=a.frame_width,h=a.frame_height;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    function ellipse(rx,ry) {
      ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    }
    if (shadow) {
      ellipse(s*9,s*3);
      ctx.fillStyle='rgba(19,50,43,.32)';ctx.fill();
    }
    if (ring) {
      ellipse(s*12,s*5);
      ctx.lineWidth=5;ctx.strokeStyle='#214b49';ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle='#fffb91';ctx.stroke();
    }
    if(this.data.static)drawStatic(ctx,this,x,y,flash);
    else ctx.drawImage(a.image,this.frame*w,a.rows[this.facing]*h,w,h,
                  x-a.anchor[0]*s,y-a.anchor[1]*s,w*s,h*s);
    if (bars) {
      const bw=s*12,bx=x-bw/2,by=y-this.height-10;
      ctx.fillStyle='#1f3941'; ctx.fillRect(bx-2,by-2,bw+4,10);
      ctx.fillStyle=this.hp>0.3?'#6ffc9f':'#ff815a';
      ctx.fillRect(bx,by,Math.round(bw*clamp(this.hp,0,1)),3);
      ctx.fillStyle='#6be2ff';
      ctx.fillRect(bx,by+4,Math.round(bw*clamp(this.energy,0,1)),2);
      if (ring) {
        ctx.fillStyle='#fff693';
        ctx.fillRect(bx-3,by-5,bw+6,2);
      }
    }
    ctx.restore();
  }
}

// Bounds constrain foot positions, independently of transparent sprite padding.
export function separateUnits(units,bounds,passes=4,strength=0.72) {
  for (let pass=0;pass<passes;pass++) {
    for (let i=0;i<units.length;i++) for (let j=0;j<i;j++) {
      const a=units[i],b=units[j],sum=a.radius+b.radius;
      let dx=a.x-b.x,dy=a.y-b.y;
      if (Math.abs(dx)>=sum||Math.abs(dy)>=sum) continue;
      const d=Math.hypot(dx,dy);
      if (d>=sum) continue;
      if (d<1e-6) {
        const phi=(i*31+j)*2.39996;
        dx=Math.cos(phi);dy=Math.sin(phi);
      } else {dx/=d;dy/=d;}
      const shift=(sum-d)*strength;
      // Give a wide unit the right of way when it leaves a crowded row.
      const wideA=a.target && a.radius>b.radius*1.4;
      const wideB=b.target && b.radius>a.radius*1.4;
      const share=wideA?0.025:wideB?0.975:!!a.target===!!b.target?0.5:a.target?0.18:0.82;
      a.x+=dx*shift*share;a.y+=dy*shift*share;
      b.x-=dx*shift*(1-share);b.y-=dy*shift*(1-share);
    }
    if (bounds) for (const u of units) {
      u.x=clamp(u.x,bounds.left,bounds.right);
      u.y=clamp(u.y,Math.max(bounds.top,(u.height??0)+22),bounds.bottom);
    }
  }
}
export function stepUnits(units,dt,bounds) {
  let remaining=clamp(dt,0,0.1);
  while (remaining>1e-7) {
    const h=Math.min(remaining,1/60);
    for (const u of units) {
      if (bounds && u.target) {
        u.target.x=clamp(u.target.x,bounds.left,bounds.right);
        u.target.y=clamp(u.target.y,Math.max(bounds.top,u.height+22),bounds.bottom);
      }
      u.update(h);
    }
    separateUnits(units,bounds);
    // Track progress after solving contacts. At a blocked edge, settle in the
    // closest free space instead of walking in place against another unit.
    for (const u of units) if (u.target) {
      const d=Math.hypot(u.x-u.target.x,u.y-u.target.y);
      if (d<u.closest-0.35) { u.closest=d; u.stalled=0; }
      else u.stalled+=h;
      if ((u.stalled>0.55 && d<u.radius*2.2) || u.stalled>1.45) u.stop();
    }
    remaining-=h;
  }
}
