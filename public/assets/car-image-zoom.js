// Keep the enlarged car centred over its original footprint, including inside scrolling tables.
const carSelector = 'img.result-avatar, img.event-entry-avatar, .car-avatar-zoom img, img[data-car-zoom], img[src*="/car-avatars/"], img[src*="/car-avatar-thumbnails/"], img[src*="matt-hodges-car.png"]';
let owner;
let enlarged;

function carAt(target) {
  if (!(target instanceof Element) || target.closest('.car-avatar-zoom, .car-avatar-preview')) return;
  const image = target.matches(carSelector) ? target : target.closest('.car-avatar-zoom')?.querySelector('img');
  if (image && image !== enlarged && !(location.pathname.includes('/mkgpw-series/') && image.closest('td[data-driver]'))) return image;
}

function closeZoom() {
  enlarged?.remove();
  enlarged = owner = undefined;
}

export function openZoom(image) {
  if (!image || image === owner) return;
  closeZoom();
  const box = image.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scale = Math.min(4.62, (innerWidth - 16) / box.width, (innerHeight - 16) / box.height);
  const width = box.width * scale, height = box.height * scale;
  const left = Math.max(8, Math.min(innerWidth - width - 8, box.left + (box.width - width) / 2));
  const top = Math.max(8, Math.min(innerHeight - height - 8, box.top + (box.height - height) / 2));
  owner = image;
  enlarged = new Image();
  enlarged.alt = '';
  enlarged.style.cssText = `position:fixed;pointer-events:none;object-fit:contain;max-width:none;max-height:none;z-index:2147483646;width:${width}px;height:${height}px;left:${left}px;top:${top}px`;
  enlarged.src = image.currentSrc || image.src;
  const full = image.dataset.fullSrc || image.dataset.fallback;
  if (full && !enlarged.src.startsWith('data:')) {
    const next = new Image(), current = enlarged;
    next.onload = () => { if (enlarged === current) current.src = next.src; };
    next.src = full;
  }
  (image.closest('dialog[open]') || document.body).append(enlarged);
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') openZoom(carAt(e.target)); });
  document.addEventListener('pointerout', e => { if (owner && carAt(e.target) === owner && carAt(e.relatedTarget) !== owner) closeZoom(); });
  document.addEventListener('focusin', e => openZoom(carAt(e.target)));
  document.addEventListener('focusout', e => { if (owner === carAt(e.target)) closeZoom(); });
  document.addEventListener('click', e => { const image = carAt(e.target); if (image) openZoom(image); else closeZoom(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeZoom(); });
  document.addEventListener('scroll', closeZoom, {capture:true, passive:true});
  window.addEventListener('resize', closeZoom);
}
