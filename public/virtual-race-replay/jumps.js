// Decorative lift depends only on route distance, so seeking and exports agree.
// It never changes the timing engine, car heading or centreline position.
export function insidePolygon(point,polygon){
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [ax,ay]=polygon[i],[bx,by]=polygon[j];
  if((ay>point.y)!=(by>point.y)&&point.x<(bx-ax)*(point.y-ay)/(by-ay)+ax)inside=!inside;
 }
 return inside;
}
// Preserve the original 2D replay effect: a fixed-height hop based only on
// the drawn jump zones. The measured gravity model below remains available
// for the 3D replay and its ramp-specific motion.
export function legacyJumpProfile(samples,polygons=[],height=6,features=[]){
 if((!polygons.length&&!features.length)||samples.length<2)return()=>0;
 const intervals=[];let start=null;
 for(let i=0;i<samples.length;i++){
  const active=polygons.some(p=>insidePolygon(samples[i],p));
  if(active&&start===null)start=i;
  if(start!==null&&(!active||i===samples.length-1)){
   const end=active?i:i-1;
   if(end>start)intervals.push([start/(samples.length-1),end/(samples.length-1)]);
   start=null;
  }
 }
 const region=polygon=>{
  const indices=samples.map((point,i)=>insidePolygon(point,polygon)?i:-1).filter(i=>i>=0);
  return indices.length>1?[indices[0]/(samples.length-1),indices.at(-1)/(samples.length-1)]:null;
 };
 const elevated=features.map(feature=>{
  const takeoff=region(feature.takeoff,null,feature.landAtFarEdge),landing=region(feature.landing,null,feature.landAtFarEdge);
  return takeoff&&landing&&landing[0]>takeoff[1]?{takeoff,landing}:null;
 }).filter(Boolean);
 return fraction=>{
  const f=((fraction%1)+1)%1;
  for(const {takeoff,landing} of elevated){
   if(f<takeoff[0]||f>landing[1])continue;
   if(f<takeoff[1]){const u=(f-takeoff[0])/(takeoff[1]-takeoff[0]);return height*Math.sin(Math.PI*u/2)**2;}
   if(f<=landing[0])return height;
   const u=(f-landing[0])/(landing[1]-landing[0]);return height*Math.cos(Math.PI*u/2)**2;
  }
  const interval=intervals.find(([a,b])=>f>=a&&f<=b);
  if(!interval)return 0;
  const u=(f-interval[0])/(interval[1]-interval[0]);
  return height*Math.sin(Math.PI*u)**2;
 };
}
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const smooth=t=>t*t*(3-2*t);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function ballisticPeak(startHeight,endHeight,flightTime,gravity){
 const verticalSpeed=(endHeight-startHeight+.5*gravity*flightTime*flightTime)/Math.max(.001,flightTime),peakTime=clamp(verticalSpeed/gravity,0,flightTime);
 return startHeight+verticalSpeed*peakTime-.5*gravity*peakTime*peakTime;
}
function flightTimeForClearance(startHeight,endHeight,flightTime,gravity,minimumPeak){
 if(ballisticPeak(startHeight,endHeight,flightTime,gravity)>=minimumPeak)return flightTime;
 let low=flightTime,high=Math.max(.1,flightTime);
 while(high<4&&ballisticPeak(startHeight,endHeight,high,gravity)<minimumPeak)high*=1.25;
 for(let i=0;i<24;i++){
  const middle=(low+high)/2;
  if(ballisticPeak(startHeight,endHeight,middle,gravity)<minimumPeak)low=middle;else high=middle;
 }
 return high;
}
function surfaceProfile(name,t){
 t=clamp(t,0,1);name=String(name||'').toLowerCase();
 if(name.includes('ground'))return 0;
 if(name.includes('tabletop')&&name.includes('up'))return 1-Math.cos(t*Math.PI/2);
 if(name.includes('tabletop')&&name.includes('down'))return Math.cos(t*Math.PI/2);
 if(name==='broad-ramp')return smooth(t<=.25?t/.25:(1-t)/.75);
 if(name.includes('roller-launch'))return Math.sin(t*Math.PI/2);
 if(name.includes('triple')||name.includes('ripple'))return Math.sin(t*Math.PI*3)**2;
 if(name.includes('roller'))return Math.sin(t*Math.PI);
 if(name.includes('linear')&&name.includes('up'))return t;
 if(name.includes('linear')&&name.includes('down'))return 1-t;
 if(name.includes('kicker'))return smooth(t);
 if(name.includes('up'))return smooth(t);
 if(name.includes('egg')||name.includes('wedge')){
  const rise=name.includes('egg')?.2:.15;
  if(t<=rise)return smooth(t/rise);
  const u=(t-rise)/(1-rise);
  return name.includes('egg')?Math.pow(Math.cos(u*Math.PI/2),1.25):1-smooth(u);
 }
 if(name.includes('down'))return 1-smooth(t);
 if(name.includes('flat')||name.includes('top'))return 1;
 return Math.sin(t*Math.PI)**2;
}
export function jumpProfile(samples,polygons=[],height=6,features=[],options={}){
 const surfaces=options.surfaces||[];
 if((!polygons.length&&!features.length&&!surfaces.length)||samples.length<2)return()=>0;
 const intervals=[];let start=null;
 for(let i=0;i<samples.length;i++){
  const active=polygons.some(p=>insidePolygon(samples[i],p));
  if(active&&start===null)start=i;
  if(start!==null&&(!active||i===samples.length-1)){
   const end=active?i:i-1;
   if(end>start)intervals.push([start/(samples.length-1),end/(samples.length-1)]);
   start=null;
  }
 }
 const region=(polygon,direction,exact=false)=>{
  const indices=samples.map((point,i)=>insidePolygon(point,polygon)?i:-1).filter(i=>i>=0);
  if(!indices.length||(!exact&&indices.length<2))return null;
  const first=indices[0],last=indices.at(-1),reverse=direction&&distance(samples[first],{x:direction[1][0],y:direction[1][1]})<distance(samples[first],{x:direction[0][0],y:direction[0][1]});
  if(!exact)return {from:first/(samples.length-1),to:last/(samples.length-1),reverse};
  function edge(inner,outer){
   if(outer<0||outer>=samples.length)return inner;
   let lo=0,hi=1;const a=samples[inner],b=samples[outer];
   for(let k=0;k<18;k++){const t=(lo+hi)/2;if(insidePolygon({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},polygon))lo=t;else hi=t;}
   return inner+(outer-inner)*(lo+hi)/2;
  }
  return{from:edge(first,first-1)/(samples.length-1),to:edge(last,last+1)/(samples.length-1),reverse};
 };
 const shaped=surfaces.map(surface=>{const interval=region(surface.polygon,surface.direction,!!options.previewPairs);return interval?{...surface,interval}:null;}).filter(Boolean);
 const rollerFlights=shaped.filter(surface=>surface.launchCars).map(surface=>{
  const crest=(surface.interval.from+surface.interval.to)/2,maxDistance=Math.max(.1,Number(surface.maximumFlightDistanceMetres)||2.4),landingFrom=crest+maxDistance/(Number(options.routeLengthMetres)||1),landingTo=Math.max(landingFrom+.0001,surface.interval.to);
  return{name:`${surface.name||'roller'}-flight`,takeoffRange:[surface.interval.from,crest],landingRange:[landingFrom,landingTo],takeoffProfile:'roller-launch',landingProfile:'ground',takeoffHeightMm:surface.heightMm,landingHeightMm:0,gravity:Number(surface.gravity)||9.81,speedFlightRatio:Number(surface.speedFlightRatio)||.08,minimumFlightDistanceMetres:Number(surface.minimumFlightDistanceMetres)||.72,maximumFlightDistanceMetres:maxDistance};
 });
 const elevated=[...features,...rollerFlights].map(feature=>{
  const takeoff=Array.isArray(feature.takeoffRange)?{from:Number(feature.takeoffRange[0]),to:Number(feature.takeoffRange[1]),reverse:false}:region(feature.takeoff,null,!!options.previewPairs),landing=Array.isArray(feature.landingRange)?{from:Number(feature.landingRange[0]),to:Number(feature.landingRange[1]),reverse:false}:region(feature.landing,null,!!options.previewPairs);
  if(!takeoff||!landing)return null;
  const kicker=feature.landAtFarEdge===true;
  if(kicker&&landing.to<takeoff.from)landing={...landing,from:landing.from+1,to:landing.to+1};
  if(landing.from<takeoff.to-.00001)return null;
  if(!kicker)return {...feature,takeoff,landing};
  // Fit one continuous arc above every board from the lip to the final edge.
  const span=landing.to-takeoff.to,start=feature.takeoffHeightMm/1000,end=surfaceProfile(feature.landingProfile,1)*feature.landingHeightMm/1000;
  let arc=.12;
  for(const surface of shaped){
   let {from,to}=surface.interval;
   if(to<takeoff.to&&landing.to>1){from++;to++;}
   if(to<=takeoff.to||from>=landing.to)continue;
   for(let i=0;i<=64;i++){
    const u=i/64,t=(from+u*(to-from)-takeoff.to)/span;
    if(t<=0||t>=1)continue;
    const z=surfaceProfile(surface.profile,surface.interval.reverse?1-u:u)*surface.heightMm/1000;
    arc=Math.max(arc,(z-start*(1-t)-end*t)/(4*t*(1-t))+.06);
   }
  }
  return {...feature,takeoff,landing,arc,end};
 }).filter(Boolean);
 const routeLengthMetres=Number(options.routeLengthMetres)||1,referenceHeightMetres=(Number(options.referenceHeightMm)||323)/1000,pixelsPerMetre=height/referenceHeightMetres;
 // One trajectory owns the entire combination, including any intermediate boards.
 const flights=[];
 const rounded=(options.previewPairs?shaped:[]).filter(s=>/egg|wedge/.test(s.profile)).sort((a,b)=>a.interval.from-b.interval.from);
 const crest=s=>s.profile.includes('egg')?.2:.15;
 const at=(s,u)=>s.interval.from+(s.interval.to-s.interval.from)*u;
 for(let i=1;i<rounded.length;i++){
  const a=rounded[i-1],b=rounded[i],gap=(b.interval.from-a.interval.to)*routeLengthMetres;
  if(!a.interval.reverse||b.interval.reverse||gap<0||gap>2.4)continue;
  const from=at(a,1-crest(a)),to=at(b,crest(b));
  const h=a.heightMm/1000,k=b.heightMm/1000;
  flights.push({from,to,height:t=>h+(k-h)*smooth(t)+.085*16*t*t*(1-t)*(1-t)});
 }
 for(const jump of (options.previewPairs?elevated:[])){
  if(jump.arc===undefined||jump.landingProfile!=='linear-down')continue;
  const {takeoff,landing}=jump,from=takeoff.to,to=landing.from+.52*(landing.to-landing.from);
  const h=jump.takeoffHeightMm/1000,k=jump.landingHeightMm/1000;
  // Match the kicker tangent at launch, then ease onto the slope at touchdown.
  const rise=Math.min(.52,h*Math.PI/2/(takeoff.to-takeoff.from)/routeLengthMetres);
  const span=(to-from)*routeLengthMetres,fall=k/(landing.to-landing.from)/routeLengthMetres;
  const height=t=>h+(.48*k-h)*smooth(t)+span*t*(1-t)*(rise*(1-t)+fall*t);
  flights.push({from,to,height,takeoff,landing,h,k});
 }
 const heightAt=(fraction,speedMps=8)=>{
  const f=((fraction%1)+1)%1;
  for(const flight of flights){
   const {from,to,height,takeoff,landing,h,k}=flight;
   const pos=to>1&&f<takeoff?.from?f+1:f;
   if(pos>=from&&pos<=to)return height((pos-from)/(to-from))*pixelsPerMetre;
   if(takeoff&&pos>=takeoff.from&&pos<from)return h*(1-Math.cos(Math.PI/2*(pos-takeoff.from)/(from-takeoff.from)))*pixelsPerMetre;
   if(landing&&pos>to&&pos<=landing.to)return k*(landing.to-pos)/(landing.to-landing.from)*pixelsPerMetre;
  }
  for(const feature of elevated){
   const {takeoff,landing}=feature,position=landing.to>1&&f<takeoff.from?f+1:f;
   if(position<takeoff.from||position>landing.to)continue;
   if(feature.arc!==undefined&&position>=takeoff.to){
    const t=(position-takeoff.to)/(landing.to-takeoff.to);
    const seconds=(landing.to-takeoff.to)*routeLengthMetres/clamp(speedMps,2,25);
    const arc=Math.max(feature.arc,9.81*seconds*seconds/8);
    return (feature.takeoffHeightMm/1000*(1-t)+feature.end*t+4*arc*t*(1-t))*pixelsPerMetre;
   }
   const takeoffHeight=Number(feature.takeoffHeightMm),landingHeight=Number(feature.landingHeightMm),startHeight=(Number.isFinite(takeoffHeight)?takeoffHeight:217)/1000,endHeight=(Number.isFinite(landingHeight)?landingHeight:startHeight*1000)/1000;
   const profileName=String(feature.takeoffProfile||feature.name||'').toLowerCase();
   if(f<takeoff.to){const u=(f-takeoff.from)/(takeoff.to-takeoff.from),takeoffShape=profileName.includes('roller')?'roller-launch':profileName.includes('tabletop')?profileName:'kicker';return surfaceProfile(takeoffShape,u)*startHeight*pixelsPerMetre;}
   const landingName=String(feature.landingProfile||'').toLowerCase(),isKicker=profileName.includes('kicker'),isTabletop=profileName.includes('tabletop'),roundedLander=landingName.includes('egg')||landingName.includes('wedge'),rise=landingName.includes('egg')?.2:.15,landNearEnd=isTabletop||feature.landingAtEnd,landingInset=Math.max(0,Number(feature.landingInsetMetres)||(isTabletop?.2:0)),touchdownProgress=Number(feature.touchdownProgress),hasTouchdownProgress=feature.touchdownProgress!==null&&feature.touchdownProgress!==undefined&&Number.isFinite(touchdownProgress),speed=clamp(Number(speedMps)||8,2,25),gravity=Number(feature.gravity)||Number(options.gravity)||9.81,launchRatio=Math.max(0,Number(feature.speedFlightRatio)||0),naturalTime=launchRatio?(speed*launchRatio+Math.sqrt((speed*launchRatio)**2+2*gravity*Math.max(0,startHeight-endHeight)))/gravity:0,naturalGap=speed*naturalTime,dynamicGap=launchRatio?clamp(naturalGap,Number(feature.minimumFlightDistanceMetres)||0,Number(feature.maximumFlightDistanceMetres)||Infinity):0,flightEnd=launchRatio?Math.min(landing.from,takeoff.to+dynamicGap/routeLengthMetres):hasTouchdownProgress?landing.from+(landing.to-landing.from)*clamp(touchdownProgress,0,1):landNearEnd?Math.max(landing.from,landing.to-landingInset/routeLengthMetres):roundedLander?landing.from+(landing.to-landing.from)*rise:landing.from;
   if(f<=flightEnd){
    const landingProgress=(flightEnd-landing.from)/Math.max(.000001,landing.to-landing.from),followsLandingProfile=isTabletop||landingName.includes('linear'),targetHeight=followsLandingProfile?surfaceProfile(feature.landingProfile||'down',landingProgress)*endHeight:endHeight,gap=(flightEnd-takeoff.to)*routeLengthMetres,x=(f-takeoff.to)*routeLengthMetres,viewScale=Math.max(1,Number(options.flightTimeScale)||1),specifiedScale=Number(feature.flightTimeScale),featureScale=specifiedScale>0?Math.max(.4,specifiedScale):isKicker?Math.max(1,Number(options.kickerFlightTimeScale)||1):isTabletop?Math.max(1,Number(options.tabletopFlightTimeScale)||1):1,minimumClearance=Math.max(0,Number(feature.minimumClearanceMetres)||(isTabletop?Number(options.tabletopMinimumClearanceMetres)||0:0)),baseFlightTime=gap/speed*viewScale*featureScale,flightTime=minimumClearance?flightTimeForClearance(startHeight,targetHeight,baseFlightTime,gravity,Math.max(startHeight,endHeight)+minimumClearance):baseFlightTime,time=x/Math.max(.001,gap)*flightTime;
    const verticalSpeed=(targetHeight-startHeight+.5*gravity*flightTime*flightTime)/Math.max(.001,flightTime);
    return Math.max(0,startHeight+verticalSpeed*time-.5*gravity*time*time)*pixelsPerMetre;
   }
   const u=(f-landing.from)/(landing.to-landing.from);return surfaceProfile(feature.landingProfile||'down',u)*endHeight*pixelsPerMetre;
  }
  for(const surface of shaped){
   const {from,to,reverse}=surface.interval;if(f<from||f>to)continue;
   let u=(f-from)/(to-from);if(reverse)u=1-u;
   return surfaceProfile(surface.profile,u)*(Number(surface.heightMm)||referenceHeightMetres*1000)/1000*pixelsPerMetre;
  }
  const interval=intervals.find(([a,b])=>f>=a&&f<=b);
  if(!interval)return 0;
  const u=(f-interval[0])/(interval[1]-interval[0]);
  return height*Math.sin(Math.PI*u)**2;
 };
 heightAt.kickerFlights=options.previewPairs && flights.length ? flights.map(({from,to})=>({lip:from,end:to})) : elevated.filter(feature=>feature.arc!==undefined).map(feature=>({lip:feature.takeoff.to,end:feature.landing.to}));
 return heightAt;
}
