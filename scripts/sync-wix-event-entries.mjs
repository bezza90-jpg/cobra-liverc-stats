import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {validTransponder} from './lib/transponder-history.mjs';
import {clubConfig} from './club-config.mjs';
import {publicEntryFeed} from './lib/public-entry-data.mjs';

const API='https://www.wixapis.com';
export const TICKETS=clubConfig.wix.ticketTypes;
const PUBLIC_DRIVER_NAME_ALIASES=new Map([
  ['THOMAS SPENCER JENKINS','TOM JENKINS']
]);

function canonicalPublicDriverName(value) {
  return PUBLIC_DRIVER_NAME_ALIASES.get(value) || value;
}

export function bookingSlug(url) {
  try { return new URL(url).pathname.split('/').filter(Boolean).at(-1) || ''; }
  catch { return ''; }
}
export function londonDate(now=new Date()) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const value=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}
export function formMapping(event) {
  const result={};
  const wanted=new Set(['Classes to enter','Classes Entered',...Object.values(TICKETS).flatMap(([,number,chassis])=>[number,chassis]).filter(Boolean)]);
  for (const control of event?.form?.controls || []) for (const input of control.inputs || []) {
    const match=[...wanted].find(label=>label.toLowerCase()===String(input.label || '').trim().toLowerCase());
    if (match && input.name) result[match]=input.name;
  }
  return result;
}
function answers(form) {
  return Object.fromEntries((form?.inputValues || []).map(field=>[field.inputName,String(field.values?.length ? field.values.join(', ') : (field.value ?? '')).trim()]));
}
function sameName(a,b) {
  const clean=value=>String(value || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  return clean(`${a?.firstName || ''}${a?.lastName || ''}`)===clean(`${b?.firstName || ''}${b?.lastName || ''}`);
}
export function publicDriverName(firstValue,lastValue) {
  const first=String(firstValue || '').trim().replace(/\s+/g,' ');
  const last=String(lastValue || '').trim().replace(/\s+/g,' ');
  if (!first || !last) return '';
  // Wix occasionally stores the full name in both guest fields. It can also
  // repeat the surname once at the join. Keep the safe public name concise.
  if (first.includes(' ') && first.toUpperCase()===last.toUpperCase()) return canonicalPublicDriverName(first.toUpperCase());
  const words=`${first} ${last}`.toUpperCase().split(/\s+/).filter(Boolean);
  const collapsed=words.filter((word,index)=>index<2 || word!==words[index-1]);
  return canonicalPublicDriverName(collapsed.join(' '));
}
export function publicEntries(guest,order,mapping) {
  const details=guest.guestDetails || {};
  if (guest.inactive || ['NOT_ATTENDING','CANCELED','CANCELLED'].includes(guest.attendanceStatus)) return [];
  if (guest.attendanceStatus!=='ATTENDING' || !['PAID','FREE'].includes(order.status)) return [];
  const ticket=(order.tickets || []).find(row=>row.ticketNumber===guest.ticketNumber);
  if (!ticket) throw Error('An attending paid ticket could not be matched; retaining the published roster.');
  if (ticket.canceled || ticket.archived || order.archived) return [];
  const values={...(sameName(order,details) ? answers(order.checkoutForm) : {}),...answers(ticket.guestDetails?.form),...answers(details.formResponse)};
  const ticketName=ticket.name || ticket.ticketName || '';
  // Reserve tickets buy a normal class place, but their hidden buffer must not
  // increase public capacity or replace the normal ticket IDs in the feed.
  const reserveMatch=/^(2WD|4WD|Junior) SWORD Reserve (Entry|Pool)$/.exec(ticketName);
  const reserveBase=reserveMatch ? reserveMatch[1]+' Entry' : ''; 
  const definition=TICKETS[ticketName] || TICKETS[reserveBase] || (ticketName==='Junior Driver' ? TICKETS['Junior Entry'] : undefined);
  let definitions=definition ? [definition] : [];
  const driverName=publicDriverName(details.firstName,details.lastName);
  const single=ticketName==='Adult \u2014 One Class';
  const invitation=ticketName==='Club team invitation' && (order.status==='FREE' || ticket.free===true);
  if (invitation || single || ticketName==='Adult Double Class' || ticketName==='Adult \u2014 Two Classes') {
    const fields=invitation?['Classes Entered','Classes to enter']:['Classes to enter','Classes Entered'];
    const selection=fields.map(label=>values[mapping[label] || label]).find(Boolean);
    const selected=String(selection || '').split(/[,;\n]+/).map(value=>value.trim()).filter(Boolean);
    const classDefinitions={'2WD':TICKETS['2WD Entry'],'4WD':TICKETS['4WD Entry'],'VINTAGE':TICKETS['Vintage Entry'],'TRUCKS':TICKETS['Mother Trucker Entry']};
    definitions=selected.map(value=>{
      const name=value.toUpperCase().replace(/\s+/g,' ');
      const aliases={'2-WHEEL DRIVE BUGGY':'2WD','4-WHEEL DRIVE BUGGY':'4WD','2WD ENTRY':'2WD','4WD ENTRY':'4WD','VINTAGE ENTRY':'VINTAGE','TRUCK':'TRUCKS','MOTHER TRUCKER ENTRY':'TRUCKS','MOTHER TRUCKERS ENTRY':'TRUCKS'};
      if (invitation && ['JUNIOR','JUNIOR RACERS'].includes(name)) return TICKETS['Junior Entry'];
      return classDefinitions[aliases[name] || name];
    });
    const names=definitions.map(item=>item?.[0]);
    // These legacy one-class forms already have both entries confirmed by Race Control.
    // Scope the exception to the verified event, driver and exact pair of classes.
    const legacyPair=order.eventId==='9147a804-de9d-4d34-b73e-8138a2d3ab43' && single &&
      ((driverName==='JAMIE DAVIES' && names.includes('Vintage')) ||
       (driverName==='MARTYN HADLEY' && names.includes('Trucks'))) && names.includes('2-Wheel Drive Buggy');
    const expectedCount=single && !legacyPair ? 1 : 2;
    if (!names.length || (!invitation && names.length!==expectedCount) || names.includes(undefined) || new Set(names).size!==names.length) {
      throw Error('A paid class ticket has incomplete or unrecognised class selections; retaining the published roster.');
    }
  }
  if (!definitions.length) throw Error('Unrecognised attending paid Wix ticket type: '+ticketName+'; retaining the published roster.');
  if (!driverName) throw Error('An attending paid ticket has incomplete driver details; retaining the published roster.');
  return definitions.map(([className,label,chassisLabel])=>{
    const number=values[mapping[label] || label] || '';
    const chassis=chassisLabel ? String(values[mapping[chassisLabel] || chassisLabel] || '').trim().slice(0,80) : '';
    return {driverName,className,transponder:validTransponder(number) ? number : '',...(chassis ? {chassis} : {})};
  });
}
export function publicEntry(guest,order,mapping) { return publicEntries(guest,order,mapping)[0] || null; }

export const SEASON_CLASS_OVERRIDES=[
  {driverName:'HAIDEN HICKS',from:'2026-09-01',to:'2027-08-31',bookedClass:'Junior Racers',raceClass:'2-Wheel Drive Buggy'}
];
export function applySeasonClassOverrides(entries,eventDate) {
  return entries.map(row=>{
    const name=String(row.driverName || '').trim().replace(/\\s+/g,' ').toUpperCase();
    const rule=SEASON_CLASS_OVERRIDES.find(item=>item.driverName===name && item.bookedClass===row.className && eventDate>=item.from && eventDate<=item.to);
    return rule ? {...row,className:rule.raceClass} : row;
  });
}

export function entriesFromOrders(orders,guests,mapping) {
  const guestByTicket=new Map(guests.filter(row=>row.guestType==='TICKET_HOLDER').map(row=>[row.ticketNumber,row]));
  const timestamp=order=>Date.parse(order._createdDate || order.createdDate || order.created || '') || 0;
  return orders.slice().sort((a,b)=>timestamp(a)-timestamp(b)).flatMap(order=>{
    if (!['PAID','FREE'].includes(order.status) || order.archived) return [];
    if (!Array.isArray(order.tickets)) throw Error('Paid Wix order has no ticket data; retaining the published roster.');
    return order.tickets.flatMap(ticket=>{
      const guest=guestByTicket.get(ticket.ticketNumber) || {ticketNumber:ticket.ticketNumber,attendanceStatus:'ATTENDING',guestDetails:ticket.guestDetails || {}};
      return publicEntries(guest,order,mapping);
    });
  });
}

async function request(path,site,key,payload) {
  const response=await fetch(API+path,{method:payload ? 'POST':'GET',headers:{Authorization:key,'wix-site-id':site,'Content-Type':'application/json'},body:payload ? JSON.stringify(payload):undefined});
  if (!response.ok) throw Error(`Wix returned HTTP ${response.status}. Check the site ID and read-only Events permission.`);
  return response.json();
}
async function upcomingEvents(site,key) {
  const result=[];
  for (let offset=0;offset<1000;offset+=100) {
    const data=await request('/events/v3/events/query',site,key,{query:{filter:{status:{$eq:'UPCOMING'}},paging:{limit:100,offset},sort:[{fieldName:'dateAndTimeSettings.startDate',order:'ASC'}]},fields:['FORM']});
    if (!Array.isArray(data.events)) throw Error('Wix did not return upcoming events.');
    result.push(...data.events); if (data.events.length<100) return result;
  }
  throw Error('Wix returned too many upcoming events.');
}
async function ticketDefinitions(eventId,site,key) {
  const data=await request('/events-ticket-definitions/v3/ticket-definitions/query',site,key,{query:{filter:{eventId:{$eq:eventId}},paging:{limit:100,offset:0}}});
  if (!Array.isArray(data.ticketDefinitions)) throw Error('Wix ticket definitions were incomplete; retaining the published roster.');
  return data.ticketDefinitions;
}
export function ticketLimitsFromDefinitions(definitions) {
  const limits={};
  for (const ticket of definitions) {
    const definition=TICKETS[String(ticket.name || '').trim()];
    const limit=Number(ticket.actualLimit ?? ticket.initialLimit);
    if (!definition || !Number.isInteger(limit) || limit<0) continue;
    limits[definition[0]]=(limits[definition[0]] || 0)+limit;
  }
  return limits;
}
export function reserveTicketsFromDefinitions(definitions) {
  const tickets={};
  for (const ticket of definitions) {
    const definition=TICKETS[String(ticket.name || '').trim()];
    const className=definition?.[0], id=String(ticket.id || '').trim();
    if (!className || !id) continue;
    (tickets[className] ||= []).push(id);
  }
  return tickets;
}
async function guests(eventId,site,key) {
  const result=[]; let cursor='';
  for (let page=0;page<1000;page++) {
    const query=cursor ? {cursorPaging:{limit:100,cursor}} : {filter:{eventId:{$eq:eventId}},cursorPaging:{limit:100}};
    const data=await request('/events/v2/guests/query',site,key,{query,fields:['GUEST_DETAILS']});
    if (!Array.isArray(data.guests)) throw Error('Wix guest response was incomplete.');
    result.push(...data.guests); cursor=data.pagingMetadata?.cursors?.next || ''; if (!cursor) return result;
  }
  throw Error('Wix guest list exceeded the paging limit.');
}
async function order(eventId,number,site,key) {
  const path=`/events/v1/events/${encodeURIComponent(eventId)}/orders/${encodeURIComponent(number)}?fieldset=DETAILS&fieldset=FORM&fieldset=TICKETS`;
  const data=await request(path,site,key); if (!data.order) throw Error('A Wix order could not be read.'); return data.order;
}

async function listOrders(eventId,site,key) {
  const result=[];
  for (let offset=0;offset<100000;offset+=100) {
    const data=await request('/events/v1/orders?eventId='+encodeURIComponent(eventId)+'&offset='+offset+'&limit=100&fieldset=DETAILS&fieldset=FORM&fieldset=TICKETS',site,key);
    if (!Array.isArray(data.orders) || !Number.isInteger(data.total)) throw Error('Wix order list was incomplete; retaining the published roster.');
    result.push(...data.orders);
    if (result.length===data.total) return result;
    if (result.length>data.total || data.orders.length<100) throw Error('Wix order pagination was incomplete; retaining the published roster.');
  }
  throw Error('Wix order list exceeded paging limit.');
}

export function assertRosterContinuity(previous, next, approvedRemovals=[]) {
  if (!previous || !previous.wixEventId || previous.wixEventId!==next.wixEventId || previous.eventDate!==next.eventDate) return;
  const key=row=>String(row.driverName || '').trim().replace(/\s+/g,' ').toUpperCase()+'|'+String(row.className || '').trim().toUpperCase();
  const current=new Set((next.entries || []).map(key));
  const approved=new Set(approvedRemovals.map(key));
  const missing=(previous.entries || []).filter(row=>!current.has(key(row)) && !approved.has(key(row)));
  if (missing.length) throw Error('Wix sync would remove '+missing.length+' previously published class entries from the same event; keeping the last complete roster. Diagnose cancellations, renamed tickets or incomplete API data before approving removals.');
}

async function writeIfChanged(file,value,approvedRemovals=[]) {
  const previous=JSON.parse(await readFile(file,'utf8').catch(()=> 'null'));
  assertRosterContinuity(previous,value,approvedRemovals);
  if (entrySnapshot(previous)===entrySnapshot(value)) return false;
  const output=JSON.stringify(value,null,2)+'\n';
  if (await readFile(file,'utf8').catch(()=> '')===output) return false;
  const temp=new URL(file.href+'.tmp'); await writeFile(temp,output); await rename(temp,file); return true;
}

export function mergeAdminEntries(value,admin) {
  if (!admin || admin.wixEventId!==value.wixEventId || admin.eventDate!==value.eventDate || String(admin.liveRcEventId)!==String(value.liveRcEventId)) return value;
  const key=row=>String(row.driverName || '').trim().replace(/\s+/g,' ').toUpperCase()+'|'+row.className;
  const removals=admin.removeEntries || [];
  for (const row of removals) if (!row.driverName || !['2-Wheel Drive Buggy','4-Wheel Drive Buggy','Junior Racers','Trucks','Vintage'].includes(row.className)) throw Error('Invalid confirmed admin removal; retaining the published roster.');
  const removedKeys=new Set(removals.map(key));
  const entries=value.entries.filter(row=>!removedKeys.has(key(row))), keys=new Set(entries.map(key));
  let added=0;
  for (const row of admin.entries || []) {
    if (!row.driverName || !['2-Wheel Drive Buggy','4-Wheel Drive Buggy','Junior Racers','Trucks','Vintage'].includes(row.className)) throw Error('Invalid confirmed admin entry; retaining the published roster.');
    if (!keys.has(key(row))) {entries.push({...row,driverName:row.driverName.toUpperCase()});keys.add(key(row));added++;}
  }
  return {...value,entries,entrySources:{wix:entries.length-added,admin:added}};
}

export function entrySnapshot(value) {
  if (!value) return '';
  const {updatedAt,...snapshot}=value;
  return JSON.stringify(snapshot);
}
export async function sync({site,key}) {
  if (!site || !key) throw Error('Wix sync credentials are missing; entries have not been refreshed.');
  const calendar=JSON.parse(await readFile(new URL('../public/data/event-calendar.json',import.meta.url),'utf8'));
  const today=londonDate();
  const meeting=(calendar.events || []).filter(event=>event.date>=today && event.bookingUrl).sort((a,b)=>a.date.localeCompare(b.date))[0];
  if (!meeting) throw Error(`No upcoming ${clubConfig.shortName} event with a Wix booking page was found.`);
  const slug=bookingSlug(meeting.bookingUrl), events=await upcomingEvents(site,key);
  const event=events.find(row=>row.slug===slug);
  if (!event) throw Error(`No upcoming Wix event matched ${slug}.`);
  const mapping=formMapping(event);
  const [rows,orders,definitions]=await Promise.all([guests(event.id,site,key),listOrders(event.id,site,key),ticketDefinitions(event.id,site,key)]);
  const counts={}; for (const order of orders) counts[order.status]=(counts[order.status] || 0)+1;
  console.log('Wix order statuses: '+JSON.stringify(counts));
  const entries=applySeasonClassOverrides(entriesFromOrders(orders,rows,mapping),meeting.date);
  const unique=new Map(entries.map(row=>[`${row.driverName}|${row.className}`,row]));
  let value={liveRcEventId:String(meeting.eventId || ''),wixEventId:event.id,eventTitle:meeting.title,eventDate:meeting.date,updatedAt:new Date().toISOString(),ticketLimits:ticketLimitsFromDefinitions(definitions),reserveTicketDefinitionIds:reserveTicketsFromDefinitions(definitions),entries:[...unique.values()].sort((a,b)=>a.className.localeCompare(b.className)||a.driverName.localeCompare(b.driverName))};
  const admin=JSON.parse(await readFile(new URL('../public/data/admin-event-entries.json',import.meta.url),'utf8').catch(error=>{if (error.code==='ENOENT') return 'null';throw error;}));
  value=mergeAdminEntries(value,admin);
  value.entries=value.entries.sort((a,b)=>a.className.localeCompare(b.className)||a.driverName.localeCompare(b.driverName));
  console.log('Published entry sources: '+JSON.stringify(value.entrySources || {wix:value.entries.length,admin:0}));
  const publicValue=publicEntryFeed(value);
  return {configured:true,changed:await writeIfChanged(new URL('../public/data/wix-current-event-entries.json',import.meta.url),publicValue,admin?.removeEntries || []),entries:publicValue.entries.length};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result=await sync({site:process.env.WIX_SITE_ID,key:process.env.WIX_API_KEY});
  console.log(result.configured ? `Wix current event: ${result.entries} entries; ${result.changed ? 'updated':'unchanged'}.` : 'Wix sync is not configured; add WIX_SITE_ID and WIX_API_KEY repository secrets.');
}
