import {hydrateResultAvatars, resultAvatarCell} from './result-avatars.js?v=20261004-display';
const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
const formatDate = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00Z`));
const naturalSort = new Intl.Collator('en-GB', { numeric: true, sensitivity: 'base' });

let data;
let events = [];
let activeEventId = '';
let driverByKey = new Map();
let podiumPhotoByRaceId = new Map();
let podiumPhotoOverrides = new Map();
let podiumOverridesReady = false;
let podiumWebAppUrl = '';
let carAvatars = {};
let illustrationsReady = false;
let driverManufacturers = {};
let livercChassis = {};
let gpwChassis = {};
const gpwAvatarClasses = {'2 Wheel Drive':'2-Wheel Drive Buggy','4 Wheel Drive':'4-Wheel Drive Buggy','Vintage 2wd':'Vintage','Vintage 4wd':'Vintage','Stadium Trucks':'Trucks'};

function eventFinals(eventId) {
  return Object.entries(data.raceById)
    .filter(([, race]) => String(race.e) === String(eventId) && race.f)
    .sort(([, a], [, b]) => naturalSort.compare(a.c, b.c) || naturalSort.compare(a.m || 'Z', b.m || 'Z') || naturalSort.compare(a.n, b.n));
}

function raceTopThree(raceId) {
  return data.raceResults
    .filter(result => String(result[0]) === String(raceId) && Number(result[2]) >= 1 && Number(result[2]) <= 3)
    .sort((a, b) => Number(a[2]) - Number(b[2]));
}

function resizedDriveImage(url, width) {
  if (!url || !/drive\.google\.com\/thumbnail/i.test(url)) return url;
  const imageUrl = new URL(url);
  imageUrl.searchParams.set('sz', `w${width}`);
  return imageUrl.href;
}

function podiumRow(result, className, isGpw) {
  const position = Number(result[2]);
  const medal = ['🥇', '🥈', '🥉'][position - 1];
  return `<tr class="podium-place podium-place-${position}"><td><span aria-hidden="true">${medal}</span> ${position}</td><td>${escapeHtml(driverByKey.get(result[1]) || result[1])}</td>${isGpw ? `<td>${escapeHtml(gpwChassis[className]?.[result[1]] || "—")}</td>` : resultAvatarCell(result[1], className)}<td>${escapeHtml(result[3] || '—')}</td><td>${escapeHtml(result[5] || '—')}</td></tr>`;
}

const podiumViews = new Map();
const viewNames = {cars: "Chassis / avatar", portraits: "Individual presentations", group: "Group podium", rostrum: "Rostrum photo"};


function presentationPhoto(portraits, key) {
  const file = portraits?.[key];
  return typeof file === 'string' && /^podium-portraits\/[a-zA-Z0-9_-]+\.webp$/.test(file) ? '../' + file : '';
}

function podiumIllustration(rows, portraits, className, isGpw, firstCard, placeOrder) {
  const places = placeOrder.map(place => {
    const row = rows.find(result => Number(result[2]) === place);
    const key = String(row?.[1] || '');
    const name = driverByKey.get(key) || key || 'Awaiting result';
    const entry = carAvatars[key];
    const avatar = typeof entry === 'string' ? entry : entry && typeof entry === 'object'
      ? entry[isGpw ? gpwAvatarClasses[className] : className] || entry.default || (!isGpw && Object.values(entry).filter(Boolean).length === 1 ? Object.values(entry).find(Boolean) : '') : '';
    const chassis = livercChassis[key];
    const manufacturer = String(isGpw ? gpwChassis[className]?.[key] || '' : chassis?.name || driverManufacturers[key] || '').trim();
    const slug = String((isGpw ? manufacturer === 'PR Racing' && 'pr' : chassis?.slug) || manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    const validAvatar = typeof avatar === 'string' && /^assets\/(?:car-avatars\/[A-Z0-9_-]+|matt-hodges-car)\.png$/.test(avatar);
    const source = validAvatar ? `../assets/car-avatar-thumbnails/${avatar.split('/').pop().replace(/\.png$/i,'.webp')}` : slug ? `../assets/manufacturers/${slug}.png` : '../assets/cobra-logo.png';
    const fallback = manufacturer || 'COBRA';
    const portrait = presentationPhoto(portraits, key);
    return `<div class="podium-illustration-place podium-illustration-${place}">
      <span class="podium-illustration-rank">${place}${place === 1 ? 'st' : place === 2 ? 'nd' : 'rd'}</span>
      <div class="podium-illustration-art">${illustrationsReady ? `<img src="${escapeHtml(source)}" alt="${escapeHtml(validAvatar ? `${name} car` : manufacturer ? `${manufacturer} chassis logo` : 'COBRA club logo')}" loading="lazy">` : ''}<span hidden>${escapeHtml(fallback)}</span></div>
      ${portrait ? `<img class="presentation-portrait" decoding="async" data-original="${escapeHtml(portrait)}" src="${escapeHtml(portrait.replace("/podium-portraits/", "/podium-portrait-thumbnails/"))}" alt="${escapeHtml(name)} receiving their award board" loading="${firstCard ? 'eager' : 'lazy'}">` : ''}
      <strong>${escapeHtml(name)}</strong>
    </div>`;
  }).join('');
  return `<div class="podium-illustration" aria-label="Illustrated podium showing the first three drivers">
    <div class="podium-illustration-title">COBRA PODIUM</div>
    <div class="podium-illustration-places">${places}</div>
    <small>Race podium</small>
  </div>`;
}

function finalCard([raceId, race], index) {
  const isGpw = ['526216','526220'].includes(String(race.e));
  const photoName = `${race.e}-${raceId}-podium.jpg`;
  const approvedPhoto = podiumPhotoByRaceId.get(String(raceId));
  const override = podiumPhotoOverrides.get(String(raceId));
  const roundThreeJuniors = String(raceId)==='7296182' && !override?.hidden && /^podium-photos\/manager-7296182-[a-f0-9-]+\.jpg$/i.test(override?.juniorGroup) ? '../'+override.juniorGroup : '';
  const group = roundThreeJuniors || isGpw && /\bA-Main\b/i.test(race.n) && presentationPhoto(override, "groupPortrait");
  const hidePhoto = (group && !roundThreeJuniors) || !podiumOverridesReady || override?.hidden === true;
  const replacement = typeof override?.image === 'string' && /^podium-photos\/[a-zA-Z0-9-]+\.(?:jpg|jpeg|png|webp)$/.test(override.image)
    ? new URL(`../${override.image}`, import.meta.url).href : '';
  const originalPhotoUrl = replacement || approvedPhoto?.imageUrl || `../podium-photos/${encodeURIComponent(photoName)}`;
  const photoUrl = hidePhoto ? '' : replacement ? '../podium-photo-thumbnails/'+override.image.split('/').pop().replace(/\.(?:jpe?g|png|webp)$/i,'.webp') : approvedPhoto && !replacement ? resizedDriveImage(originalPhotoUrl, 900) : originalPhotoUrl;
  const fullPhotoUrl = approvedPhoto && !replacement ? resizedDriveImage(originalPhotoUrl, 2400) : originalPhotoUrl;
  const photoSrcset = approvedPhoto && !replacement
    ? `${resizedDriveImage(originalPhotoUrl, 480)} 480w, ${resizedDriveImage(originalPhotoUrl, 900)} 900w, ${resizedDriveImage(originalPhotoUrl, 1400)} 1400w`
    : '';
  const originalUrl = replacement || approvedPhoto?.viewUrl || photoUrl;
  const photoTitle = `${race.c} ${race.n} podium`;
  const caption = approvedPhoto?.caption || '';
  // Match the boards only for this photo. Replacements return to the usual order.
  const placeOrder = !hidePhoto && replacement && override.thirdOnLeftImage === override.image
    ? [3, 1, 2] : [2, 1, 3];
  const rows = raceTopThree(raceId);
  const results = rows.length
    ? rows.map(result => podiumRow(result, race.c, isGpw)).join('')
    : '<tr><td colspan="5" class="podium-no-results">No classified top-three result is available.</td></tr>';
  const hasPortraits = rows.some(row => presentationPhoto(override?.portraits, row[1]));
  const views = [...(hasPortraits ? ['portraits'] : []), ...(group ? ['group'] : []), 'cars'];
  return `<article data-race="${escapeHtml(raceId)}" data-views="${views.join(',')}" class="podium-card">
    <div class="podium-photo" data-full-image="${escapeHtml(fullPhotoUrl)}" data-original-image="${escapeHtml(originalUrl)}" data-photo-title="${escapeHtml(photoTitle)}" data-photo-caption="${escapeHtml(caption)}">
      ${hidePhoto ? '' : `<img src="${escapeHtml(photoUrl)}"${replacement ? ` data-display-fallback="${escapeHtml(originalPhotoUrl)}"` : ''}${photoSrcset ? ` srcset="${escapeHtml(photoSrcset)}" sizes="(max-width: 650px) calc(100vw - 32px), (max-width: 1100px) 50vw, 520px"` : ''} alt="${escapeHtml(photoTitle)}" loading="lazy" decoding="async"><button class="podium-photo-expand" type="button">Enlarge photo</button>`}
      ${group ? `<div class="group-presentation"><img src="${escapeHtml(group.replace("/podium-portraits/", "/podium-portrait-thumbnails/"))}" data-original="${escapeHtml(group)}" alt="${escapeHtml(photoTitle)} group photograph" loading="eager" fetchpriority="low" decoding="async"></div>` : ''}
      ${podiumIllustration(rows, override?.portraits, race.c, isGpw, index === 0, placeOrder)}
    </div>
    <div class="podium-card-copy">
      <p class="podium-class">${escapeHtml(race.c)}</p>
      <h3>${escapeHtml(race.n)}</h3>
      <button type="button" class="enlarge-podium" aria-haspopup="dialog">Enlarge podium</button>
      <button type="button" class="podium-cycle" hidden></button>
      <div class="table-wrap podium-results"><table>
        <thead><tr><th>Pos</th><th>Driver</th><th class="result-avatar-heading">${isGpw ? "Chassis" : "Avatar"}</th><th>Result</th><th>Fastest</th></tr></thead>
        <tbody>${results}</tbody>
      </table></div>
      <a class="event-link podium-race-link" href="${escapeHtml(race.u)}" target="_blank" rel="noopener">See all finishers on LiveRC</a>
    </div>
  </article>`;
}

function displayPodium(card, advance = false) {
  const photo = card.querySelector('.podium-photo');
  const views = card.dataset.views.split(',');
  if (photo.classList.contains('has-photo')) views.splice(card.dataset.race === '7296182' ? 0 : views.length - 1, 0, 'rostrum');
  let index = Math.max(0, views.indexOf(podiumViews.get(card.dataset.race)));
  if (advance) {
    index = (index + 1) % views.length;
    podiumViews.set(card.dataset.race, views[index]);
  }
  let current = views[index];
  const button = card.querySelector('.podium-cycle');
  button.hidden = views.length < 2;
  const nextView = views[(index + 1) % views.length];
  const names = card.dataset.race === '7296182' ? {...viewNames, group:'all Juniors', rostrum:'Junior top three'} : viewNames;
  button.textContent = 'Show ' + names[nextView];
  const group = card.querySelector('.group-presentation img');
  if (current === 'group' && !group.dataset.ready) {
    // Keep the existing podium painted until the group image can be drawn.
    current = card.dataset.view || (views.includes('portraits') ? 'portraits' : 'cars');
    button.textContent = 'Loading group photo…';
    if (!group.dataset.pending) {
      group.dataset.pending = 'true';
      const showWhenReady = async () => {
        try {
          await group.decode();
        } catch {
          group.src = group.dataset.original;
          await group.decode();
        }
        group.dataset.ready = 'true';
      };
      showWhenReady().catch(() => {
        card.dataset.views = views.filter(view => view !== 'group' && view !== 'rostrum').join(',');
        if (podiumViews.get(card.dataset.race) === 'group' && card.isConnected) podiumViews.delete(card.dataset.race);
      }).finally(() => {
        if (card.isConnected) displayPodium(card);
      });
    }
  }
  card.dataset.view = current;
  card.classList.toggle('showing-portraits', current === 'portraits');
  photo.classList.toggle('show-photo', current === 'rostrum');

}

function podiumUploadUrl(eventId = '') {
  if (!podiumWebAppUrl) return '';
  const url = new URL(podiumWebAppUrl);
  url.searchParams.set('page', 'podiums');
  if (eventId) url.searchParams.set('eventId', String(eventId));
  return url.href;
}

function renderEvent(eventId, updateAddress = true) {
  const event = events.find(item => String(item.i) === String(eventId)) || events[0];
  if (!event) return;
  activeEventId = String(event.i);
  document.body.classList.toggle('gpw-podium-event', event.t === 'gpw');
  const finals = eventFinals(event.i);
  $('eventTitle').textContent = event.n;
  $('eventMeta').textContent = `${formatDate(event.d)} · ${finals.length} ${finals.length === 1 ? 'final' : 'finals'}`;
  $('eventResultsLink').href = event.u;
  if (podiumWebAppUrl) $('podiumUploadLink').href = podiumUploadUrl(activeEventId);
  $('eventSelect').value = activeEventId;
  $('finalsGrid').innerHTML = finals.length ? finals.map(finalCard).join('') : '<div class="panel empty-state">No finals were found for this event.</div>';
  $('finalsGrid').querySelectorAll('.podium-card').forEach(card => displayPodium(card));
  hydrateResultAvatars($('finalsGrid'));
  document.querySelectorAll('.podium-photo > img').forEach(image => {
    const markLoaded = () => {
      const photo = image.closest('.podium-photo');
      photo.classList.add('has-photo');
      displayPodium(photo.closest('.podium-card'));
    };
    const markFailed = () => {
      if(image.dataset.displayFallback){image.src=image.dataset.displayFallback;delete image.dataset.displayFallback;return;}const photo = image.closest('.podium-photo');
      photo.querySelector('.podium-photo-expand')?.remove();
      image.remove();
    };
    image.addEventListener('load', markLoaded);
    image.addEventListener('error', markFailed);
    if (image.complete) image.naturalWidth ? markLoaded() : markFailed();
  });
  document.querySelectorAll('.podium-illustration-art img').forEach(image => {
    const showLabel = () => { image.hidden = true; image.nextElementSibling.hidden = false; };
    image.addEventListener('error', showLabel);
    if (image.complete && !image.naturalWidth) showLabel();
  });
  document.querySelectorAll('[data-event-id]').forEach(button => button.setAttribute('aria-current', String(button.dataset.eventId) === activeEventId ? 'true' : 'false'));
  if (updateAddress) {
    const url = new URL(window.location.href);
    url.searchParams.set('event', activeEventId);
    history.replaceState({}, '', url);
  }
}

async function loadPodiumPhotos() {
  const response = await fetch('../data/podiums-config.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Podium uploads are not configured.');
  const config = await response.json();
  podiumWebAppUrl = String(config.webAppUrl || '').trim();
  if (!podiumWebAppUrl) throw new Error('Podium uploads are not configured.');
  $('podiumUploadLink').href = podiumUploadUrl(activeEventId);
  $('podiumUploadLink').hidden = false;
  const url = new URL(podiumWebAppUrl);
  url.searchParams.set('action', 'podium-list');
  url.searchParams.set('callback', 'cobraPodiumPhotos');
  const payload = await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => {
      delete window.cobraPodiumPhotos;
      script.remove();
      reject(new Error('The podium photograph feed timed out.'));
    }, 15000);
    window.cobraPodiumPhotos = value => {
      window.clearTimeout(timer);
      delete window.cobraPodiumPhotos;
      script.remove();
      resolve(value);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      delete window.cobraPodiumPhotos;
      script.remove();
      reject(new Error('The podium photograph feed could not be loaded.'));
    };
    script.src = url.href;
    document.head.appendChild(script);
  });
  if (!payload?.ok) throw new Error(payload?.error || 'The podium photograph feed could not be loaded.');
  podiumPhotoByRaceId = new Map((payload.photos || []).map(photo => [String(photo.raceId), photo]));
}

async function loadPodiumOverrides() {
  const response = await fetch('../data/podium-photo-overrides.json', { cache: 'no-cache' });
  if (!response.ok) return;
  const changes = await response.json();
  if (changes && typeof changes === 'object' && !Array.isArray(changes)) podiumPhotoOverrides = new Map(Object.entries(changes));
}

async function loadIllustrationData() {
  const files = await Promise.all(['car-avatars.json', 'driver-manufacturers.json', 'liverc-chassis.json','gpw-2026-podium-chassis.json'].map(async name => {
    try {
      const response = await fetch(`../data/${name}`, { cache: 'no-cache' });
      return response.ok ? await response.json() : {};
    } catch { return {}; }
  }));
  carAvatars = files[0] && typeof files[0] === 'object' ? files[0] : {};
  driverManufacturers = files[1] && typeof files[1] === 'object' ? files[1] : {};
  livercChassis = files[2] && typeof files[2] === 'object' ? files[2] : {};
  gpwChassis = files[3] || {};
  illustrationsReady = true;
}

function openPhoto(photo) {
  if (!window.matchMedia('(max-width: 800px)').matches) {
    window.open(photo.dataset.fullImage, '_blank', 'noopener,noreferrer');
    return;
  }
  $('podiumLightboxImage').src = photo.dataset.fullImage;
  $('podiumLightboxImage').alt = photo.dataset.photoTitle;
  $('podiumLightboxTitle').textContent = photo.dataset.photoTitle;
  $('podiumLightboxCaption').textContent = photo.dataset.photoCaption || '';
  $('podiumLightboxCaption').hidden = !photo.dataset.photoCaption;
  $('podiumLightboxOriginal').href = photo.dataset.originalImage;
  $('podiumLightbox').hidden = false;
  document.body.classList.add('podium-lightbox-open');
  $('podiumLightboxClose').focus();
  if (document.fullscreenEnabled && $('podiumLightbox').requestFullscreen) {
    $('podiumLightbox').requestFullscreen().catch(() => {});
  }
}

function closePhoto() {
  $('podiumLightbox').hidden = true;
  $('podiumLightboxImage').removeAttribute('src');
  document.body.classList.remove('podium-lightbox-open');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

function renderArchive() {
  const grouped = new Map();
  for (const event of events) {
    const year = event.d.slice(0, 4);
    if (!grouped.has(year)) grouped.set(year, []);
    grouped.get(year).push(event);
  }
  $('podiumArchive').innerHTML = [...grouped.entries()].map(([year, yearEvents], index) => `<details ${index === 0 ? 'open' : ''}>
    <summary>${year}<span>${yearEvents.length}</span></summary>
    <div>${yearEvents.map(event => `<button type="button" data-event-id="${escapeHtml(event.i)}"><strong>${escapeHtml(event.n)}</strong><small>${escapeHtml(formatDate(event.d))}</small></button>`).join('')}</div>
  </details>`).join('');
  $('eventSelect').innerHTML = events.map(event => `<option value="${escapeHtml(event.i)}">${escapeHtml(formatDate(event.d))} — ${escapeHtml(event.n)}</option>`).join('');
  $('podiumArchive').addEventListener('click', event => {
    const button = event.target.closest('[data-event-id]');
    if (button) renderEvent(button.dataset.eventId);
  });
  $('eventSelect').addEventListener('change', event => renderEvent(event.target.value));
}

$('finalsGrid').addEventListener('error', event => {
  const image = event.target;
  if (image.matches?.('img.presentation-portrait[data-original]') && image.getAttribute('src') !== image.dataset.original) {
    image.src = image.dataset.original;
  }
}, true);

async function init() {
  try {
    const overridesReady = loadPodiumOverrides().then(() => { podiumOverridesReady = true; }).catch(error => console.warn(error.message));
    const artworkReady = loadIllustrationData();
    const response = await fetch('../data/podium-results.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Unable to load statistics (${response.status})`);
    data = await response.json();
    driverByKey = new Map(data.drivers.map(driver => [driver.k, driver.n]));
    events = data.events
      .filter(event => eventFinals(event.i).length)
      .sort((a, b) => b.d.localeCompare(a.d) || naturalSort.compare(b.n, a.n));
    $('updatedStatus').textContent = `Last updated ${formatDate(data.meta.generatedAt.slice(0, 10))}`;
    await overridesReady;
    renderArchive();
    const requested = new URLSearchParams(window.location.search).get('event');
    renderEvent(events.some(event => String(event.i) === requested) ? requested : events[0]?.i, false);
    if (!illustrationsReady) {
      await artworkReady;
      renderEvent(activeEventId, false);
    }
    loadPodiumPhotos().then(() => {
      // Preserve the selected event; only rebuild once the photographs arrive.
      renderEvent(activeEventId, false);
    }).catch(error => console.warn(error.message));
  } catch (error) {
    $('eventTitle').textContent = 'Gallery unavailable';
    $('eventMeta').textContent = error.message;
    $('finalsGrid').innerHTML = `<div class="panel empty-state">${escapeHtml(error.message)}</div>`;
  }
}

$('finalsGrid').addEventListener('click', event => {
  const card = event.target.closest('.podium-card');
  if (!card) return;
  if (event.target.closest('.enlarge-podium')) {
    const view = card.dataset.view;
    const content = $('enlargedPlaces');
    if (view === 'group' || view === 'rostrum') {
      const source = card.querySelector(view === 'group' ? '.group-presentation img' : '.podium-photo > img');
      const image = new Image();
      image.src = source.currentSrc || source.src;
      image.alt = source.alt;
      image.className = 'enlarged-podium-photo';
      content.replaceChildren(image);
      if (view === 'group' && source.dataset.original !== image.src) {
        const original = new Image();
        original.src = source.dataset.original;
        original.alt = image.alt;
        original.className = image.className;
        original.decode().then(() => image.replaceWith(original)).catch(() => {});
      }
    } else {
      const places = [...card.querySelectorAll('.podium-illustration-place')].map(place => {
        const copy = place.cloneNode(true);
        const portrait = copy.querySelector('.presentation-portrait');
        if (view === 'portraits' && portrait) {
          copy.querySelector('.podium-illustration-art').remove();
          portrait.src = portrait.dataset.original;
        }
        else portrait?.remove();
        copy.querySelectorAll('img').forEach(image => { image.loading = 'eager'; });
        return copy;
      });
      content.replaceChildren(...places);
    }
    $('presentationTitle').textContent = card.querySelector('h3').textContent;
    $('presentationDialog').showModal();
  } else if (event.target.closest('.podium-photo-expand')) {
    openPhoto(card.querySelector('.podium-photo'));
  } else if (event.target.closest('.podium-photo, .podium-cycle') && !card.querySelector('.podium-cycle').hidden) {
    displayPodium(card, true);
  }
});
$('podiumLightboxClose').addEventListener('click', closePhoto);
$('podiumLightbox').addEventListener('click', event => { if (event.target === $('podiumLightbox')) closePhoto(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('podiumLightbox').hidden) closePhoto(); });

init();
