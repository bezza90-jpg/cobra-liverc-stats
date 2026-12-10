import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingSlug,formMapping,publicDriverName,publicEntry,londonDate,entrySnapshot,sync,assertRosterContinuity,publicEntries,entriesFromOrders,mergeAdminEntries,ticketLimitsFromDefinitions,reserveTicketsFromDefinitions,applySeasonClassOverrides} from './sync-wix-event-entries.mjs';

test('unchanged entries do not require publishing just because the check time changed',()=>{
  const data={eventDate:'2026-10-11',entries:[{driverName:'TEST DRIVER',className:'Trucks'}]};
  assert.equal(entrySnapshot({...data,updatedAt:'old'}),entrySnapshot({...data,updatedAt:'new'}));
  assert.notEqual(entrySnapshot(data),entrySnapshot({...data,entries:[]}));
  assert.notEqual(entrySnapshot(data),entrySnapshot({...data,eventDate:'2026-10-18'}));
});
test('missing credentials fail instead of silently reporting success',async()=>{
  await assert.rejects(sync({}),/credentials are missing/);
});

test('Wix booking page slug and exact transponder form mapping',()=>{
  assert.equal(bookingSlug('https://www.cobracardiff.co.uk/event-details-1/cobra-sword-round-1'),'cobra-sword-round-1');
  assert.deepEqual(formMapping({form:{controls:[{inputs:[{label:'2WD Transponder Number',name:'field-2wd'},{label:'2WD Chassis',name:'chassis-2wd'}]}]}}),{'2WD Transponder Number':'field-2wd','2WD Chassis':'chassis-2wd'});
});
test('only an exact seven digit number can update the public entry',()=>{
  const guest={attendanceStatus:'ATTENDING',ticketNumber:'T1',guestDetails:{firstName:'Test',lastName:'Driver',formResponse:{inputValues:[{inputName:'field-2wd',value:'2345678'},{inputName:'chassis-2wd',value:'R1 Wurks'}]}}};
  const order={status:'PAID',tickets:[{ticketNumber:'T1',name:'2WD Entry'}]};
  const entry=publicEntry(guest,order,{'2WD Transponder Number':'field-2wd','2WD Chassis':'chassis-2wd'});
  assert.equal(entry.transponder,'2345678');
  assert.equal(entry.chassis,'R1 Wurks');
  guest.guestDetails.formResponse.inputValues[0].value='ABC123';
  assert.equal(publicEntry(guest,order,{'2WD Transponder Number':'field-2wd'}).transponder,'');
  guest.guestDetails.formResponse.inputValues[0].value='0000000';
  assert.equal(publicEntry(guest,order,{'2WD Transponder Number':'field-2wd'}).transponder,'');
  guest.guestDetails.formResponse.inputValues[0].value='9999999';
  assert.equal(publicEntry(guest,order,{'2WD Transponder Number':'field-2wd'}).transponder,'');
});
test('Wix ticket definitions expose current class quantities to the event page',()=>{
  assert.deepEqual(ticketLimitsFromDefinitions([
    {name:'Junior Entry',actualLimit:10},
    {name:'2WD SWORD Entry',actualLimit:64},
    {name:'4WD SWORD Entry',initialLimit:25},
    {name:'Unrelated ticket',actualLimit:999}
  ]),{'Junior Racers':10,'2-Wheel Drive Buggy':64,'4-Wheel Drive Buggy':25});
});
test('Wix ticket definitions expose reserve ticket IDs without credentials',()=>{
  assert.deepEqual(reserveTicketsFromDefinitions([
    {id:'two',name:'2WD SWORD Entry'},
    {id:'four',name:'4WD SWORD Entry'},
    {id:'other',name:'Unrelated ticket'}
  ]),{'2-Wheel Drive Buggy':['two'],'4-Wheel Drive Buggy':['four']});
});
test('automatic Wix event rolls at UK midnight',()=>{
  assert.equal(londonDate(new Date('2026-10-04T22:59:59Z')),'2026-10-04');
  assert.equal(londonDate(new Date('2026-10-04T23:00:00Z')),'2026-10-05');
});
test('duplicated Wix guest names are published once',()=>{
  assert.equal(publicDriverName('Nathan Notley','Nathan Notley'),'NATHAN NOTLEY');
  assert.equal(publicDriverName('Royston Stewart','Stewart'),'ROYSTON STEWART');
});
test('known Wix booking names are normalised before roster continuity checks',()=>{
  assert.equal(publicDriverName('Thomas Spencer','Jenkins'),'TOM JENKINS');
  assert.equal(publicDriverName('Thomas Spencer Jenkins','Thomas Spencer Jenkins'),'TOM JENKINS');
  const previous={wixEventId:'event',eventDate:'2026-11-01',entries:[
    {driverName:'Tom Jenkins',className:'2-Wheel Drive Buggy'},
    {driverName:'Tom Jenkins',className:'4-Wheel Drive Buggy'}
  ]};
  const next={...previous,entries:previous.entries.map(row=>({...row,driverName:publicDriverName('Thomas Spencer','Jenkins')}))};
  assert.doesNotThrow(()=>assertRosterContinuity(previous,next));
});

const attendingGuest={attendanceStatus:'ATTENDING',ticketNumber:'T1',guestDetails:{firstName:'Matthew',lastName:'Hodges'}};
const ticket={ticketNumber:'T1',name:'2WD Entry'};
test('paid and free entries remain valid while unpaid bookings stay excluded',()=>{
  for (const status of ['PAID','FREE']) assert.equal(publicEntry(attendingGuest,{status,tickets:[ticket]},{}).driverName,'MATTHEW HODGES');
  for (const status of ['PENDING','INITIATED','OFFLINE_PENDING']) assert.equal(publicEntry(attendingGuest,{status,tickets:[ticket]},{}),null);
});
test('same-event data loss is blocked before overwriting the published roster',()=>{
  const previous={wixEventId:'event',eventDate:'2026-10-11',entries:[{driverName:'Matthew Hodges',className:'2-Wheel Drive Buggy'},{driverName:'Matthew Hodges',className:'4-Wheel Drive Buggy'}]};
  assert.throws(()=>assertRosterContinuity(previous,{...previous,entries:previous.entries.slice(0,1)}),/would remove 1/);
  assert.throws(()=>assertRosterContinuity(previous,{...previous,entries:[]}),/would remove 2/);
  assert.doesNotThrow(()=>assertRosterContinuity(previous,{...previous,entries:previous.entries.map(row=>({...row,driverName:row.driverName.toUpperCase()}))}));
  assert.doesNotThrow(()=>assertRosterContinuity(previous,{...previous,entries:[...previous.entries,{driverName:'New Driver',className:'Trucks'}]}));
});
test('new-event rollover and an already-empty roster are valid',()=>{
  const previous={wixEventId:'old',eventDate:'2026-10-11',entries:[{driverName:'Old Driver',className:'Trucks'}]};
  assert.doesNotThrow(()=>assertRosterContinuity(previous,{wixEventId:'new',eventDate:'2026-10-18',entries:[]}));
  assert.doesNotThrow(()=>assertRosterContinuity({...previous,entries:[]},{...previous,entries:[]}));
});

test('a paid double-class ticket expands both selected classes and their own car details',()=>{
  const guest={...attendingGuest,guestDetails:{...attendingGuest.guestDetails,formResponse:{inputValues:[{inputName:'classes',value:'',values:['2WD','4WD']},{inputName:'2wd-number',value:'2345678'},{inputName:'4wd-number',value:'3456789'}]}}};
  const entries=publicEntries(guest,{status:'PAID',tickets:[{...ticket,name:'Adult Double Class'}]},{'Classes to enter':'classes','2WD Transponder Number':'2wd-number','4WD Transponder Number':'4wd-number'});
  assert.deepEqual(entries.map(row=>[row.driverName,row.className,row.transponder]),[['MATTHEW HODGES','2-Wheel Drive Buggy','2345678'],['MATTHEW HODGES','4-Wheel Drive Buggy','3456789']]);
});
test('paid admin orders are read from tickets even when missing from the guest query',()=>{
  const orders=[{status:'PAID',tickets:[{...ticket,guestDetails:attendingGuest.guestDetails}]},{status:'PENDING',tickets:[{...ticket,ticketNumber:'T2',guestDetails:{firstName:'Martin',lastName:'Owen'}}]}];
  assert.deepEqual(entriesFromOrders(orders,[],{}).map(row=>row.driverName),['MATTHEW HODGES']);
});
test('newer paid orders are processed last so their chassis and car details win',()=>{
  const older={status:'PAID',createdDate:'2026-10-20T17:00:00Z',tickets:[{...ticket,ticketNumber:'OLD',guestDetails:{...attendingGuest.guestDetails,form:{inputValues:[{inputName:'chassis',value:'Schumacher'}]}}}]};
  const newer={status:'PAID',createdDate:'2026-10-20T18:00:00Z',tickets:[{...ticket,ticketNumber:'NEW',guestDetails:{...attendingGuest.guestDetails,form:{inputValues:[{inputName:'chassis',value:'Associated'}]}}}]};
  const rows=entriesFromOrders([newer,older],[],{'2WD Chassis':'chassis'});
  assert.deepEqual(rows.map(row=>row.chassis),['Schumacher','Associated']);
});
test('double-class selections can come from the matching buyer checkout form',()=>{
  const order={status:'PAID',firstName:'Matthew',lastName:'Hodges',checkoutForm:{inputValues:[{inputName:'classes',values:['2WD','Vintage']}]},tickets:[{...ticket,name:'Adult Double Class'}]};
  assert.deepEqual(publicEntries(attendingGuest,order,{'Classes to enter':'classes'}).map(row=>row.className),['2-Wheel Drive Buggy','Vintage']);
  assert.throws(()=>publicEntries(attendingGuest,{...order,firstName:'Another'}, {'Classes to enter':'classes'}),/incomplete or unrecognised/);
});
test('unrecognised paid ticket or missing class selection blocks partial publication',()=>{
  assert.throws(()=>publicEntries(attendingGuest,{status:'PAID',tickets:[{...ticket,name:'New Racing Ticket'}]},{}),/Unrecognised attending paid/);
  assert.throws(()=>publicEntries(attendingGuest,{status:'PAID',tickets:[{...ticket,name:'Adult Double Class'}]},{}),/incomplete or unrecognised/);
});

test('Haiden junior-price bookings map to senior 2WD throughout the 2026/27 season',()=>{
  const rows=[{driverName:'HAIDEN HICKS',className:'Junior Racers',transponder:'3422662'},{driverName:'SEB FISHER',className:'Junior Racers',transponder:'6645548'}];
  assert.deepEqual(applySeasonClassOverrides(rows,'2026-11-01').map(row=>[row.driverName,row.className,row.transponder]),[
    ['HAIDEN HICKS','2-Wheel Drive Buggy','3422662'],
    ['SEB FISHER','Junior Racers','6645548']
  ]);
  const mapped=applySeasonClassOverrides(rows,'2026-11-01');
  assert.equal(mapped.filter(row=>row.className==='2-Wheel Drive Buggy').length,1);
  assert.equal(mapped.filter(row=>row.className==='Junior Racers').length,1);
  assert.equal(applySeasonClassOverrides(rows,'2027-09-01')[0].className,'Junior Racers');
});

test('confirmed admin entries survive Wix refresh and keep separate source counts',()=>{
  const value={wixEventId:'event',liveRcEventId:'123',eventDate:'2026-10-11',entries:[{driverName:'New Driver',className:'Trucks'}]};
  const admin={...value,entries:[{driverName:'Matthew Hodges',className:'2-Wheel Drive Buggy'},{driverName:'Matthew Hodges',className:'4-Wheel Drive Buggy'}]};
  const merged=mergeAdminEntries(value,admin);
  assert.equal(merged.entries.length,3);assert.deepEqual(merged.entrySources,{wix:1,admin:2});
  assert.equal(mergeAdminEntries({...value,wixEventId:'next'},admin).entries.length,1);
});
test('Wix and admin references to the same class entry do not duplicate the driver',()=>{
  const value={wixEventId:'event',liveRcEventId:'123',eventDate:'2026-10-11',entries:[{driverName:'MATTHEW HODGES',className:'2-Wheel Drive Buggy',transponder:'2345678'}]};
  const admin={...value,entries:[{driverName:'Matthew Hodges',className:'2-Wheel Drive Buggy',transponder:''}]};
  const merged=mergeAdminEntries(value,admin);assert.equal(merged.entries.length,1);assert.equal(merged.entries[0].transponder,'2345678');
});
test('an event-scoped correction can replace one mistaken class entry without changing valid classes',()=>{
  const value={wixEventId:'event',liveRcEventId:'123',eventDate:'2026-10-11',entries:[
    {driverName:'MARK HICKS',className:'Junior Racers'},
    {driverName:'MARK HICKS',className:'Vintage',transponder:'4622715',chassis:'Schumacher'}
  ]};
  const admin={...value,removeEntries:[{driverName:'Mark Hicks',className:'Junior Racers'}],entries:[
    {driverName:'Haiden Hicks',className:'Vintage',transponder:'8077301',chassis:'Kyosho'}
  ]};
  const merged=mergeAdminEntries(value,admin);
  assert.deepEqual(merged.entries.map(row=>[row.driverName,row.className,row.transponder,row.chassis]),[
    ['MARK HICKS','Vintage','4622715','Schumacher'],
    ['HAIDEN HICKS','Vintage','8077301','Kyosho']
  ]);
  assert.deepEqual(merged.entrySources,{wix:1,admin:1});
  assert.doesNotThrow(()=>assertRosterContinuity(value,merged,admin.removeEntries));
  assert.throws(()=>assertRosterContinuity(value,merged,[]),/would remove 1/);
});

test('paid SWORD reserve tickets publish class details without increasing public capacity',()=>{
  const guest={attendanceStatus:'ATTENDING',ticketNumber:'RESERVE',guestDetails:{firstName:'Carl',lastName:"O'Connor",formResponse:{inputValues:[{inputName:'4WD Transponder Number',value:'2481074'},{inputName:'4WD Chassis',value:'XRAY'}]}}};
  const order={status:'PAID',tickets:[{ticketNumber:'RESERVE',name:'4WD SWORD Reserve Entry'}]};
  assert.deepEqual(publicEntry(guest,order,{}),{driverName:"CARL O'CONNOR",className:'4-Wheel Drive Buggy',transponder:'2481074',chassis:'XRAY'});
  assert.equal(publicEntry(guest,{...order,status:'PENDING'},{}),null);
  for(const [name,cls] of [['2WD SWORD Reserve Entry','2-Wheel Drive Buggy'],['Junior SWORD Reserve Entry','Junior Racers'],['4WD SWORD Reserve Pool','4-Wheel Drive Buggy'],['2WD SWORD Reserve Pool','2-Wheel Drive Buggy'],['Junior SWORD Reserve Pool','Junior Racers']]) assert.equal(publicEntry(guest,{...order,tickets:[{ticketNumber:'RESERVE',name}]},{}).className,cls);
  const tickets=[{id:'normal',name:'4WD SWORD Entry',actualLimit:25},{id:'reserve',name:'4WD SWORD Reserve Entry',actualLimit:5}];
  assert.deepEqual(ticketLimitsFromDefinitions(tickets),{'4-Wheel Drive Buggy':25});
  assert.deepEqual(reserveTicketsFromDefinitions(tickets),{'4-Wheel Drive Buggy':['normal']});
});

test('club-day ticket titles use the selections on the ticket holder form',()=>{
  const run=(name,classes)=>publicEntries(attendingGuest,{status:'PAID',tickets:[{...ticket,name,guestDetails:{form:{inputValues:[{inputName:'choices',values:classes}]}}}]},{'Classes to enter':'choices'}).map(row=>row.className);
  assert.deepEqual(run('Adult \u2014 Two Classes',['2WD','4WD']),['2-Wheel Drive Buggy','4-Wheel Drive Buggy']);
  assert.throws(()=>run('Adult \u2014 Two Classes',['4WD','4WD']),/incomplete/);
  assert.throws(()=>run('Adult \u2014 Two Classes',['Vintage']),/incomplete/);
  assert.deepEqual(run('Adult \u2014 One Class',['Vintage']),['Vintage']);
  assert.throws(()=>run('Adult \u2014 One Class',['2WD','Vintage']),/incomplete/);
  assert.deepEqual(run('Junior Driver',[]),['Junior Racers']);
});

test('a complimentary team ticket expands only its confirmed Wix class choices',()=>{
  const mapping=formMapping({form:{controls:[{inputs:[{label:'Classes Entered',name:'selected'}]}]}});
  const entries=choices=>entriesFromOrders([{status:'FREE',tickets:[{...ticket,name:'Club team invitation',guestDetails:{firstName:'Alex',lastName:'Driver',form:{inputValues:[{inputName:'selected',values:choices}]}}}]}],[],mapping);
  assert.deepEqual(entries(['2WD','4WD']).map(row=>row.className),['2-Wheel Drive Buggy','4-Wheel Drive Buggy']);
  assert.deepEqual(entries(['4WD']).map(row=>row.className),['4-Wheel Drive Buggy']);
  for(const choices of [[],['2WD','Unknown'],['2WD','2WD']]) assert.throws(()=>entries(choices),/incomplete or unrecognised/);
});
