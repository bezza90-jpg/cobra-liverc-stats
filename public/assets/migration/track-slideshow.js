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

  // Keep the original selection from the numbered JPG archive. New files
  // in those same albums are eligible too, even when added to an old event.
  const legacyLastJpg = {
    398125:4, 398715:5, 401187:2, 417466:5, 419952:5, 421652:8, 450717:4,
    453434:4, 454056:6, 455408:4, 456967:4, 459593:4, 480412:2, 481748:15,
    483018:5, 484380:6, 485726:4, 487182:5, 488357:5, 490436:5, 491637:4,
    494442:5, 518554:5, 518555:4, 518556:5,
  };

  async function includeGalleryPhotos() {
    const response = await fetch('/data/track-gallery.json', {cache: 'no-cache'});
    if (!response.ok) return;
    const gallery = await response.json();
    const albums = Object.entries(gallery.events || {})
      .filter(([, album]) => Array.isArray(album?.photos) && album.showInArchive !== false)
      .sort(([a, x], [b, y]) => String(y.date || '').localeCompare(String(x.date || '')) ||
        b.localeCompare(a, 'en', {numeric: true}));
    const seen = new Set(photos.map(photo => photo.mobile));
    const additions = [];
    for (const [, album] of albums) {
      for (const photo of album.photos) {
        if (!photo?.image || photo.hidden || photo.showOnHome === false) continue;
        const match = /^(?:\.\.\/|\/)?track-photos\/([\w-]+)\/([\w -]+)\.(jpe?g|png|webp)$/i.exec(photo.image);
        if (!match) continue;
        const [, folder, file, ext] = match;
        if (ext === 'jpg' && /^\d{2}$/.test(file) && Number(file) <= legacyLastJpg[folder]) continue;
        const path = folder + '/' + file;
        const thumbnail = '/track-photo-thumbnails/' + path + '.webp';
        if (seen.has(thumbnail)) continue;
        seen.add(thumbnail);
        additions.push({mobile: thumbnail, desktop: '/track-photos/' + path + '.' + ext});
      }
    }
    if (!additions.length) return;
    // Insert after the current slide without interrupting a pending transition.
    const current = photos[index];
    additions.forEach((item, i) => photos.splice(1 + i * 3, 0, item));
    index = photos.indexOf(current);
    schedule();
  }

  includeGalleryPhotos().catch(() => { /* The original rotation works offline. */ });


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
