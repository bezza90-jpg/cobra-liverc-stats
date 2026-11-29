import {readFile} from 'node:fs/promises';
import {syncApprovedTracks} from './sync-approved-tracks.mjs';

const read = async path => JSON.parse(await readFile(new URL('../public/'+path,import.meta.url),'utf8'));
const {assignments} = await read('data/approved-track-assignments.json');
const {events} = await read('virtual-race-replay/catalog.json');
const gallery = await read('data/track-gallery.json');
const pending = assignments.filter(plan => {
  const meetings = events.filter(e => e.date === plan.eventDate && /^\d+$/.test(String(e.id)));
  return meetings.length && (Object.hasOwn(gallery.events,plan.trackId) ||
    gallery.flyoverEvents.includes(plan.trackId) ||
    meetings.some(e => gallery.events[e.id]?.date !== plan.eventDate || !gallery.flyoverEvents.includes(String(e.id))));
});
if (pending.length) {
  await syncApprovedTracks();
  console.log('Rebuilt approved gallery assignments for '+pending.map(p=>p.eventDate).join(', '));
}
