// Reconstruct a repeatable trajectory from the photographed side elevations.
export function racestarMotion(viewer,design){
  const count=4096,length=viewer.scene.routeLength,step=length/count;
  const supported=new Uint8Array(count),table=new Uint8Array(count);
  const hits=new Map();
  const heights=Float64Array.from({length:count},(_,i)=>{
    const p=viewer.routeAt(i/count);
    let height=0;
    for(const item of design.items){
      const a=item.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      const dx=p.x-item.x,dy=p.y-item.y;
      if(Math.abs(dy*c-dx*s)>item.racestar.width/2)continue;
      for(const {offset,samples} of item.racestar.sections){
        const x=dx*c+dy*s-offset;
        if(x<0||x>samples.at(-1)[0])continue;
        const id=item.key+'|'+offset;
        if(!hits.has(id))hits.set(id,{samples,points:[]});
        hits.get(id).points.push({i,x});
        supported[i]=1;
        if(item.key==='racestar_rostrum')table[i]=1;
        for(let j=1;j<samples.length;j++){
          const [b,hb]=samples[j],[a,ha]=samples[j-1];
          if(x<=b){height=Math.max(height,ha+(hb-ha)*(x-a)/(b-a));break;}
        }
      }
    }
    return height;
  });
  function interpolate(values,f){
    const index=((f%1+1)%1)*count,i=Math.floor(index);
    return values[i]+(values[(i+1)%count]-values[i])*(index-i);
  }
  // Use the photographed lip and the far downslope as the limits of each
  // flight. Changing lap speed cannot move the landing
  // into another lane or start a jump on the approach.
  const extra=new Float64Array(count);
  const inJump=Uint8Array.from(supported);
  function span(fromKey,fromOffset,toKey,toOffset,clearance,deck=false){
    const from=hits.get(fromKey+'|'+fromOffset),to=hits.get(toKey+'|'+toOffset);
    if(!from||!to)return;
    const crest=s=>Math.max(...s.map(p=>p[1]));
    const firstTop=from.samples.find(p=>p[1]===crest(from.samples))[0];
    const lastTop=to.samples.filter(p=>p[1]===crest(to.samples)).at(-1)[0];
    const end=to.samples.at(-1)[0];
    const last=deck?lastTop:lastTop+.86*(end-lastTop);
    const nearest=(section,x)=>section.points.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b).i;
    const a=nearest(from,firstTop),b=nearest(to,last);
    const steps=(b-a+count)%count;
    if(!steps||steps*step>10)return;
    for(let k=1;k<steps;k++){
      const i=(a+k)%count,t=k/steps;
      const line=heights[a]+(heights[b]-heights[a])*t;
      const arc=deck?Math.sin(Math.PI*t)**2:4*t*(1-t);
      extra[i]=Math.max(0,line+clearance*arc-heights[i]);
      inJump[i]=1;
    }
  }
  span('racestar_back_first',0,'racestar_back_second',0,.30);
  span('racestar_takeoff',0,'cnc_egg',0,.24);
  span('racestar_kicker_landing',0,'racestar_kicker_landing',2.4,.32);
  span('racestar_carpeted_step',0,'racestar_carpeted_step',2.08,.10);
  span('racestar_central',0,'racestar_central',0,.07);
  span('racestar_loop_roller',0,'racestar_loop_roller',0,.065);
  span('racestar_rostrum',0,'racestar_rostrum',0,.035,true);
  return {onRamp:f=>interpolate(inJump,f)>0,onTable:f=>interpolate(table,f)>0,
    surface:f=>interpolate(heights,f),
    flight:f=>interpolate(heights,f)+interpolate(extra,f)};
}
