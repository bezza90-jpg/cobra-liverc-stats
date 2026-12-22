import {avatarThumbnailPath,replayAvatarClass,gpwLivery} from './avatar-colours.js?v=gpw-shells';
import {paintGpwCar} from './gpw/car-paint.js?v=white-tail';
import {switchReplay,resumeReplay} from './view-switch.js';
import {gpwBackdrop,gpwReplayRoute} from './gpw/backdrop.js?v=gpw-smooth';
import {racestarMotion} from './gpw/ramp-motion.js?v=gpw-bounded-jumps';
import {canonicalDriverKey} from '../assets/driver-identity.js';
import {renderLapCharts} from '../assets/lap-charts.js?v=20261026-native-share';
import {downloadReplayVideo,recordingFormat} from './replay-export.js';
import {paceMap,gpwRacePace} from './pace.js?v=gpw-shared-clock';
import {legacyJumpProfile} from './jumps.js?v=20261020-original-2d-jumps-1';
import {renderPlan,planPoint,routePath,straightFor,gridPositions,routePoint} from './track-layouts.js?v=20261017-finals-grid';
import {trackPlanFromDesign,hasMeasuredJumpMotion} from './track-designs.js?v=20261102-loop-start';
if(window.self!==window.top)document.documentElement.classList.add('embedded');
import {replayDrivers,prepare,ordered,timeAtProgress,visualFraction,raceTimingAtPosition,lapPerformanceAtPosition} from './engine.js?v=opening-retirement-1';
const $=id=>document.getElementById(id),svgNS='http://www.w3.org/2000/svg';
const palette=['#85ed40','#56d7ff','#ffca53','#ff7eb1','#c0a2ff','#ff9868','#58e3bb','#e6ebed','#ddea62','#5a92ff','#ff5656','#cda47b'];
const clock=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,'0')}`;
const params=new URLSearchParams(location.search),originalRoute=$('route').getAttribute('d');
document.documentElement.classList.toggle('track-design-preview',params.get('design')==='track');
let catalog,trackPlans={},avatars={},event,selectedDriver=canonicalDriverKey(params.get('driver')||''),frame=0,loadToken=0,pauseCurrent=()=>{},updateFocus=()=>{};
let comparisonKeys=params.getAll('compare').map(canonicalDriverKey);
const key=name=>name.toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'');
function avatarFor(d,cls){return avatarThumbnailPath(avatars,d.key||key(d.name),cls);}
const gpw=params.has('gpw')||['526216','526220'].includes(params.get('event'));
import {gpwGridSlot} from './gpw-grid.js';
const planForRace=race=>trackPlans[race.eventId]||trackPlans['date:'+race.date];
const loopPointFor=plan=>plan.loopRoute?routePoint(plan.loopRoute,plan):planPoint(plan.loop,plan);
async function loadEventDesign(selected){
 try{
  const response=await fetch(gpw?'gpw/layout.json':`designs/${selected.id}.json`,{signal:AbortSignal.timeout(15000)});if(response.status===404)return;if(!response.ok)throw Error(`Track design unavailable (${response.status})`);
  const design=await response.json();
  const base={eventId:selected.id,date:String(selected.date||'').slice(0,10),name:selected.name,...(trackPlans[selected.id]||trackPlans['date:'+selected.date]||{})};const gpwRoute=gpw?gpwReplayRoute(design):null;
  trackPlans[selected.id]=trackPlanFromDesign(gpwRoute?{...design,points:gpwRoute}:design,base);
  if(gpw)Object.assign(trackPlans[selected.id],{gpwDesign:design,gpwRoute});
 }catch(error){console.warn('The 3D track design could not be loaded.',error);}
}
function layout(race){
 const matched=$('layoutSelect').value!=='oval'?planForRace(race):null;
 const confirmed=matched?.routeStatus==='confirmed'?matched:null;
 renderPlan($('circuit'),null);
 const real=race.eventId==='518551'&&$('layoutSelect').value!=='oval';
 const oval='M100 500 V320 Q100 170 250 170 H1330 Q1480 170 1480 320 V680 Q1480 830 1330 830 H250 Q100 830 100 680 V500 Z';
 $('route').setAttribute('d',real?originalRoute:oval);document.querySelector('.centreline').setAttribute('d',real?originalRoute:oval);
 document.querySelector('.track>img').hidden=!confirmed&&!real&&race.eventId!=='499054';if(!confirmed)document.querySelector('.track>img').src=real?'track-plan.png':'oval-track.png';document.querySelector('.track>img').alt=real?'20 September 2026 COBRA circuit':'Illustrative plain grey perimeter oval';
 document.querySelector('.tag').textContent=real?'20 September circuit':'Illustrative perimeter oval';
 document.querySelector('.timing').setAttribute('d',real?'M97 725 H183':'M50 500 H150');document.querySelector('.loop-label').setAttribute('x',real?'200':'165');document.querySelector('.loop-label').setAttribute('y',real?'731':'506');
 $('circuit').setAttribute('aria-label',real?'Replay following the supplied September track':'Replay around an illustrative perimeter oval');
 if(race.eventId==='499054'&&$('layoutSelect').value!=='oval'){
 const route='M110 750 Q100 665 200 655 L250 650 Q400 740 470 710 Q575 650 570 520 L570 420 Q575 320 500 290 Q470 255 440 275 L350 380 Q295 495 250 490 Q175 480 120 400 Q100 365 110 320 Q90 185 190 180 H1410 Q1475 180 1475 240 V305 L1145 430 Q1080 450 1045 415 L920 310 Q860 260 815 270 Q725 270 760 345 Q800 390 940 480 Q1050 580 1095 665 Q1145 740 1220 700 Q1260 670 1260 600 L1260 550 Q1260 515 1300 498 Q1430 450 1470 585 V765 Q1470 845 1400 845 H1040 Q1000 845 930 790 L760 665 L535 810 Q460 850 340 850 H160 Q95 845 110 750 Z';
 $('route').setAttribute('d',route);document.querySelector('.centreline').setAttribute('d',route);
 document.querySelector('.track>img').src='march-2026-track-v2.png';document.querySelector('.track>img').alt='29 March 2026 SWORD hand-drawn layout inside the COBRA replay frame';
 document.querySelector('.tag').textContent='29 March circuit · hand-drawn plan';
 document.querySelector('.timing').setAttribute('d','M60 750 H163');document.querySelector('.loop-label').setAttribute('x','180');document.querySelector('.loop-label').setAttribute('y','737');
 $('circuit').setAttribute('aria-label','Replay following the dated March track plan, starting at the confirmed lower-left timing loop');
 }
 if(confirmed){
  const route=routePath(confirmed.points,confirmed),loop=loopPointFor(confirmed);
  $('route').setAttribute('d',route);document.querySelector('.centreline').setAttribute('d',route);
  document.querySelector('.track>img').src=confirmed.gpwDesign?gpwBackdrop(confirmed):confirmed.presentation?confirmed.image:'track-plan.png';document.querySelector('.track>img').alt=`${confirmed.date} COBRA circuit template`;
  if(confirmed.gpwDesign)document.querySelector('.track>img').alt='Grand Prix of Wales circuit and ramps';
  else renderPlan($('circuit'),confirmed);
  document.querySelector('.tag').textContent=confirmed.date+' · confirmed track plan';
  $('circuit').setAttribute('aria-label',`Replay following the confirmed route for ${confirmed.name}`);
  const next=confirmed.points[1],dx=next[0]-confirmed.points[0][0],dy=(next[1]-confirmed.points[0][1])*766/650/(1438/1000),length=Math.hypot(dx,dy)||1;
  const halfWidth=confirmed.presentation?61:43;
  const nx=-dy/length*halfWidth,ny=dx/length*halfWidth;
  document.querySelector('.timing').setAttribute('d',`M${loop.x-nx} ${loop.y-ny} L${loop.x+nx} ${loop.y+ny}`);
  document.querySelector('.loop-label').setAttribute('x',Math.min(1320,Math.max(100,loop.x+55)));
  document.querySelector('.loop-label').setAttribute('y',Math.min(840,Math.max(165,loop.y-15)));
 }
 const hasTrackImage=!document.querySelector('.track>img').hidden;
 // The cars and video exports share this path. Paint it only when it supplies the oval surface.
 $('route').style.stroke=hasTrackImage?'none':'#a8afa9';
 $('route').style.strokeWidth=hasTrackImage?'0':'90';
 $('route').style.filter='none';
 document.querySelector('.centreline').style.stroke='none';
 document.querySelector('.explain').textContent=((confirmed||real||(race.eventId==='499054'&&$('layoutSelect').value!=='oval'))?'Route traced from the supplied track plan. ':matched?'The dated plan is matched; its driving route is awaiting confirmation. This replay uses the illustrative oval. ':'The oval is illustrative and does not represent this event’s original layout. ')+'Recorded lap times determine each crossing. Estimated speed changes gently through the infield, with stronger acceleration reserved for the main straight. Positions and gaps between crossings are estimates; slower laps move more slowly. Qualifying and practice runs start together at the timing loop, comparing recorded elapsed lap times from zero. Finals use the club staggered grid: pole position is on the inside, each following car is 2 m farther back and the sides alternate. Each car reaches the loop at its recorded first-crossing time. Staggered qualifying starts and incident locations are not reconstructed. Practice and qualifying use each driver’s elapsed lap clock. Cars with no further laps are parked beside the timing-loop label. An upside-down car indicates its lap records ended early; this does not identify the cause.';
 return confirmed?{mainStraight:straightFor(confirmed.points,confirmed),illustrative:false}:null;
}
function options(el,items,blank){el.replaceChildren();if(blank){const o=document.createElement('option');o.value='';o.textContent=blank;el.append(o);}for(const [value,text]of items){const o=document.createElement('option');o.value=value;o.textContent=text;el.append(o);}}
function listRaces(){return event.races.filter(r=>!selectedDriver||r.drivers?.some(d=>d.key===selectedDriver));}
function raceOptions(preferred){const races=listRaces();options($('raceSelect'),races.map(r=>[r.id,`${r.round} · ${r.name}`]));$('raceSelect').value=races.some(r=>r.id===preferred)?preferred:races[0]?.id||'';return races;}
function syncUrl(){const url=new URL(location.href);url.searchParams.set('event',event.id);url.searchParams.set('race',$('raceSelect').value);if(selectedDriver)url.searchParams.set('driver',selectedDriver);else url.searchParams.delete('driver');if($('layoutSelect').value==='oval')url.searchParams.set('layout','oval');else url.searchParams.delete('layout');url.searchParams.delete('compare');comparisonKeys.forEach(k=>url.searchParams.append('compare',k));history.replaceState(null,'',url);const replay3d=$('open3dReplay');if(replay3d)replay3d.href=`3d.html?event=${event.id}&race=${$('raceSelect').value}`;}
let eventToken=0;async function changeEvent(preferred){const token=++eventToken;pauseCurrent();const selected=catalog.events.find(e=>e.id===$('eventSelect').value);$('play').disabled=true;$('message').textContent='Loading event…';try{const response=await fetch(gpw?`gpw/${selected.id}.json?refresh=${Math.floor(Date.now()/300000)}`:`events/${selected.id}.json`,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Event unavailable');const loaded=await response.json();await loadEventDesign(selected);if(token!==eventToken)return;event=loaded;if(!event.races.length){$('focus').closest('label').hidden=true;options($('raceSelect'),[]);$('cars').replaceChildren();$('raceName').textContent=event.name;$('message').textContent='Replays will appear as Worksop publishes timed races.';$('play').disabled=true;$('downloadReplay').disabled=true;return;}}catch(error){if(token===eventToken)$('message').textContent=error.message;return;}const drivers=new Map(event.races.flatMap(r=>r.drivers||[]).map(d=>[d.key,d.name]));$('focus').closest('label').hidden=!drivers.size;if(!drivers.has(selectedDriver))selectedDriver='';options($('focus'),[...drivers].sort((a,b)=>a[1].localeCompare(b[1])),'All drivers');$('focus').value=selectedDriver;raceOptions(preferred);loadRace();}
async function loadRace(){
 pauseCurrent();cancelAnimationFrame(frame);$('replayLapCharts').innerHTML='<h2>Lap times by driver</h2><p role="status">Loading recorded laps…</p>';const token=++loadToken;const id=$('raceSelect').value;syncUrl();$('message').textContent='Loading lap records…';$('raceName').textContent='Loading selected race…';$('raceStatus').textContent='Loading…';$('play').disabled=true;$('downloadReplay').disabled=true;$('downloadStatus').textContent='';
 try{if(!/^\d+$/.test(id))throw Error('No matching race.');const response=await fetch(gpw?`gpw/races/${id}.json`:`races/${id}.json`,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Lap records unavailable.');const race=await response.json();if(token!==loadToken)return;
 comparisonKeys=comparisonKeys.filter(k=>race.drivers.some(d=>d.key===k));syncUrl();
 renderLapCharts($('replayLapCharts'),race,comparisonKeys);
 $('comparisonStatus').hidden=!comparisonKeys.length;
 $('comparisonNames').textContent='Comparing: '+race.drivers.filter(d=>comparisonKeys.includes(d.key)).map(d=>d.name).join(' · ')+'. Positions and gaps remain relative to the full race.';
 const drivers=replayDrivers(race).slice().sort((a,b)=>a.number-b.number).map((d,i)=>{
   const livery=gpw?gpwLivery(d.key||key(d.name)):null;
   return {...prepare(d),livery,color:livery?.color||palette[i%palette.length]};
 });const fitted=layout(race);$('play').disabled=false;$('downloadReplay').disabled=!recordingFormat();
 $('message').textContent=race.omitted?.length?`Not animated because lap records do not match the result: ${race.omitted.join(', ')}. See official results for the complete classification.`:'';
 const finishSlots=new Map([...drivers].sort((a,b)=>a.finalPosition-b.finalPosition||a.number-b.number).map((d,i)=>[d.id,i]));
 const duration=Math.max(...drivers.map(d=>d.total));
 const retiredSlots=new Map(drivers.filter(d=>d.dnf||d.total<duration-Math.max(30,d.typical*2)).sort((a,b)=>a.total-b.total||a.number-b.number).map((d,i)=>[d.id,i]));
 const resume=resumeReplay(event.id,race.id,duration,$('speed'));
 let time=resume?.time??0,playing=false,last=0,lastTable=-1,focus=drivers.find(d=>d.key===selectedDriver)?.id||'';
 $('raceDate').textContent=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(String(race.date||event.date).slice(0,10)+'T12:00:00Z'));$('raceName').textContent=`${race.event} · ${race.round} · ${race.name}`;$('source').href=race.source;$('timeline').max=duration;$('endTime').textContent=clock(duration);
 $('cars').replaceChildren();document.querySelectorAll('#circuit filter').forEach(n=>n.remove());const path=$('route'),length=path.getTotalLength(),cars=new Map();
 const planned=$('layoutSelect').value!=='oval';
 const mainStraight=fitted?.mainStraight||(planned&&race.eventId==='518551'?{from:{x:223,y:190},to:{x:1350,y:190}}:planned&&race.eventId==='499054'?{from:{x:190,y:180},to:{x:1410,y:180}}:{from:{x:250,y:170},to:{x:1330,y:170}});
 const samples=Array.from({length:601},(_,i)=>path.getPointAtLength(i*length/600));
 const availablePlan=planForRace(race),jumpPlan=planned&&availablePlan?.routeStatus==='confirmed'&&hasMeasuredJumpMotion(availablePlan)?availablePlan:null;
 const jumpPolygons=(jumpPlan?.jumpZones||[]).map(polygon=>polygon.map(point=>{const p=routePoint(point,jumpPlan);return[p.x,p.y]}));
 const jumpFeatures=(jumpPlan?.jumpFeatures||[]).map(feature=>Object.fromEntries(['takeoff','landing'].map(key=>[key,feature[key].map(point=>{const p=routePoint(point,jumpPlan);return[p.x,p.y]})])));
 let ribbon,projectCar;
 let jumpLift=legacyJumpProfile(samples,jumpPolygons,50,jumpFeatures);
 if(planned&&availablePlan?.gpwDesign){
   const design=availablePlan.gpwDesign, origin=routePoint([0,0],availablePlan), far=routePoint([1000,650],availablePlan);
   const original=availablePlan.gpwRoute;
   const distance=p=>Math.hypot(p.x-design.loop.x,p.y-design.loop.y);
   const start=original.reduce((best,p,i)=>distance(p)<distance(original[best])?i:best,0);
   ribbon=original.slice(start).concat(original.slice(0,start));
   const routeAt=f=>{
     const index=((f%1+1)%1)*ribbon.length,i=Math.floor(index),t=index-i;
     const a=ribbon[i],b=ribbon[(i+1)%ribbon.length];
     return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
   };
   projectCar=f=>{
     const p=routeAt(f);
     return {x:origin.x+p.x/design.carpet.width*(far.x-origin.x),y:far.y-p.y/design.carpet.height*(far.y-origin.y)};
   };
   const metres=ribbon.reduce((sum,p,i)=>{const q=ribbon[(i+1)%ribbon.length];return sum+Math.hypot(q.x-p.x,q.y-p.y)},0);
   const motion=racestarMotion({scene:{routeLength:metres},routeAt},design);
   jumpLift=(fraction,lapSeconds)=>motion.flight(fraction,metres/lapSeconds*pace.speedAtDistance(fraction))*(far.y-origin.y)/design.carpet.height;
 }
 const illustrative=fitted?false:!planned||!['518551','499054'].includes(race.eventId);
 const pace=ribbon?gpwRacePace(ribbon):paceMap(samples,{mainStraight,straightSpeed:illustrative?2.5:1.65});
 document.getElementById('grid-reference')?.remove();
 if(race.isFinal){
  const marks=document.createElementNS(svgNS,'g');marks.id='grid-reference';
  const label=document.createElementNS(svgNS,'text');label.setAttribute('x','790');label.setAttribute('y','120');label.setAttribute('text-anchor','middle');label.setAttribute('fill','#edf5ee');label.setAttribute('font-size','22');label.textContent=illustrative?'MAIN STRAIGHT → · ILLUSTRATIVE FINALS GRID':'MAIN STRAIGHT → · FINALS GRID';marks.append(label);
  const gridCount=Math.max(drivers.length,...drivers.map(driver=>Number(driver.startPosition)||0)),grid=gpw&&fitted?Array.from({length:gridCount},(_,i)=>{
   const slot=gpwGridSlot(i+1), point=routePoint([slot.x/38*1000,(22-slot.y)/22*650],availablePlan);
   const metre=routePoint([0,650/22],availablePlan).y-routePoint([0,0],availablePlan).y;
   return {...point,lane:-slot.lane*metre,heading:0};
  }):gridPositions(mainStraight,gridCount);
  drivers.forEach(d=>{
   // Equally staggered boxes show the starting
   // order, not surveyed positions from the event's original circuit.
   const slot=Math.max(0,Number(d.startPosition||d.number||1)-1),{x,y,lane,heading}=grid[Math.min(slot,grid.length-1)];d.gridLane=lane;
   let nearest=0;for(let j=1;j<samples.length-1;j++)if(Math.hypot(samples[j].x-x,samples[j].y-y)<Math.hypot(samples[nearest].x-x,samples[nearest].y-y))nearest=j;
   if(ribbon){
    const target=gpwGridSlot(slot+1),distance=p=>Math.hypot(p.x-target.x,p.y-target.y);
    d.startFraction=ribbon.reduce((best,p,i)=>distance(p)<distance(ribbon[best])?i:best,0)/ribbon.length;
   }else d.startFraction=nearest/600;
   if(race.isFinal){const box=document.createElementNS(svgNS,'path');box.setAttribute('d',`M-28 ${lane-12} H28 V${lane+12} H-28`);box.setAttribute('transform',`translate(${x} ${y}) rotate(${heading})`);box.setAttribute('stroke','#b4d9a6');box.setAttribute('stroke-width','2');box.setAttribute('fill','none');marks.append(box);}
  });
  $('cars').before(marks);
 }
 const avatarLayer=document.createDocumentFragment();
 for(const d of drivers){const avatar=avatarFor(d,race.className);let group=document.createElementNS(svgNS,'g');group.classList.add('car');group.dataset.driver=d.id;const shape=document.createElementNS(svgNS,'image');shape.setAttribute('href',avatar||(replayAvatarClass(race.className)==='4-Wheel Drive Buggy'?'avatars/plain-4wd.webp':'avatars/plain-fallback.webp'));shape.setAttribute('x','-36');shape.setAttribute('y','-25');shape.setAttribute('width','72');shape.setAttribute('height','50');
 let paintedShape=shape;
 if(!avatar&&d.livery){paintedShape=paintGpwCar(shape,d.livery,replayAvatarClass(race.className));}
 else if(!avatar){const filter=document.createElementNS(svgNS,'filter');filter.id=`tint-${d.id}`;filter.setAttribute('color-interpolation-filters','sRGB');const matrix=document.createElementNS(svgNS,'feColorMatrix');const rgb=[1,3,5].map(n=>parseInt(d.color.slice(n,n+2),16)/255);matrix.setAttribute('type','matrix');matrix.setAttribute('values',rgb.map(v=>`${v*.2126} ${v*.7152} ${v*.0722} 0 0`).join(' ')+' 0 0 0 1 0');filter.append(matrix);$('circuit').prepend(filter);shape.setAttribute('filter',`url(#${filter.id})`);}
 const fire=document.createElementNS(svgNS,'g');fire.classList.add('retirement-fire');fire.setAttribute('aria-hidden','true');for(const [d,fill] of [['M-15 -18 C-32 -42 -5 -43 -9 -67 C13 -55 3 -43 14 -49 C28 -27 19 -13 0 -12 Z','#ff7029'],['M-7 -17 C-18 -32 0 -33 -2 -48 C13 -35 13 -22 5 -15 Z','#ffd75e']]){const flame=document.createElementNS(svgNS,'path');flame.setAttribute('d',d);flame.setAttribute('fill',fill);fire.append(flame);}
 const num=document.createElementNS(svgNS,'text');num.textContent=d.number;num.classList.add('car-number');const title=document.createElementNS(svgNS,'title');title.textContent=`Car ${d.number}: ${d.name}${avatar?'':' · coloured fallback car'}`;const artwork=document.createElementNS(svgNS,'g');artwork.classList.add('car-artwork');artwork.append(paintedShape,num);const nameplate=document.createElementNS(svgNS,'g');nameplate.classList.add('car-nameplate');const nameBackground=document.createElementNS(svgNS,'rect');const surname=(d.name||'').trim().split(/\s+/).at(-1)||d.name;const nameText=document.createElementNS(svgNS,'text');nameText.textContent=surname;const labelWidth=Math.max(42,Math.min(118,surname.length*9+18));nameBackground.setAttribute('x',String(-labelWidth/2));nameBackground.setAttribute('y','-12');nameBackground.setAttribute('width',String(labelWidth));nameBackground.setAttribute('height','24');nameBackground.setAttribute('rx','7');nameplate.append(nameBackground,nameText);group.append(artwork,fire,nameplate,title);(avatar?avatarLayer:$('cars')).append(group);cars.set(d.id,group);}
 $('cars').append(avatarLayer);
 function render(force=false){const standings=ordered(drivers,time,pace),leader=standings[0];$('clock').textContent=clock(time);$('timeline').value=time;$('timeline').setAttribute('aria-valuetext',clock(time));$('raceStatus').textContent=time>=duration?'Race complete':playing?'Playing':time?'Paused':'Ready to replay';
 for(const s of standings){const d=s.driver,fraction=visualFraction(d,time,pace),dist=fraction*length,p=projectCar?projectCar(fraction):path.getPointAtLength(dist),p2=projectCar?projectCar(fraction+1/length):path.getPointAtLength((dist+1)%length);const angle=Math.atan2(p2.y-p.y,p2.x-p.x)*180/Math.PI;const group=cars.get(d.id);const gridBlend=Number.isFinite(d.startFraction)?Math.max(0,1-time/Math.min(2,(d.estimatedRetirement||d.laps[0].seconds))):0;const gridLane=(d.gridLane||0)*gridBlend;const lane=gridLane+(drivers.indexOf(d)%3-1)*4*(1-gridBlend);const x=p.x-Math.sin(angle*Math.PI/180)*lane,y=p.y+Math.cos(angle*Math.PI/180)*lane;// Official finishing order fills bays from the front right; seeking restores racing positions.
 const slot=finishSlots.get(d.id),label=document.querySelector('.loop-label');
 let parkedX=Math.min(Number(label.getAttribute('x'))+55,1160)+(3-slot%4)*110;
 const parkingBase=Math.min(Number(label.getAttribute('y'))+52,935-(Math.ceil(drivers.length/4)-1)*72);
 let parkedY=parkingBase+Math.floor(slot/4)*72;
 const endedEarly=retiredSlots.has(d.id);
 // First retirement is lowest beside the loop; later retirements stack upward.
 if(endedEarly){const base=Number(label.getAttribute('y'))+40;const spacing=Math.min(105,(base-100)/Math.max(1,retiredSlots.size-1));parkedX=Math.max(52,(planned?planForRace(race)?.border?.x||87:87)-40);parkedY=base-retiredSlots.get(d.id)*spacing;}
 group.setAttribute('transform',s.finished?`translate(${parkedX},${parkedY}) scale(1.44)`:`translate(${x},${y}) rotate(${angle}) scale(1.44)`);
 // Original 2D hop: lift sideways relative to the car using a fixed 50 px arc.
 group.querySelector('.car-artwork').setAttribute('transform',`translate(0,${s.finished?0:-jumpLift(dist/length,s.lapTime||d.typical)})`);
 group.querySelector('.car-nameplate').setAttribute('transform',s.finished?'translate(0,-37)':`rotate(${-angle}) translate(0,-42)`);
 group.querySelector('.car-artwork').firstElementChild.setAttribute('transform',s.finished&&endedEarly?'scale(1,-1)':'scale(1,1)');
 group.classList.toggle('retired',s.finished&&endedEarly);
 group.style.display=comparisonKeys.length&&!comparisonKeys.includes(d.key)?'none':'';
 group.classList.toggle('dim',!!focus&&focus!==d.id);group.classList.toggle('selected',focus===d.id);
 group.querySelector('title').textContent=`Car ${d.number}: ${d.name}${s.finished?(endedEarly?' · lap records ended early':' · finished'):''}`;}
 if(!force&&Math.abs(time-lastTable)<.15)return;lastTable=time;$('rows').replaceChildren();
 standings.forEach((s,i)=>{const d=s.driver;if(comparisonKeys.length&&!comparisonKeys.includes(d.key))return;const tr=document.createElement('tr');if(focus===d.id)tr.className='chosen';let gap='Leader';if(d.estimatedRetirement)gap="—";else if(i){if(time>=duration){const lapGap=leader.driver.laps.length-d.laps.length;gap=lapGap?`+${lapGap} lap${lapGap===1?'':'s'}`:`+${(d.officialTime-leader.driver.officialTime).toFixed(2)}s`;}else{const behind=leader.progress-s.progress;if(behind>=1)gap=`+${Math.floor(behind)} lap${Math.floor(behind)===1?'':'s'}`;else{const at=timeAtProgress(d,leader.progress);gap=at===null?'Finished':`~+${Math.max(0,at-time).toFixed(1)}s`;}}}
 const performance=lapPerformanceAtPosition(s);
 for(const val of [i+1,d.name,raceTimingAtPosition(s),gap,performance.lapTime,performance.comparison]){const td=document.createElement('td');td.textContent=val;tr.append(td)}
 const chip=document.createElement('span');chip.className='chip';chip.style.background=d.color;chip.textContent=d.number;tr.children[1].prepend(chip);if(performance.slow)tr.children[5].className='slow';if(s.finished)tr.children[2].className='finished';$('rows').append(tr);});}
 function setPlaying(value){playing=value;last=performance.now();$('play').textContent=playing?'Ⅱ Pause':'▶ Play';render(true);}
 function seek(value){time=Math.max(0,Math.min(duration,value));if(time>=duration)setPlaying(false);render(true);}
 const view=$('open3dReplay');
 view.textContent='3D View';
 view.onclick=e=>{e.preventDefault();switchReplay('3d.html',event.id,race.id,time,playing,$('speed').value)};
 let switchButton=$('gpwSwitch3D');
 if(!switchButton){switchButton=document.createElement('button');switchButton.type='button';switchButton.id='gpwSwitch3D';switchButton.textContent='3D View';$('downloadReplay').before(switchButton);}
 switchButton.onclick=()=>view.click();
 $('downloadReplay').onclick=async()=>{const previousTime=time;setPlaying(false);const controls=[$('eventSelect'),$('raceSelect'),$('focus'),$('layoutSelect'),$('restart'),$('back'),$('play'),$('forward'),$('speed'),$('timeline'),$('downloadReplay')];controls.forEach(control=>control.disabled=true);$('downloadReplay').classList.add('recording');try{await downloadReplayVideo({duration,speed:+$('speed').value,renderAt:value=>{time=value;render(false)},svg:$('circuit'),background:document.querySelector('.track>img'),title:`${race.event} · ${race.name}`,filenameParts:['COBRA',race.date,race.name,'replay'],onProgress:progress=>{$('downloadStatus').textContent=progress.state==='recording'?`Recording video… ${clock(progress.raceTime)} of ${clock(progress.duration)}. Keep this page open.`:progress.message||'';}});}catch(error){$('downloadStatus').textContent=error.message;}finally{time=previousTime;render(true);controls.forEach(control=>control.disabled=false);$('downloadReplay').disabled=!recordingFormat();$('downloadReplay').classList.remove('recording');}}
 $('showAllDrivers').onclick=()=>{comparisonKeys=[];$('comparisonStatus').hidden=true;syncUrl();renderLapCharts($('replayLapCharts'),race);render(true);};
 $('play').onclick=()=>{if(time>=duration)time=0;setPlaying(!playing)};$('restart').onclick=()=>{setPlaying(false);seek(0)};$('back').onclick=()=>seek(time-10);$('forward').onclick=()=>seek(time+10);$('timeline').oninput=e=>seek(+e.target.value);updateFocus=()=>{focus=drivers.find(d=>d.key===selectedDriver)?.id||'';render(true)};
 document.onvisibilitychange=()=>{if(document.hidden)setPlaying(false)};pauseCurrent=()=>setPlaying(false);
 function tick(now){if(playing){time=Math.min(duration,time+Math.min((now-last)/1000,.1)*+$('speed').value);if(time>=duration){setPlaying(false);}render()}last=now;frame=requestAnimationFrame(tick)}render(true);frame=requestAnimationFrame(tick);if(resume?.playing)setPlaying(true);

 }catch(error){if(token!==loadToken)return;$('replayLapCharts').innerHTML='<h2>Lap times by driver</h2><p>Individual lap records are unavailable for this race.</p>';$('message').textContent='The replay could not load. '+error.message;$('raceName').textContent='Replay unavailable — see the message below';$('raceStatus').textContent='Unable to load';console.error('Replay loading failed',error);$('play').disabled=true;}
}
try{
 const responses=await Promise.all([fetch(gpw?`gpw/catalog.json?refresh=${Math.floor(Date.now()/300000)}`:'catalog.json'),fetch('../data/car-avatars.json'),fetch('track-plans.json')]);if(!responses[0].ok)throw Error('Race catalogue unavailable.');catalog=await responses[0].json();if(responses[1].ok)avatars=await responses[1].json();if(!responses[2].ok)throw Error('Track plan catalogue unavailable.');trackPlans=await responses[2].json();
 options($('eventSelect'),catalog.events.map(e=>[e.id,`${e.date} · ${e.name}`]));
 const initial=catalog.events.find(e=>e.id===catalog.raceEvents?.[params.get('race')])||catalog.events.find(e=>e.id===params.get('event'))||catalog.events[0];if(!initial)throw Error('No replay races available.');
 $('eventSelect').value=initial.id;$('layoutSelect').value=params.get('layout')==='oval'?'oval':'auto';
 $('eventSelect').onchange=()=>changeEvent(catalog.events.find(e=>e.id===$('eventSelect').value)?.defaultRace);$('raceSelect').onchange=()=>{loadRace()};
 $('focus').onchange=()=>{selectedDriver=$('focus').value;const previous=$('raceSelect').value;raceOptions(previous);if($('raceSelect').value===previous){updateFocus();syncUrl();}else loadRace();};
 $('layoutSelect').onchange=()=>{loadRace()};
 changeEvent(params.get('race')||initial.defaultRace);
}catch(error){$('message').textContent=error.message;$('play').disabled=true;}
