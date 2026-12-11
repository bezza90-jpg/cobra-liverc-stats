import {openZoom as showPreview} from './car-image-zoom.js';
const allowedAvatar = /^assets\/(?:car-avatars\/[A-Z0-9_-]+|matt-hodges-car)\.png$/;
let catalogue;


const escapeAttribute = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

const overviewClasses = ['2-Wheel Drive Buggy', '4-Wheel Drive Buggy', 'Vintage', 'Trucks', 'default'];

function avatarClassCandidates(className = '') {
  if (className === 'Junior Racers') return ['2-Wheel Drive Buggy', '4-Wheel Drive Buggy', 'Junior Racers', 'default'];
  if (className === 'senior' || !className) return overviewClasses;
  return [className, 'default'];
}

export function resultAvatarCell(driverKey, className = '') {
  return `<td class="result-avatar-cell" data-avatar-driver="${escapeAttribute(driverKey)}" data-avatar-class="${escapeAttribute(className)}" aria-label="Avatar"></td>`;
}

export function resultAvatarPath(record, className = '') {
  if (typeof record === 'string') return record;
  const resolvedClass = avatarClassCandidates(className).find(candidate => record?.[candidate]);
  return resolvedClass ? record[resolvedClass] : '';
}

export function resultAvatarClass(record, className = '') {
  if (typeof record === 'string') return 'default';
  return avatarClassCandidates(className).find(candidate => record?.[candidate]) || className;
}

function catalogueData() {
  return catalogue ||= Promise.all([
    fetch(new URL('../data/car-avatars.json', import.meta.url), {cache:'no-cache'}).then(response => response.ok ? response.json() : {}),
    fetch(new URL('../data/car-avatar-source-revisions.json', import.meta.url), {cache:'no-cache'}).then(response => response.ok ? response.json() : {}).catch(() => ({}))
  ]).catch(() => [{},{}]);
}

export async function hydrateResultAvatars(root = document) {
  const cells = [...root.querySelectorAll('.result-avatar-cell:not([data-avatar-ready])')];
  if (!cells.length) return;
  const [manifest, revisions] = await catalogueData();
  for (const cell of cells) {
    cell.dataset.avatarReady = 'true';
    const key = cell.dataset.avatarDriver;
    const className = cell.dataset.avatarClass;
    const record = manifest[key];
    const path = resultAvatarPath(record, className);
    if (!allowedAvatar.test(path || '')) continue;
    const file = path.split('/').pop();
    const resolvedClass = resultAvatarClass(record, className);
    const revision = revisions[`${key}|${resolvedClass}`] || revisions[`${key}|default`] || '';
    const query = revision ? `?v=${encodeURIComponent(revision)}` : '';
    const image = document.createElement('img');
    image.className = 'result-avatar';
    image.src = `../assets/car-avatar-thumbnails/${file.replace(/\.png$/i,'.webp')}${query}`;
    image.dataset.fallback = `../${path}${query}`;
    image.alt = '';
    image.width = 52;
    image.height = 32;
    image.loading = 'lazy';
    image.fetchPriority = 'auto';
    image.decoding = 'async';
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', 'Enlarge car avatar');
    image.title = 'Enlarge car avatar';
    image.addEventListener('click', event => { event.stopPropagation(); showPreview(image); });
    image.addEventListener('keydown', event => {
      if (!['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      showPreview(image);
    });
    image.addEventListener('error', () => {
      if (image.dataset.fallback) { image.src = image.dataset.fallback; delete image.dataset.fallback; }
      else image.remove();
    });
    cell.append(image);
  }
}
