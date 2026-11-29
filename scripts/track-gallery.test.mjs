import {passingOffsets} from '../public/virtual-race-replay/passing-lanes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
const publicRoot=new URL('../public/',import.meta.url);
const readJson=path=>JSON.parse(readFileSync(new URL(path,publicRoot),'utf8'));

test('track gallery flyovers follow the measured 3D design files',()=>{
  const gallery=readJson('data/track-gallery.json');
  const designs=readdirSync(new URL('virtual-race-replay/designs/',publicRoot)).filter(name=>name.endsWith('.json')).filter(name=>!readJson(`virtual-race-replay/designs/${name}`).flatReplay).map(name=>name.replace('.json','')).sort();
  const expected=new Set(designs);
  const {events}=readJson('virtual-race-replay/catalog.json');
  for(const plan of readJson('data/approved-track-assignments.json').assignments){
    const meetings=events.filter(event=>event.date===plan.eventDate && /^\d+$/.test(String(event.id)));
    if(!meetings.length)continue;
    expected.delete(plan.trackId);
    assert.equal(gallery.events[plan.trackId],undefined,'Replaced plan still appears in the gallery');
    for(const meeting of meetings){
      const id=String(meeting.id);
      assert.ok(designs.includes(id),'Missing measured design for meeting '+id);
      assert.equal(gallery.events[id]?.date,plan.eventDate);
    }
  }
  assert.deepEqual([...gallery.flyoverEvents].sort(),[...expected].sort());
  const source=readFileSync(new URL('assets/track-gallery.js',publicRoot),'utf8');
  assert.match(source,/const threeDAvailable=event=>designAvailable\(event\)/);
  assert.match(source,/flyover=race&autoplay=1/);
  assert.match(source,/flyover=track/);
  assert.match(source,/explore=track/);
  const replay=readFileSync(new URL('virtual-race-replay/replay-3d.js',publicRoot),'utf8');
  assert.match(replay,/params\.get\('flyover'\)===\s*'track'/);
  assert.match(replay,/params\.get\('flyover'\)===\s*'race'/);
  assert.match(replay,/params\.get\('autoplay'\)===\s*'1'/);
  assert.match(replay,/raceFlyoverMode&&!trackOnlyMode\)\{viewer\.startFlyover\(true\);resetFlyoverViewport\(\)/);
  assert.match(replay,/autoPlay&&!trackOnlyMode\)setPlaying\(true\)/);
  assert.match(replay,/document\.body\.classList\.add\('race-flyover-mode'\)/);
  const replayCss=readFileSync(new URL('virtual-race-replay/replay-3d.css',publicRoot),'utf8');
  assert.match(replayCss,/\.race-flyover-mode main\{width:100%;height:100dvh/);
  assert.match(replayCss,/\.race-flyover-mode #viewer[^}]+height:100dvh!important/);
  assert.match(replayCss,/\.race-flyover-mode \.cobra3d:not\(\.c3-mobile-controls-open\) \.c3-toolbar\{display:none\}/);
  assert.match(replayCss,/\.race-flyover-mode \.cobra3d\.c3-mobile-controls-open \.c3-toolbar\{display:grid;position:absolute/);
  assert.match(replay,/☰ Controls/);
  assert.match(replay,/const galleryFlyoverMode=trackFlyoverMode\|\|raceFlyoverMode/);
  assert.match(replay,/history\.scrollRestoration='manual'/);
  assert.match(replay,/document\.documentElement\.scrollTop=0/);
  assert.match(replay,/requestAnimationFrame\(\(\)=>requestAnimationFrame\(resetFlyoverViewport\)\)/);
  assert.match(replay,/mobileReplayBar\.classList\.add\('c3-flyover-menu-only'\)/);
  assert.match(replayCss,/\.c3-mobile-replay-bar\.c3-flyover-menu-only\{grid-template-columns:1fr\}/);
  assert.match(replay,/params\.get\('explore'\)===\s*'track'/);
  assert.match(replay,/trackOnlyMode\?\[\]:animatePassing\(drivers\.map\(carState\)\)/);
});

test('flyover camera gives heightless route points a valid ground height',()=>{
  const source=readFileSync(new URL('virtual-race-replay/track-3d-viewer.js',publicRoot),'utf8');
  assert.match(source,/target=vec\(point\.x,point\.y,Number\(point\.z\)\|\|0\)/);
  assert.doesNotMatch(source,/forward=norm\(sub\(point,position\)\)/);
});

test('every archived track photograph exists locally and keeps its Facebook source',()=>{
  const gallery=readJson('data/track-gallery.json');
  for(const [eventId,event] of Object.entries(gallery.events)){
    const photos=event.photos||[];
    if(event.sourcePost)assert.match(event.sourcePost,/facebook\.com\/(?:groups\/cobracardiff\/posts\/|share\/p\/)/,eventId);
    assert.ok(photos.length||event.designImage,eventId);
    if(event.designImage)assert.ok(existsSync(new URL(`track-gallery/${event.designImage}`,publicRoot)),`${eventId}: ${event.designImage}`);
    for(const photo of photos){
      assert.ok(existsSync(new URL(`track-gallery/${photo.image}`,publicRoot)),`${eventId}: ${photo.image}`);
      const thumbnail=photo.image.replace('../track-photos/','../track-photo-thumbnails/').replace(/\.[^.]+$/,'.webp');
      assert.ok(existsSync(new URL(`track-gallery/${thumbnail}`,publicRoot)),`${eventId}: ${thumbnail}`);
      if(!event.sourcePost)assert.equal(photo.location,'House of Sport',eventId);
    }
  }
});

test('track gallery offers results and 2D replay for every event',()=>{
  const html=readFileSync(new URL('track-gallery/index.html',publicRoot),'utf8');
  const source=readFileSync(new URL('assets/track-gallery.js',publicRoot),'utf8');
  assert.match(html,/id="eventActions"/);
  assert.match(source,/view_event&id=/);
  assert.match(source,/2D replay/);
  assert.match(source,/3D replay/);
  assert.match(source,/Track flyover/);
  assert.match(source,/Explore track in 3D/);
  assert.match(source,/photoSource'\)\.hidden=!photos\.length/);
  assert.match(source,/3D track model available/);
  assert.match(source,/design=track/);
  assert.match(source,/cache:'no-store'/);
  assert.match(source,/photoThumbnail\(photo\.image\)/);
});

test('events without a separate plan preview the same track used by the 2D replay',()=>{
  const html=readFileSync(new URL('track-gallery/index.html',publicRoot),'utf8');
  const replay=readFileSync(new URL('virtual-race-replay/replay.js',publicRoot),'utf8');
  const replayCss=readFileSync(new URL('virtual-race-replay/style.css',publicRoot),'utf8');
  assert.match(html,/id="designReplayFrame"/);
  assert.match(replay,/track-design-preview/);
  assert.match(replayCss,/\.track-design-preview #cars\{display:none\}/);
});

test('verified event playlists appear as red YouTube actions',()=>{
  const gallery=readJson('data/track-gallery.json');
  const catalog=readJson('virtual-race-replay/catalog.json');
  const eventIds=new Set(catalog.events.map(event=>String(event.id)));
  const source=readFileSync(new URL('assets/track-gallery.js',publicRoot),'utf8');
  const css=readFileSync(new URL('assets/track-gallery.css',publicRoot),'utf8');
  for(const [eventId,playlists] of Object.entries(gallery.youtubePlaylists||{})){
    assert.ok(eventIds.has(eventId),eventId);
    assert.ok(playlists.length,eventId);
    for(const playlist of playlists){
      assert.match(playlist.url,/^https:\/\/www\.youtube\.com\/playlist\?list=[\w-]+$/);
      assert.match(playlist.label,/playlist$/);
    }
  }
  assert.equal(gallery.youtubePlaylists['518555'].length,2);
  assert.match(source,/YouTube \$\{playlist\.label\}/);
  assert.match(css,/\.track-actions \.youtube\{/);
});

test('track gallery uses shared COBRA branding and a viewport-fitted fullscreen viewer',()=>{
  const html=readFileSync(new URL('track-gallery/index.html',publicRoot),'utf8');
  const css=readFileSync(new URL('assets/track-gallery.css',publicRoot),'utf8');
  assert.match(html,/class="hero track-hero"/);
  assert.match(html,/class="brand-logo"/);
  assert.match(html,/class="results-nav"/);
  assert.match(css,/height:100dvh/);
  assert.match(css,/object-fit:contain/);
});

{const car=(id,fraction,other={})=>({id,fraction,active:true,halfWidth:1.2,baseLane:0,...other});
test('cars move apart before passing and keep their sides through the pass',()=>{let last=null;for(let gap=-6;gap<=6;gap+=.05){const result=passingOffsets([car('A',.5+gap/150),car('B',.5)],150,20);assert(result[0]>=0&&result[1]<=0);if(last)assert(Math.abs(result[0]-last[0])<.03);if(Math.abs(gap)<1)assert(result[0]-result[1]>.9);last=result;}assert(Math.abs(last[0])<1e-10);});
test('timing-loop passes wrap, with no effect on distant or retired cars',()=>{assert(passingOffsets([car('A',.999),car('B',.001)],150,20)[0]>.45);assert.deepEqual(passingOffsets([car('A',.2),car('B',.5)],150,20),[0,0]);assert.deepEqual(passingOffsets([car('A',.2),car('B',.2,{active:false})],150,20),[0,0]);});
test('movement respects track edges, preserves input, and seeking is deterministic',()=>{const cars=[car('A',.5,{halfWidth:.75}),car('B',.5,{halfWidth:.75})],before=JSON.stringify(cars),first=passingOffsets(cars,150,20);assert(first.every(x=>Math.abs(x)<=.35));assert.deepEqual(passingOffsets(cars,150,0),[0,0]);passingOffsets(cars,150,100);assert.deepEqual(passingOffsets(cars,150,20),first);assert.equal(JSON.stringify(cars),before);});

}
