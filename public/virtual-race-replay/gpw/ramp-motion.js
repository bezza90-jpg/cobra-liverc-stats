// Reconstruct a repeatable trajectory from the photographed side elevations.
export function racestarMotion(viewer,design){
  const count=4096,length=viewer.scene.routeLength,step=length/count;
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
  const trajectories=new Map();
  function trajectory(speed){
    if(trajectories.has(speed))return trajectories.get(speed);
    const values=new Float64Array(count),dt=step/speed;
    let z=0,v=0;
    for(let i=0;i<count*2;i++){
      const k=i%count,previous=z;
      z+=v*dt-4.905*dt*dt;v-=9.81*dt;
      if(z<=heights[k]){z=heights[k];v=(z-previous)/dt;}
      values[k]=z;
    }
    trajectories.set(speed,values);return values;
  }
  return {surface:f=>interpolate(heights,f),flight:(f,speed=6)=>{
    const s=Math.max(2,Math.min(25,speed)),lo=Math.floor(s);
    const a=interpolate(trajectory(lo),f),b=interpolate(trajectory(Math.ceil(s)),f);
    return a+(b-a)*(s-lo);
  }};
}
