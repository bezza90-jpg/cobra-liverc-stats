import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replayDrivers,prepare,ordered,visualFraction,raceTimingAtPosition,lapPerformanceAtPosition} from './engine.js';
const race=JSON.parse(readFileSync('races/7296186.json'));
const drivers=replayDrivers(race).map(prepare);
assert.equal(drivers.length,9);
assert.equal(race.drivers.length,8);
assert.equal(replayDrivers({...race,id:'7296185'}).length,8);
assert.equal(replayDrivers({...race,drivers}).length,9);
const bruce=drivers.find(d=>d.key==='BRUCE');
assert.equal(ordered(drivers,0).at(-1).driver.number,10);
const pace=Object.assign(x=>x,{timeAtDistance:x=>x});
bruce.startFraction=.17;
assert(visualFraction(bruce,17.099,pace)>.999);
for(const t of [0,17.099,17.1,18,311,1]){
 const row=ordered(drivers,t,pace).find(p=>p.driver===bruce);
 assert.equal(row.finished,t>=17.1);assert.equal(row.completed,0);assert.equal(lapPerformanceAtPosition(row).lapTime,'—');
 console.log(t,raceTimingAtPosition(row));
}
assert(bruce.total<drivers.find(d=>d.number===1).crossings[1]);
