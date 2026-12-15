import {setupCalendar, monthName} from '../events/calendar-view.js?v=visible-book-button';
import {getEventCalendar, londonDate} from '../assets/event-calendar.js';
import {bookingEvent, bookingUrlForEvent} from '../assets/booking-events.js';

const allMeetings = document.querySelector('#upcoming-meetings');
const grid = allMeetings || document.querySelector('#starting-grid');
const updateCalendar = allMeetings ? setupCalendar() : null;
const dateFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'Europe/London'});
const openingFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', timeZone:'Europe/London'});

function card(event, now) {
  const row = document.createElement('article');
  row.className = event.type === 'gpw' ? 'event-row gpw' : 'event-row';
  row.innerHTML = '<img alt=""><div><span class="event-date"></span><h3></h3><p></p><span class="pill"></span></div><div class="event-cta"><a class="button"></a></div>';
  const sword = event.type === 'sword';
  const club = event.type === 'club';
  row.querySelector('img').src = sword ? '/assets/migration/sword-logo-card.webp' : event.type === 'gpw' ? '/assets/gpw-logo.webp' : '/assets/cobra-header-logo.png';
  const title = sword && /SWORD Round \d+/i.test(event.title) ? 'COBRA ' + event.title.match(/SWORD Round \d+/i)[0] : club && /^Club Day\b/i.test(event.title) ? 'COBRA club day' : event.title;
  row.querySelector('h3').textContent = title;
  const formatDate = date => dateFormat.format(new Date(date + 'T12:00:00Z'));
  const dates = event.endDate && event.endDate !== event.date ? formatDate(event.date) + ' – ' + formatDate(event.endDate) : formatDate(event.date);
  row.querySelector('.event-date').textContent = dates + ' · ' + (event.venue || 'House of Sport, Cardiff');
  row.querySelector('p').textContent = sword ? '2WD · 4WD · Juniors' : club ? 'Club racing · choose your classes during booking' : '';
  const booking = bookingEvent(event);
  const url = bookingUrlForEvent(event);
  const opens = Date.parse(booking?.opensAt);
  const gpw2026 = booking?.id === '50b9c26d-f5c3-4b52-892e-f04509eb9730';
  const closed = gpw2026 || event.bookingClosed === true || Date.parse(event.bookingCloseAt) <= now;
  const open = url && !closed && opens <= now;
  row.querySelector('.pill').textContent = closed ? 'Booking closed' : opens > now ? 'Entries open ' + openingFormat.format(opens) : open ? 'Booking is open' : 'Scheduled';
  const link = row.querySelector('a');
  link.href = gpw2026 ? '/grand-prix-wales/event-guide/' : open ? url : '/events/';
  link.textContent = gpw2026 ? 'Event guide' : open ? 'Book this event' : 'Event details';
  if (allMeetings && !gpw2026 && !open) row.querySelector('.event-cta').remove();
  if (open) {
    const logo = row.querySelector('img');
    const action = document.createElement('a');
    action.href = url;
    action.setAttribute('aria-label', 'Booking is open – book ' + event.title);
    logo.replaceWith(action);
    action.append(logo);
  }
  return row;
}

let cachedEvents;
let lastRender;
function render() {
  if (!cachedEvents) return;
  const now = new Date();
  const today = londonDate(now);
  const listed = cachedEvents.filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && !e.cancelled && !/cancelled|postponed|\btest\b/i.test(e.title || ''));
  const openLinks = new Map();
  const events = listed.filter(e => (e.endDate || e.date) >= today && !e.completed)
    .sort((a,b) => a.date.localeCompare(b.date));
  const cards = [];
  let lastMonth;
  for (const event of allMeetings ? events : events.slice(0,3)) {
    const month = event.date.slice(0,7);
    if (allMeetings && month !== lastMonth) {
      const heading = document.createElement('h2');
      heading.className = 'month';
      heading.textContent = monthName(month);
      cards.push(heading);
      lastMonth = month;
    }
    const row = card(event,now);
    const link = row.querySelector('.event-cta a');
    if (link && row.querySelector('.pill').textContent === 'Booking is open') openLinks.set(event,link.href);
    cards.push(row);
  }
  updateCalendar?.(listed,today,openLinks);
  const signature = JSON.stringify(cards.map(node => node.outerHTML));
  if (signature === lastRender) return;
  grid.replaceChildren(...cards);
  if (!cards.length) grid.textContent = 'No upcoming meetings are listed yet.';
  lastRender = signature;
}

async function refresh() {
  render();
  try {
    const calendar = await getEventCalendar();
    if (!Array.isArray(calendar.events)) throw Error('Invalid calendar');
    cachedEvents = calendar.events;
    render();
  } catch {
    if (!cachedEvents) grid.textContent = 'The race calendar is temporarily unavailable.';
  }
}
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('pageshow', refresh);

