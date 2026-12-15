// Offline sandbox layout for the expanded roster. All positions are foot coordinates.
const bounds={left:76,right:1716,top:148,bottom:960};
const byId=id=>document.getElementById(id);
const labels={walk:'行走',idle:'待机',attack:'攻击',hurt:'受击'};
const compass={S:'南',SW:'西南',W:'西',NW:'西北',N:'北',NE:'东北',E:'东',SE:'东南'};
const layoutOrder=kit=>Object.keys(kit.dex.units).sort((a,b)=>
  Number(kit.units[b]?.art_height>44)-Number(kit.units[a]?.art_height>44)||a.localeCompare(b));
function layoutSlot(i,n){
  const cols=Math.ceil(Math.sqrt(n*1.65)),rows=Math.ceil(n/cols),r=Math.floor(i/cols);
  const count=Math.min(cols,n-r*cols);
  return {x:896+(i%cols-(count-1)/2)*Math.min(136,1640/Math.max(1,cols-1)),
    y:168+r*792/Math.max(1,rows-1)};
}
function formation(group,x,y){
  const n=group.length,cols=Math.ceil(Math.sqrt(n*1.65)),rows=Math.ceil(n/cols);
  const sx=Math.min(group[0].scale*48,1640/Math.max(1,cols-1));
  const sy=Math.min(group[0].scale*45,800/Math.max(1,rows-1));
  const dx=(cols-1)*sx/2,dy=(rows-1)*sy/2;
  x=clamp(x,bounds.left+dx,bounds.right-dx);y=clamp(y,bounds.top+dy,bounds.bottom-dy);
  const center={x,y};
  group.sort((a,b)=>a.y-b.y);
  for(let r=0;r<rows;r++){
    const row=group.slice(r*cols,(r+1)*cols).sort((a,b)=>a.x-b.x);
    row.forEach((u,i)=>{
      u.moveTo(x+(i-(row.length-1)/2)*sx,y+r*sy-dy);
      u.orderCenter=center;
    });
  }
  return {x,y,age:0};
}
