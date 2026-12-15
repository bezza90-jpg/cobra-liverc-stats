import {installCalendarButton} from './calendar-download.js';
import { nextMeeting, londonDate, getEventCalendar } from './event-calendar.js?v=20261122-shared-calendar';
import {bookingEvent, bookingUrlForEvent} from './booking-events.js';
async function installTrackPreview(event, booking) {
  if (!event?.date || !booking) return;
  const id = bookingEvent(event)?.id;
  if (!id) return;
  try {
    const response = await fetch('../data/approved-track-assignments.json', {cache:'no-cache'});
    if (!response.ok) return;
    const {assignments} = await response.json();
    const track = assignments.find(item => item.eventId === id && item.eventDate === event.date && item.approvedAt);
    if (!track || !/^[a-z0-9-]+$/i.test(track.trackId)) return;
    const href = '../virtual-race-replay/track-' + track.trackId + '-flyover.html';
    // A new assignment may be visible before its generated flyover is deployed.
    const page = await fetch(href, {cache:'no-cache'});
    if (!page.ok) return;
    const html = await page.text();
    if (!html.includes('data-track-event="' + track.trackId + '"') || !html.includes('data-track-mode="flyover"')) return;
    const link = document.createElement('a');
    link.id = 'eventTrackPreview';
    link.className = 'info-action';
    link.href = href;
    link.target = '_top';
    link.textContent = 'Track preview';
    booking.after(link);
  } catch {
    // Keep booking and meeting details available if the optional preview is offline.
  }
}

(async () => {
  'use strict';
  const element = id => document.getElementById(id);
  try {
    const [eventResponse, scheduleResponse, calendar] = await Promise.all([
      fetch('../data/current-event.json', {cache:'no-cache'}),
      element('scheduleSteps') ? fetch('../data/race-day-schedules.json', {cache:'no-cache'}) : Promise.resolve(null),
      getEventCalendar()
    ]);
    if (!eventResponse.ok || (scheduleResponse && !scheduleResponse.ok)) throw Error('Event information unavailable');
    const settings = await eventResponse.json();
    const meeting = nextMeeting(calendar.events);
    const event = {venue:settings.venue, ...meeting};
    const schedules = scheduleResponse ? await scheduleResponse.json() : {};
    const type = new URLSearchParams(location.search).get('type') || event.type;
    const kind = type === 'sword' ? 'sword' : 'club';
    if (element('eventTitle')) {
      element('eventTitle').textContent = event.title || 'Next COBRA race meeting';
      element('eventType').textContent = event.type === 'sword' ? 'SWORD Championship' : event.type === 'club' ? 'COBRA Club Series' : 'Upcoming meeting';
      element('eventDate').textContent = event.date ? new Date(event.date + 'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}) : 'Next meeting to be announced';
      if (event.date === '2026-11-29' && !element('vintageFullNotice')) {
        const notice = document.createElement('p');
        notice.id = 'vintageFullNotice';
        notice.className = 'event-entries-empty';
        const heading = document.createElement('strong');
        heading.textContent = 'Vintage is full · reserves only';
        notice.append(heading, '. Please contact race control to request a reserve place. No payment is due.');
        element('eventDate').after(notice);
      }
      element('eventVenue').textContent = event.venue || 'Cardiff City House of Sport, Cardiff CF11 8AW';
      if (element('eventDirections')) element('eventDirections').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(event.venue || 'Cardiff City House of Sport, Clos Parc Morganwg, Cardiff CF11 8AW');
      if (event.resultsUrl && /^https:\/\//.test(event.resultsUrl)) element('eventResults').href = event.resultsUrl;
      if (event.eventId) element('eventPodium').href = '../podiums/?event=' + encodeURIComponent(event.eventId);
      const booking = element('eventBooking');
      void installTrackPreview(event, booking);
      const bookingUrl = bookingUrlForEvent(event);
      if (booking && bookingUrl) {
        booking.href = bookingUrl;
        booking.hidden = false;
        if (event.bookingCloseAt) {
          const closed = event.bookingClosed || Date.now() >= Date.parse(event.bookingCloseAt);
          booking.hidden = Boolean(closed);
          if (!closed && Date.now() >= Date.parse(event.bookingOpenAt)) booking.textContent = 'Booking is open · Book now';
          if (closed) element('eventDate').textContent += ' · Booking closed';
        }
      }
      if (meeting) installCalendarButton(event, element('eventCalendarActions'));
      if (element('quickSchedule')) element('quickSchedule').href = '../schedule/?type=' + (event.type === 'sword' ? 'sword' : 'club');
      element('scheduleLink').hidden = !meeting;
      element('scheduleLink').href = '../schedule/?type=' + (event.type === 'sword' ? 'sword' : 'club');
    }
    if (element('scheduleSteps')) {
      element('scheduleTitle').textContent = kind === 'sword' ? 'SWORD race day' : 'Club race day';
      const scheduledMeeting = nextMeeting(calendar.events, kind);
      element('scheduleEvent').textContent = scheduledMeeting ? scheduledMeeting.title : 'Next meeting to be announced.';
      if (scheduledMeeting?.eventId === '518557' && kind === 'club') {
        element('scheduleEvent').textContent += ' — Heat allocation for each qualifying round: 5 heats for 2WD and 3 heats for 4WD. Round and finish times below are approximate. Follow race control for the running order.';
      }
      for (const entry of schedules.events?.[scheduledMeeting?.eventId] || schedules[kind] || []) {
        const row = document.createElement('li');
        const content = document.createElement('div');
        content.className = 'schedule-content';
        const name = document.createElement('strong'); name.textContent = entry.label;
        content.append(name);
        for (const paragraph of (entry.description || '').split(/\n\s*\n/).filter(Boolean)) {
          const description = document.createElement('p');
          description.className = 'schedule-description';
          description.textContent = paragraph;
          content.append(description);
        }
        const time = document.createElement('span');
        time.className = 'schedule-time';
        time.textContent = entry.time || 'To be confirmed';
        row.append(content,time); element('scheduleSteps').append(row);
      }
    }
  } catch (_) {
    if (element('eventDate')) element('eventDate').textContent = 'Meeting information is temporarily unavailable. Please check LiveRC or race control.';
    if (element('scheduleSteps')) element('scheduleSteps').textContent = 'Schedule unavailable; check your event booking.';
  }
})();

// Refresh a page left open overnight once the UK meeting date changes.
const openedDate = londonDate();
setInterval(() => { if (londonDate() !== openedDate) location.reload(); }, 30000);
