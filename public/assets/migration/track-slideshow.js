const hero = document.querySelector('[data-track-slideshow]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
if (hero) {
  const slide = hero.querySelector('.track-slide img');
  const mobileSource = hero.querySelector('.track-slide source');
  const toggle = hero.querySelector('.track-slide-toggle');
  const mobile = window.matchMedia(mobileSource.media);
  const roundThree = 'planned-eb75cf50-1bbb-4f78-91b2-bc8c0c8b9cba/round3-0';
  const photos = [
    roundThree + '1', '518556/01', 'gpw-2026/gpw-pano1', 'cobra-club/01', '494442/05', 'gpw-2026/gpw-1',
    roundThree + '2', '518556/02', 'gpw-2026/gpw-2', 'cobra-club/02', '490436/01', 'gpw-2026/gpw-3',
    roundThree + '3', '518556/03', 'gpw-2026/gpw-pano2', 'cobra-club/03', '487182/05', 'gpw-2026/gpw-4',
    roundThree + '4', '518556/04', 'gpw-2026/gpw-5', 'cobra-club/04', '485726/01', 'gpw-2026/gpw-6',
    roundThree + '5', '518556/05', 'gpw-2026/gpw-7', 'cobra-club/05', '481748/06',
  ].map(name => ({
    mobile: '/track-photo-thumbnails/' + name + '.webp',
    desktop: name.startsWith(roundThree) ? '/track-photos/' + name + '.webp'
      : '/assets/migration/track-slides/' + name.replace('/', '-') + '.webp',
  }));
  let index = 0;
  let timer;
  let paused = false;
  let generation = 0;
  let visible = !window.IntersectionObserver;

  // The first fire-hose layout is already represented in the starting set.
  const cutoff = '2026-12-13';
  const capacity = 29;

  async function includeGalleryPhotos() {
    const response = await fetch('/data/track-gallery.json', {cache: 'no-cache'});
    if (!response.ok) return;
    const gallery = await response.json();
    const albums = Object.entries(gallery.events || {})
      .filter(([, album]) => Array.isArray(album?.photos) && album.photos.length && album.showInArchive !== false);
    // Some LiveRC albums only have a date in the track gallery's event catalogue.
    const dates = new Map();
    if (albums.some(([, album]) => !album.date)) {
      try {
        const catalog = await fetch('/virtual-race-replay/catalog.json', {cache: 'no-cache'});
        if (catalog.ok) {
          for (const event of (await catalog.json()).events) dates.set(String(event.id), event.date);
        }
      } catch { /* Undated albums stay out until their event dates can be confirmed. */ }
    }
    const recent = albums.map(([id, album]) => ({
      date: album.date || dates.get(gallery.plannedAliases?.[id] || id),
      photos: album.photos,
    })).filter(album => /^\d{4}-\d{2}-\d{2}$/.test(album.date) && album.date > cutoff)
      .sort((a, b) => b.date.localeCompare(a.date));
    const seen = new Set(photos.map(photo => photo.mobile));
    const additions = [];
    for (const album of recent) {
      for (const photo of album.photos) {
        if (additions.length === capacity) break;
        if (!photo?.image || photo.hidden || photo.showOnHome === false) continue;
        const match = /^(?:\.\.\/|\/)?track-photos\/([\w-]+)\/([\w -]+)\.(jpe?g|png|webp)$/i.exec(photo.image);
        if (!match) continue;
        const [, folder, file, ext] = match;
        const path = folder + '/' + file;
        const thumbnail = '/track-photo-thumbnails/' + path + '.webp';
        if (seen.has(thumbnail)) continue;
        seen.add(thumbnail);
        additions.push({mobile: thumbnail, desktop: '/track-photos/' + path + '.' + ext});
      }
    }
    if (!additions.length) return;

    // Retire the oldest layouts first, preserving the order of the surviving slides.
    const priority = ['481748','485726','487182','490436','494442','cobra-club','518556','gpw-2026',roundThree.split('/')[0]];
    const age = item => priority.indexOf(item.mobile.split('/')[2]);
    const keep = new Set([...photos].sort((a,b) => age(b) - age(a)).slice(0, capacity - additions.length));
    const rotation = photos.filter(item => keep.has(item));
    const current = photos[index];
    const offset = rotation.length ? 1 : 0;
    additions.forEach((item, i) => {
      const position = offset + Math.floor(i * (capacity - offset) / additions.length);
      rotation.splice(position, 0, item);
    });
    photos.splice(0, photos.length, ...rotation);
    index = photos.indexOf(current);

    schedule();
  }

  includeGalleryPhotos().catch(() => { /* Keep the starting rotation if the gallery is unavailable. */ });

  function schedule() {
    clearTimeout(timer);
    const current = ++generation;
    toggle.hidden = reducedMotion.matches;
    if (paused || reducedMotion.matches || document.hidden || !visible) return;
    timer = setTimeout(() => {
      const next = (index + 1) % photos.length;
      const image = new Image();
      image.onload = () => {
        if (generation !== current) return;
        mobileSource.srcset = photos[next].mobile;
        slide.src = photos[next].desktop;
        index = next;
        schedule();
      };
      image.onerror = () => {
        if (generation !== current) return;
        const photo = photos[next];
        if (mobile.matches && photo.mobile !== photo.desktop && photo.desktop.startsWith('/track-photos/')) {
          photo.mobile = photo.desktop;
          image.src = photo.desktop;
          return;
        }
        index = next;
        schedule();
      };
      image.fetchPriority = 'low';
      image.src = mobile.matches ? photos[next].mobile : photos[next].desktop;
    }, 6000);
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.textContent = paused ? 'Play photos' : 'Pause photos';
    schedule();
  });
  reducedMotion.addEventListener('change', schedule);
  mobile.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(hero);
  }
  schedule();
}
