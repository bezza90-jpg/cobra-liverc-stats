import fs from 'node:fs/promises';
import {fetchText,parseEventIndex,parseRace,pause} from './lib/liverc.mjs';
import {parseReplay} from './lib/replay-parser.mjs';
const root=new URL('../public/virtual-race-replay/gpw/',import.meta.url);
await fs.mkdir(new URL('races/',root),{recursive:true});
const events=[],raceEvents={};
for(const [id,day,classes,date] of [['526216','Saturday','2WD','2026-12-05'],['526220','Sunday','4WD','2026-12-06']]){
 const name=day+' GPW '+classes;
 const html=await fetchText('https://worksoprcc.liverc.com/results/?p=view_event&id='+id);
 if(!/<title>[^<]*Grand.Prix Of Wales/i.test(html))throw Error('Unexpected Worksop event page '+id);
 const races=[];
 for(const {liveRcRaceId} of parseEventIndex(html).races){
  const file=new URL('races/'+liveRcRaceId+'.json',root);
  let race;
  try{race=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const isA1=String(liveRcRaceId)==='7269763';
  if(!race||(isA1&&!race.gridStart)){
   const sourceUrl='https://worksoprcc.liverc.com/results/?p=view_race_result&id='+liveRcRaceId;
   const detail=await fetchText(sourceUrl),parsed=parseRace(detail);
   if(!parsed.results.length)continue;
   // Combined A1 intervals from Worksop. Opening estimates are each driver's
   // mean opening crossing in A2 and A3, from the same numbered grid slot.
   const splits=isA1?{
    'BARTEK ZALEWSKI':{combined:32.407,opening:13.594},
    'TOMMY HALL':{combined:33.621,opening:14.076},
    'BEN SMITH':{combined:34.034,opening:14.505}
   }:{};
   try{race=parseReplay(detail,{liveRcRaceId,liveRcEventId:id,eventName:name,eventDate:date,raceName:parsed.raceName,className:parsed.className,round:parsed.round,isFinal:parsed.isFinal,sourceUrl},parsed.results,splits);}
   catch(e){if(e.message==='No complete lap records'){console.warn(liveRcRaceId,e.message);continue;}throw e;}
   if(isA1){
    race.gridStart={x:19,y:20,spacing:.95};
    const josh=race.drivers.find(driver=>driver.key==='JOSH-HOLDSWORTH');
    if(josh)josh.dnf=true;
   }
   await fs.writeFile(file,JSON.stringify(race));await pause(120);
  }
  races.push({id:race.id,name:race.name,round:race.round,className:race.className,isFinal:race.isFinal});
  raceEvents[race.id]=id;
 }
 events.push({id,name,date,defaultRace:(races.find(r=>r.isFinal&&/\bA\d*[- ](?:Main|Final)/i.test(r.name)&&!/Vintage|Truck/i.test(r.name))||races[0])?.id});
 await fs.writeFile(new URL(id+'.json',root),JSON.stringify({id,name,date,races}));
 console.log(name,races.length,'replays');
}
await fs.writeFile(new URL('catalog.json',root),JSON.stringify({events,raceEvents}));
