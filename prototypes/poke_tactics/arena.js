import {field,colors,weatherNames} from './battle.js';

function scenery(){
  const base=document.createElement('canvas');base.width=576;base.height=268;
  const c=base.getContext('2d',{alpha:false});
  const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h);};
  let seed=85;
  const rnd=m=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)%m;
  r(0,0,576,268,'#78be83');
  for(let x=0;x<576;x+=72)r(x,0,36,268,'#80c588');
  for(let i=0;i<900;i++){
    const x=rnd(576),y=rnd(268),col=rnd(2)?'#93cd8d':'#6eb67e';
    r(x,y,2,1,col);r(x+2,y-1,1,1,col);
    if(i%3===0)r(x-1,y-1,1,1,col);
  }
  const chalk='#bbdd9d';
  r(14,41,548,1,chalk);r(14,253,548,1,chalk);r(14,41,1,212,chalk);r(561,41,1,212,chalk);
  r(287,41,2,212,'#add797');
  for(const radius of [57,54,14])for(let i=-radius;i<=radius;i++){
    const j=Math.round(Math.sqrt(radius*radius-i*i));
    for(const sign of [-1,1]){
      r(287+i,147+sign*j,2,1,chalk);r(287+sign*j,147+i,2,1,chalk);
    }
  }
  for(let i=-32;i<=32;i++){
    const h=Math.max(0,Math.floor((32-Math.abs(i))*.24));
    r(288+i,147-h,1,h*2+1,chalk);r(288-h,147+i,h*2+1,1,chalk);
  }
  r(0,31,81,228,'#14916899');
  for(let y=40;y<257;y+=10)r(80,y,2,6,'#c9ffe0');
  for(let x=0;x<79;x+=8)for(let i=0;i<4;i++){
    r(x+i,43-i,2,1,'#94e2a7');r(x+i,253-i,2,1,'#94e2a7');
  }
  for(let y of [86,198]){
    r(35,y,11,27,'#96dfa9');r(27,y+8,27,11,'#96dfa9');
  }
  // Horizon, stepped ridges, tower stands, banners and white rail.
  r(0,0,576,32,'#96d9e1');
  for(let i=0;i<30;i++){let x=rnd(572),y=rnd(12);r(x,y,18,3,'#d4eff0');r(x+3,y-2,8,2,'#d4eff0');}
  function ridge(x,top,width,color){
    for(let i=-width;i<=width;i+=3){
      let y=top+Math.abs(Math.floor(i/3))*2;
      if(y<31)r(x+i,y,3,31-y,color);
    }
  }
  for(let x=0;x<630;x+=36)ridge(x,3+rnd(10),44,'#6698ae');
  for(let x=-20;x<630;x+=32)ridge(x,10+rnd(6),38,'#44798b');
  function tree(x,y){
    r(x-11,y-6,22,10,'#204f4b');r(x-8,y-10,16,8,'#245b52');r(x-5,y-13,10,9,'#276755');
    r(x-10,y-5,15,5,'#39885c');r(x-6,y-10,10,7,'#48a567');r(x-2,y-12,6,3,'#87c570');
    r(x-7,y-7,5,2,'#83c466');r(x+4,y-5,4,2,'#69af62');
  }
  for(let x=0;x<596;x+=13)tree(x,25+rnd(4));
  r(0,27,576,10,'#426f56');r(0,25,576,8,'#3f5860');r(0,26,576,4,'#9daf9d');r(0,25,576,2,'#f4e4b5');
  for(let x=0;x<576;x+=18){
    r(x,28,1,4,'#556969');r(x,31,9,1,'#78948b');
    if(x%54===0){r(x,22,7,12,'#44565a');r(x+1,23,5,8,'#bfc3a9');r(x,22,7,2,'#fff0cd');}
  }
  for(let x of [44,163,260,316,413,532]){
    const blue=x<288;
    r(x-1,4,2,27,'#394656');r(x-2,3,4,3,'#ffe59c');
    for(let k=0;k<18;k++){
      const offset=k>0?Math.floor(k/8):0;
      r(x+1+k,7+offset,1,11-Math.floor(k/11),blue?'#226796':'#a6454b');
      r(x+1+k,7+offset,1,8,blue?'#60d6ef':'#ff866c');
    }
    r(x+7,9,3,5,'#fff1bc');r(x+6,10,5,3,'#fff1bc');
  }
  for(let x=0;x<580;x+=15)tree(x,274+rnd(3));
  for(let i=0;i<105;i++){
    let x=rnd(573),y=rnd(2)?37+rnd(3):255+rnd(5);
    r(x,y,1,2,'#458151');r(x-1,y,3,1,i%2?'#fff0a5':'#fff5e3');
  }
  return base;
}

export function portrait(kit,id,size=64){
  const c=document.createElement('canvas'); c.width=c.height=size;
  const a=kit.units[id].actions.idle;
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;
  const w=a.frame_width,h=a.frame_height,frame=document.createElement('canvas');
  frame.width=w;frame.height=h;
  const tmp=frame.getContext('2d');tmp.drawImage(a.image,0,a.rows.SE*h,w,h,0,0,w,h);
  const bits=tmp.getImageData(0,0,w,h).data;
  let left=w,right=0,top=h,bottom=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(bits[(y*w+x)*4+3]>32){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const width=right-left+1,height=bottom-top+1;
  const scale=Math.max(width,height)>size?size/Math.max(width,height):Math.floor(size/Math.max(width,height));
  g.drawImage(frame,left,top,width,height,Math.round((size-width*scale)/2),Math.round((size-height*scale)/2),width*scale,height*scale);
  return c.toDataURL();
}
export function painter(canvas){
  const c=canvas.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;
  const bg=scenery();
  const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const ring=(x,y,r,stroke,fill,lw=2,dash=[])=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(fill){c.fillStyle=fill;c.fill();}
    c.strokeStyle=stroke;c.lineWidth=lw;c.setLineDash(dash);c.stroke();c.setLineDash([]);
  };
  function text(t,x,y,col='#fff8dd',size=16,outline='#193642'){
    c.textAlign='center';c.textBaseline='middle';c.font='bold '+size+'px system-ui,sans-serif';
    c.lineJoin='round';c.strokeStyle=outline;c.lineWidth=4;c.strokeText(t,Math.round(x),Math.round(y));
    c.fillStyle=col;c.fillText(t,Math.round(x),Math.round(y));
  }
  const flash=document.createElement('canvas');flash.width=flash.height=480;
  const fc=flash.getContext('2d');fc.imageSmoothingEnabled=false;
  function unit(u,t) {
    const {x,y,height:h}=u;
    if(u.life<=0&&u.deadTime>.35)return;
    c.save();
    if(!u.life)c.globalAlpha=Math.max(0,1-u.deadTime/.35);
    if(u.hiddenUntil>t)c.globalAlpha*=.42;
    if(u.shield||u.guardUntil>t)ring(x,y-h*.46,Math.max(38,h*.62),'#85efff','#47b1ff38',3);
    u.draw(c,{bars:false,flash:u.flash*6});
    if(u.flash>0&&!u.data.static){
      const a=u.clip,w=a.frame_width,H=a.frame_height,s=u.scale;
      fc.clearRect(0,0,w,H);
      fc.drawImage(a.image,u.frame*w,a.rows[u.facing]*H,w,H,0,0,w,H);
      fc.globalCompositeOperation='source-in';fc.fillStyle='#fff';fc.fillRect(0,0,w,H);fc.globalCompositeOperation='source-over';
      c.save();c.globalAlpha=u.flash*6;
      c.drawImage(flash,0,0,w,H,Math.round(x-a.anchor[0]*s),Math.round(y-a.anchor[1]*s),w*s,H*s);c.restore();
    }
    if(!u.life){c.restore();return;}
    const by=Math.max(19,y-h-19),color=u.side?'#ff7f71':'#51f9c7';
    box(x-27,by,54,13,'#192943');box(x-25,by+2,50,5,'#40556b');box(x-25,by+2,50*u.hp,5,color);
    box(x-25,by+8,50*u.energy/100,3,'#81bdff');
    if(u.cost===5)text('★',x-36,by+6,'#ffe172',16);
    if(u.selected) {
      box(x-25,by-5,50,3,'#fff8a0');text('▼',x,by-14,'#fff279',14);
    }
    if(u.windUntil>t)for(let k=0;k<3;k++)box(x-25-k*5,y-8-k*6,13+Math.sin(14*t+k)*7,3,'#bcfeff');
    if(u.sleepUntil>t){
      for(let i=0;i<3;i++)box(x+16+i*6,y-h*.55-i*7+4*Math.sin(5*t+i),5,5,'#eeff90');
    }
    let label=u.sleepUntil>t?'睡眠 '+(u.sleepUntil-t).toFixed(1)+'s':u.hiddenUntil>t?'隐匿':u.slowUntil>t?'减速 ↓':u.physicalPenalty?'ATK↓':u.healing?'回复中':u.command?.kind==='rest'?Math.ceil(u.remain)+' 秒':u.shield?'多重鳞片':weatherNames[u.weatherSource]||(u.grassy?'青草场地':u.intimidates?'威吓':u.windUntil>t?'顺风 ↑':'');
    if(label)text(label,x,by-(u.selected?30:12),u.physicalPenalty?'#ffad95':u.healing?'#acffb9':u.weatherSource==='rain'||u.shield?'#a0ecff':'#fff3af',14);
    if(u.cast){
      const p=1-u.cast.left/u.windup;
      box(x-19,y+12,p*38,3,u.cast.big?'#fff176':'#f7ead4');
    }
    c.restore();
  }
  function backdrop(g,t){
    c.drawImage(bg,0,0,field.width,field.height);
    text('脱战区',81,282,'#e3ffe6',22,'#1d7256');text('停留 2 秒回复',81,310,'#d4ffdf',15,'#1d7256');
    g.vfx.drawAuras(c,field,t);
  }
  return (g,view,t)=>{
    backdrop(g,t);
    for(const m of g.markers)ring(m.x,m.y,12+(1-m.life)*18,m.enemy?'#ff5248':'#fff49e',null,3);
    for(const u of g.units.slice().sort((a,b)=>a.y-b.y))unit(u,g.time);
    for(const s of g.shots){
      const n=s.big?10:6;
      const dx=s.victim.x-s.x,dy=s.victim.y-s.victim.height*.4-s.y,d=Math.max(1,Math.hypot(dx,dy));
      for(let k=3;k>=0;k--){
        const b=n-k;box(s.x-dx/d*k*6-b,s.y-dy/d*k*6-b,b*2,b*2,s.color+(k?'aa':'ff'));
      }
      box(s.x-n*.45,s.y-n*.45,n,n,'#ffffe6');
    }
    g.vfx.draw(c,field,g.units);
    if(view.drag){
      const {a,b}=view.drag;
      box(a.x,a.y,b.x-a.x,b.y-a.y,'#fff6bc44');
      c.strokeStyle='#fff8a0';c.lineWidth=2;c.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if(view.slow){
      const grad=c.createRadialGradient(576,268,118,576,268,585);
      grad.addColorStop(0,'#17357800');grad.addColorStop(1,'#102b6488');
      c.fillStyle=grad;c.fillRect(0,0,1152,536);c.strokeStyle='#89ddff';c.lineWidth=10;c.strokeRect(0,0,1152,536);
      text('战术慢动作   ×0.25',576,43,'#ccefff',20);
    }
  };
}
