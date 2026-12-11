import { resultAvatarPath } from '/assets/result-avatars.js';

function prepareZoom(image) {
  image.tabIndex = 0;
  const original = image.getAttribute('src').replace('/car-avatar-thumbnails/', '/car-avatars/').replace(/\.webp$/, '.png').replace('/car-avatars/matt-hodges-car.png', '/matt-hodges-car.png');
  function sharpen() {
    if (image.src !== new URL(original, document.baseURI).href) {
      const full = new Image();
      full.onload = () => { image.src = original; };
      full.src = original;
    }
    image.removeEventListener('pointerenter', sharpen);
    image.removeEventListener('focus', sharpen);
  }
  image.addEventListener('pointerenter', sharpen);
  image.addEventListener('focus', sharpen);
}
document.querySelectorAll('td[data-driver] img').forEach(prepareZoom);

async function refreshAvatars() {
  const response = await fetch('/data/car-avatars.json', { cache: 'no-cache' });
  if (!response.ok) return;
  const catalogue = await response.json();
  for (const cell of document.querySelectorAll('td[data-driver]')) {
    const record = catalogue[cell.dataset.driver];
    const path = record?.['2-Wheel Drive Buggy'] || record?.['4-Wheel Drive Buggy'] || resultAvatarPath(record, 'default') || record?.Vintage || record?.Trucks || record?.['Junior Racers'];
    if (!/^assets\/(?:car-avatars\/[A-Z0-9_-]+|matt-hodges-car)\.png$/.test(path || '')) {
      cell.replaceChildren();
      continue;
    }
    const thumb = '/assets/car-avatar-thumbnails/' + path.split('/').pop().replace(/\.png$/, '.webp');
    const existing = cell.querySelector('img');
    if (existing?.getAttribute('src') === thumb) continue;
    const image = new Image(66, 40);
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = 'Car avatar';
    image.onerror = () => { image.onerror = null; image.src = '/' + path; };
    image.src = thumb;
    prepareZoom(image);
    cell.replaceChildren(image);
  }
}
refreshAvatars().catch(() => {});
