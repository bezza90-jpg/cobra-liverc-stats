const countdown = document.querySelector('[data-booking-countdown]');
if (countdown) {
  countdown.textContent = 'Booking closed';
  const opening = document.querySelector('.gpw-card-opening');
  if (opening) opening.textContent = 'Booking closed';
  const link = document.querySelector('[data-gpw-booking-link]');
  if (link) { link.href = '/grand-prix-wales/event-guide/'; link.textContent = 'Event guide →'; }
  const waiting = document.querySelector('[data-gpw-booking-waiting]');
  if (waiting) waiting.hidden = true;
}
