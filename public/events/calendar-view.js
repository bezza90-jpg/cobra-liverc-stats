import {londonDate} from '../assets/event-calendar.js';

const months = new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
export function monthName(isoMonth) {
  return months.format(new Date(isoMonth + '-01T12:00:00Z'));
}

export function setupCalendar() {
  const grid = document.getElementById('calendar-grid');
  const title = document.getElementById('calendar-title');
  const gpw = document.getElementById('gpw-2026');
  let current = londonDate().slice(0,7);
  let selected = current;
  let meetings = [];
  let bookingLinks = new Map();
  function draw() {
    title.textContent = monthName(selected);
    const [year, month] = selected.split('-').map(Number);
    const first = new Date(Date.UTC(year,month-1,1));
    const cells = [];
    function cell(className, text) {
      const item = document.createElement('div');
      item.className = className;
      item.textContent = text;
      cells.push(item);
      return item;
    }
    for (const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) cell('dow',day);
    for (let i=0;i<(first.getUTCDay()+6)%7;i++) cell('','');
    const last = new Date(Date.UTC(year,month,0)).getUTCDate();
    for (let d=1;d<=last;d++) {
      const iso = selected+'-'+String(d).padStart(2,'0');
      const item = cell('day',String(d));
      const weekend = iso >= gpw.dataset.start && iso <= gpw.dataset.end;
      if (weekend) {
        const label = document.createElement('small');
        label.append(gpw.content.cloneNode(true));
        item.append(label);
        item.classList.add('event');
      }
      for (const event of meetings) {
        if (iso < event.date || iso > (event.endDate || event.date) || (weekend && event.type === 'gpw')) continue;
        item.classList.add('event');
        const label = document.createElement('small');
        const name = event.type === 'club' ? 'Club day' : event.title;
        const url = bookingLinks.get(event);
        if (url) {
          const link = document.createElement('a');
          link.href = url;
          label.textContent = name;
          link.textContent = 'Book';
          link.classList.add('calendar-book-button');
          link.setAttribute('aria-label', 'Book ' + name + ' on ' + iso);
          label.append(link);
          if (meetings.filter(e => e.date <= iso && iso <= (e.endDate || e.date)).length === 1 && !weekend) {
            item.style.position = 'relative';
            link.classList.add('calendar-booking-link');
          }
        } else {
          label.textContent = name;
        }
        item.append(label);
      }
    }
    grid.replaceChildren(...cells);
  }
  function move(delta) {
    const [year,month] = selected.split('-').map(Number);
    selected = new Date(Date.UTC(year,month-1+delta,1)).toISOString().slice(0,7);
    draw();
  }
  document.querySelector('#prev').onclick = () => move(-1);
  document.querySelector('#next').onclick = () => move(1);
  draw();
  return (events,today,openLinks) => {
    bookingLinks = openLinks;
    const month = today.slice(0,7);
    if (selected === current) selected = month;
    current = month;
    meetings = events;
    draw();
  };
}

