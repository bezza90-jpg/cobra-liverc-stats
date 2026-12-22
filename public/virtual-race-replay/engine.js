// Eyewitness reconstruction only. LiveRC recorded no crossing for car 10.
// Keep the estimated retirement out of the official laps and results.
export function replayDrivers(race){
 const drivers=race.drivers;
 if(String(race.id)!=='7296186'||String(race.eventId)!=='518558'||
    drivers.some(d=>d.key==='BRUCE'||String(d.id)==='503494'||Number(d.number)===10))return drivers;
 return [...drivers,{id:'503494',name:'Paul "Bruce" Curtis',key:'BRUCE',number:10,
  startPosition:10,finalPosition:10,laps:[],dnf:true,estimatedRetirement:17.1}];
}
export function prepare(driver){
 if(driver.estimatedRetirement)return {...driver,crossings:[0],total:driver.estimatedRetirement,typical:driver.estimatedRetirement};
 let sum=0;const crossings=[0,...driver.laps.map(l=>sum+=l.seconds)];const normal=driver.laps.slice(1).map(l=>l.seconds).sort((a,b)=>a-b);return{...driver,crossings,total:sum,typical:normal[Math.floor(normal.length/2)]||sum};}
export function positionAt(driver,time){const c=driver.crossings,t=Math.max(0,time);if(driver.estimatedRetirement)return {progress:Math.min(1,t/driver.total),completed:0,lap:1,finished:t>=driver.total,lapTime:driver.total};
 if(t>=driver.total)return{progress:driver.laps.length,completed:driver.laps.length,lap:driver.laps.length,finished:true,lapTime:driver.laps.at(-1).seconds};let index=0;while(index+1<c.length&&c[index+1]<=t)index++;const span=c[index+1]-c[index];return{progress:index+(t-c[index])/span,completed:index,lap:index+1,finished:false,lapTime:span};}
export function ordered(drivers,time,pace){
 const grid=d=>Number(d.startPosition||d.number)||Number.MAX_SAFE_INTEGER;
 const rows=drivers.map(d=>{const position=positionAt(d,time);let orderProgress=d.estimatedRetirement&&position.finished?-1:position.progress;if(!position.completed&&!position.finished&&Number.isFinite(d.startFraction)){orderProgress=pace?visualFraction(d,time,pace):d.startFraction+(1-d.startFraction)*position.progress;}return{driver:d,...position,orderProgress};});
 return rows.sort((a,b)=>time<=0?grid(a.driver)-grid(b.driver)||a.driver.finalPosition-b.driver.finalPosition:b.orderProgress-a.orderProgress||a.driver.finalPosition-b.driver.finalPosition);
}
export function finishFraction(driver,drivers,spacing=.006){const order=[...drivers].sort((a,b)=>a.finalPosition-b.finalPosition||a.number-b.number),slot=order.findIndex(item=>item.id===driver.id);return Math.max(1,order.length-slot)*spacing%1;}
export function timeAtProgress(driver,progress){if(progress>driver.laps.length)return null;const i=Math.floor(progress);return i>=driver.laps.length?driver.total:driver.crossings[i]+(progress-i)*(driver.crossings[i+1]-driver.crossings[i]);}
export function raceTimeAtPosition(position){const driver=position.driver,completed=Math.min(position.completed,driver.laps.length);return position.finished?(Number.isFinite(Number(driver.officialTime))?Number(driver.officialTime):driver.total):(driver.crossings[completed]||0);}
export function raceTimingAtPosition(position){if(position.driver.estimatedRetirement)return position.finished?"0 laps · retired":"Start · estimated";const completed=position.finished?position.driver.laps.length:Math.min(position.completed,position.driver.laps.length);return`${completed} / ${raceTimeAtPosition(position).toFixed(2)}`;}
export function lapPerformanceAtPosition(position){if(position.driver.estimatedRetirement)return {lapTime:"—",comparison:"Estimated start only",slow:false};const delta=position.lapTime-position.driver.typical,slow=!position.finished&&position.lap>1&&position.lapTime>position.driver.typical*1.1;return{lapTime:`${position.lapTime.toFixed(3)}s`,comparison:position.lap===1&&!position.finished?'Opening lap':`${delta>=0?'+':''}${delta.toFixed(2)}s${slow?' · slower lap':''}`,slow};}

// Finals approach the first crossing from their grid. Heat runs share a
// simultaneous loop start and use each driver's recorded elapsed lap times.
export function visualFraction(driver,time,pace){
 const opening=driver.estimatedRetirement||driver.laps[0].seconds,t=Math.max(0,time);
 if(t<opening&&Number.isFinite(driver.startFraction)){
  const start=pace.timeAtDistance(driver.startFraction);
  const u=t/opening,ramp=Math.min(.12,1/opening);
  const moving=(u<ramp?u*u/(2*ramp):u-ramp/2)/(1-ramp/2);
  return pace(start+(1-start)*moving);
 }
 return pace(positionAt(driver,t).progress%1);
}
