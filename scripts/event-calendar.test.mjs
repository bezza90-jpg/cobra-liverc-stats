import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {nextMeeting, londonDate} from '../public/assets/event-calendar.js';
import {calendarMeetings, allFinalsComplete, enrichNextEventEntries, finalLineupUrls, mergeWixEntries} from './update-event-calendar.mjs';
const now = new Date('2026-10-04T17:00:00Z');
const current = {date:'2026-10-04', title:'SWORD Round 1', type:'sword'};
const future = {date:'2026-10-11', title:'Club Day', type:'club'};
test('current event exposes booking capacity immediately and loads it directly', async () => {
 const page = await readFile(new URL('../public/event/index.html', import.meta.url), 'utf8');
 const eventInfo = await readFile(new URL('../public/assets/event-info.js', import.meta.url), 'utf8');
 const entriesScript = await readFile(new URL('../public/assets/event-entries.js', import.meta.url), 'utf8');
 const mobileCss = await readFile(new URL('../public/assets/event-entries.css', import.meta.url), 'utf8');
 assert.match(page, /data-event-entries[^>]*id="eventEntries"/);
 assert.match(page, /<script\b[^>]*\bsrc="\.\.\/assets\/event-entries\.js\?v=[\w-]+"/);
 assert.doesNotMatch(eventInfo, /createElement\(['"]script['"]\)|entriesScript/);
 assert.match(entriesScript, /getElementById\('eventTitle'\)\?\.closest\('\.panel'\)/);
 assert.doesNotMatch(entriesScript, /querySelector\('main\.info-main > \.panel'\)/);
 assert.match(mobileCss, /@media\(max-width:620px\)/);
 assert.match(mobileCss, /\.event-space-cards\{grid-template-columns:minmax\(0,1fr\)\}/);
});
test('keep today even when complete and roll over at UK midnight', () => {
 assert.equal(nextMeeting([current,future],'',now),current);
 const complete = {...current,completed:true};
 assert.equal(nextMeeting([complete,future],'',now),complete);
 assert.equal(nextMeeting([current,future],'',new Date('2026-10-04T22:59:59Z')),current);
 assert.equal(nextMeeting([current,future],'',new Date('2026-10-04T23:00:00Z')),future);
 assert.equal(nextMeeting([current],'',new Date('2026-10-04T23:00:00Z')),current);
 assert.equal(nextMeeting([current,future],'club',now),future);
 assert.equal(nextMeeting([current,future],'sword',new Date('2026-10-05T09:00Z')),current);
});
test('winter rollover uses GMT midnight', () => {
 const winter = {...current,date:'2026-12-06'};
 const next = {...future,date:'2026-12-13'};
 assert.equal(nextMeeting([winter,next],'',new Date('2026-12-06T23:59:59Z')),winter);
 assert.equal(nextMeeting([winter,next],'',new Date('2026-12-07T00:00:00Z')),next);
});

test('UK dates include BST midnight', () => assert.equal(londonDate(new Date('2026-10-03T23:30Z')),'2026-10-04'));
test('future zero-entry meetings are included; tests and cancelled meetings are excluded', () => {
 const raw = name => ({name,date:'2026-10-04',entries:0,liveRcEventId:'1',sourceUrl:'https://cobracardiff.liverc.com/results/?p=view_event&id=1'});
 assert.deepEqual(calendarMeetings([raw('SWORD Round 1'),raw('Club test'),raw('Club cancelled')]).map(e=>e.title),['SWORD Round 1']);
});
test('completion needs every scheduled final and result link, not just an overall ranking', () => {
 const complete = '<span class="class_header">2WD A-Main</span><span class="race_status">Status: Complete (<a href="?p=view_race_result&id=1">View Results</a>)</span>';
 const pending = '<span class="class_header">4WD A-Main</span><span class="race_status">Status: Not Started</span>';
 assert.equal(allFinalsComplete(complete),true);
 assert.equal(allFinalsComplete(complete+pending),false);
 assert.equal(allFinalsComplete(''),false);
 assert.equal(allFinalsComplete(complete+'<span class="class_header">Junior A-Main</span>'),false);
 assert.deepEqual(finalLineupUrls('<a href="/results/?p=view_heat_sheet&amp;id=2">Main Events</a><a href="?p=view_heat_sheet&id=3">Qualifier Round 4</a>'),['https://cobracardiff.liverc.com/results/?p=view_heat_sheet&id=2']);
});
test('next event entries combine the LiveRC roster with published chassis and country overrides', () => {
 const meeting={eventId:'518554',title:'SWORD Round 1',date:'2026-10-04',type:'sword',resultsUrl:'https://cobracardiff.liverc.com/results/?p=view_event&id=518554'};
 const entries=[{driverName:'MATTHEW HODGES',className:'2-Wheel Drive Buggy',transponder:'1234567'}];
 const result=enrichNextEventEntries(meeting,entries,{'MATTHEW-HODGES':{name:'Team Associated'}},{defaultCountryCode:'GB',drivers:{'MATTHEW-HODGES':{countryCode:'GB-WLS'}}});
 assert.equal(result.type,'sword');
 assert.deepEqual(result.entries[0],{driverKey:'MATTHEW-HODGES',driverName:'MATTHEW HODGES',className:'2-Wheel Drive Buggy',countryCode:'GB-WLS',chassis:'Team Associated'});
});
test('Wix bookings appear before LiveRC and merge without duplicates',()=>{
 const meeting={eventId:'123'};
 const live=[{driverName:'PAUL CURTIS',className:'4-Wheel Drive Buggy',transponder:'1111111'}];
 const wix={liveRcEventId:'123',entries:[
  {driverName:'BRUCE',className:'4-Wheel Drive Buggy',transponder:'4950687'},
  {driverName:'NEW DRIVER',className:'2-Wheel Drive Buggy',transponder:'7654321'},
  {driverName:'DUBIOUS DRIVER',className:'2-Wheel Drive Buggy',transponder:'unknown'}]};
 const merged=mergeWixEntries(meeting,live,wix);
 assert.equal(merged.length,3);
 assert.equal(merged.find(row=>row.driverName==='PAUL CURTIS').transponder,'4950687');
 assert.equal(merged.find(row=>row.driverName==='NEW DRIVER').transponder,'7654321');
 assert.equal(merged.find(row=>row.driverName==='DUBIOUS DRIVER').transponder,'');
});
test('a Site Manager booking snapshot is used when it matches the current event date before LiveRC is ready',()=>{
 const meeting={eventId:'518555',date:'2026-10-11'};
 const wix={eventDate:'2026-10-11',entries:[{driverName:'MATT HODGES',className:'4-Wheel Drive Buggy',transponder:''}]};
 assert.deepEqual(mergeWixEntries(meeting,[],wix),wix.entries);
});
test('Junior-price booking does not duplicate a driver assigned to a senior class',()=>{
 const meeting={eventId:'123'};
 const live=[{driverName:'HAIDEN HICKS',className:'2-Wheel Drive Buggy',transponder:'3422662'}];
 const wix={liveRcEventId:'123',entries:[
  {driverName:'HAIDEN HICKS',className:'Junior Racers',transponder:''},
  {driverName:'NATHAN NOTLEY',className:'Junior Racers',transponder:''},
  {driverName:'NATHAN NOTLEY',className:'4-Wheel Drive Buggy',transponder:'4663156'}]};
 const merged=mergeWixEntries(meeting,live,wix);
 assert.deepEqual(merged.map(row=>`${row.driverName}|${row.className}`).sort(),[
  'HAIDEN HICKS|2-Wheel Drive Buggy','NATHAN NOTLEY|4-Wheel Drive Buggy']);
});

test('duplicated LiveRC full name collapses into the correct driver',()=>{
 const meeting={eventId:'123',title:'SWORD Round 1',date:'2026-10-04',type:'sword'};
 const live=[
  {driverName:'NATHAN NOTLEY',className:'4-Wheel Drive Buggy',transponder:'4663156'},
  {driverName:'NATHAN NOTLEY NATHAN NOTLEY',className:'4-Wheel Drive Buggy',transponder:'4663156'}];
 const merged=mergeWixEntries(meeting,live,{liveRcEventId:'123',entries:[]});
 assert.equal(merged.length,1);
 const published=enrichNextEventEntries(meeting,merged);
 assert.equal(published.entries[0].driverKey,'NATHAN-NOTLEY');
 assert.equal(published.entries[0].driverName,'Nathan Notley');
});

test('Wix chassis stays attached to the entered class',()=>{
 const meeting={eventId:'123'};
 const wix={liveRcEventId:'123',entries:[
  {driverName:'DAVID MILFORD',className:'2-Wheel Drive Buggy',transponder:'5097267',chassis:'R1 Wurks'},
  {driverName:'DAVID MILFORD',className:'4-Wheel Drive Buggy',transponder:'5097267',chassis:'Schumacher'}]};
 const published=enrichNextEventEntries(meeting,mergeWixEntries(meeting,[],wix));
 assert.equal(published.entries.find(row=>row.className==='2-Wheel Drive Buggy').chassis,'R1 Wurks');
 assert.equal(published.entries.find(row=>row.className==='4-Wheel Drive Buggy').chassis,'Schumacher');
});

test('a Wix chassis is class-specific and cannot be replaced by another class’s driver setting',()=>{
 const meeting={eventId:'123'};
 const rows=[{driverName:'MATT WOODIWISS',className:'Vintage',chassis:'Schumacher',transponder:'3753291'}];
 const result=enrichNextEventEntries(meeting,rows,{}, {drivers:{'MATT-WOODIWISS':{chassis:'XRay'}}});
 assert.equal(result.entries[0].chassis,'Schumacher');
});

test('a Wix nickname merges with the unique same-class LiveRC transponder',()=>{
 const meeting={eventId:'123'};
 const live=[
  {driverName:'CHRIS LEONARD',className:'2-Wheel Drive Buggy',transponder:'7956159'},
  {driverName:'ANOTHER DRIVER',className:'4-Wheel Drive Buggy',transponder:'7956159'}];
 const wix={liveRcEventId:'123',entries:[
  {driverName:'CHRISWITHAC RC',className:'2-Wheel Drive Buggy',transponder:'7956159'}]};
 const merged=mergeWixEntries(meeting,live,wix);
 assert.equal(merged.length,2);
 assert.equal(merged.filter(row=>row.className==='2-Wheel Drive Buggy').length,1);
 assert.equal(merged.find(row=>row.className==='2-Wheel Drive Buggy').driverName,'CHRIS LEONARD');
});

import {parseBooking,matchBooking} from './booking-calendar.mjs';
test('different booked drivers sharing a number remain separate entries',()=>{
 const meeting={eventId:'123'};
 const live=[{driverName:'MATT WOODIWISS',className:'2-Wheel Drive Buggy',transponder:'6991518'}];
 const wix={liveRcEventId:'123',entries:[
  {driverName:'CARL TURNER',className:'2-Wheel Drive Buggy',transponder:'6991518'},
  {driverName:'MATT WOODIWISS',className:'2-Wheel Drive Buggy',transponder:'3042886'}]};
 const rows=mergeWixEntries(meeting,live,wix);
 assert.equal(rows.length,2);
 assert.equal(rows.find(r=>r.driverName==='MATT WOODIWISS').transponder,'3042886');
});
test('booking matches exact date and type, not a guessed slug', () => {
 const url='https://www.cobracardiff.co.uk/event-details-1/cobra-sword-round-1';
 const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Event',name:'COBRA SWORD Round 1',startDate:'2026-10-04T08:00:00+01:00',eventStatus:'https://schema.org/EventScheduled'})+'</script>';
 const bookings=parseBooking(html,url);
 assert.equal(matchBooking({date:'2026-10-04',type:'sword'},bookings),url);
 assert.equal(matchBooking({date:'2026-10-11',type:'sword'},bookings),'');
 assert.equal(matchBooking({date:'2026-10-04',type:'club'},bookings),'');
 assert.equal(matchBooking({date:'2026-10-04',type:'sword'},[...bookings,{...bookings[0],url:url+'-other'}]),'');
 assert.deepEqual(parseBooking(html.replace('EventScheduled','EventCancelled'),url),[]);
 assert.deepEqual(parseBooking(html,'https://example.com/event-details-1/fake'),[]);
});

test('last meeting remains for one calendar month unless a future date is published', () => {
 const last = {...current, date:'2026-03-21', completed:true};
 const next = {...future, date:'2026-10-04'};
 assert.equal(nextMeeting([last],'',new Date('2026-04-20T22:59:59Z')),last);
 assert.equal(nextMeeting([last],'',new Date('2026-04-20T23:00:00Z')),null);
 assert.equal(nextMeeting([last,next],'',new Date('2026-03-22T12:00Z')),next);
 assert.equal(nextMeeting([],'',now),null);
});
test('one-month fallback clamps month-end and crosses year boundaries', () => {
 const jan = {...current,date:'2026-01-31'};
 assert.equal(nextMeeting([jan],'',new Date('2026-02-27T23:59:59Z')),jan);
 assert.equal(nextMeeting([jan],'',new Date('2026-02-28T00:00:00Z')),null);
 const dec = {...current,date:'2026-12-21'};
 assert.equal(nextMeeting([dec],'',new Date('2027-01-20T23:59:59Z')),dec);
 assert.equal(nextMeeting([dec],'',new Date('2027-01-21T00:00:00Z')),null);
});

// A manually chosen brand survives repeated old LiveRC data, but releases
// permanently when LiveRC supplies a different value.
import {chassisChoice, releaseChangedChoices} from './chassis-choice.mjs';
test('manual chassis remains until a changed LiveRC brand supersedes it',()=>{
 const rule={chassis:'Team Associated',mode:'until-liverc-change',livercAtSave:'Xray'};
 assert.equal(chassisChoice(rule,'Xray'),'Team Associated');
 assert.equal(chassisChoice(rule,''),'Team Associated');
 assert.equal(chassisChoice(rule,'Schumacher'),'Schumacher');
 const choices={drivers:{DRIVER:rule}};
 releaseChangedChoices(choices,{DRIVER:{name:'Schumacher'}});
 assert.equal(choices.drivers.DRIVER.chassis,'');
 assert.equal(chassisChoice(choices.drivers.DRIVER,'Xray'),'Xray');
 assert.equal(chassisChoice({chassis:'Kyosho'},'Xray'),'Kyosho');
});

test('January Club Day on hold stays out of calendar rebuilds and booking links', async () => {
  const {bookingUrlForEvent,bookingEvents} = await import('../public/assets/booking-events.js');
  const held = bookingEvents['club:2027-01-10'];
  const events = calendarMeetings([
    {name:'Club Day', date:'2027-01-10', liveRcEventId:'518559'},
    {name:'SWORD Round 4', date:'2027-01-24', liveRcEventId:'518560'}
  ]);
  assert.equal(events[0].date, held.hidden ? '2027-01-24' : '2027-01-10');
  assert.equal(Boolean(bookingUrlForEvent({type:'club',date:'2027-01-10',bookingEventId:held.id})), !held.hidden);
});
