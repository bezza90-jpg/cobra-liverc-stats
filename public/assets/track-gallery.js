const $=id=>document.getElementById(id);
const escapeHtml=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'})[char]);
const dateLabel=value=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${value}T12:00:00Z`));
let events=[],plans={},gallery={events:{},flyoverEvents:[]},activeId='',lightboxIndex=0;
let renderSequence=0;
const orientedPlanImages=new Map();

const planFor=event=>plans[event.id]||plans[`date:${event.date}`]||null;
const designAvailable=event=>gallery.flyoverEvents.includes(String(event.id));
const eventDate=event=>gallery.events?.[event.id]?.dateLabel||dateLabel(event.date);
const threeDAvailable=event=>designAvailable(event);

function actionLink(label,href,className=''){
  return `<a class="${className}" href="${escapeHtml(href)}"${href.startsWith('http')?' target="_blank" rel="noopener"':''}>${escapeHtml(label)}</a>`;
}
function photoPlaceholder(index){return `<div class="track-photo-placeholder"><div><strong>Photo ${index}</strong><span>Ready for this event’s track photograph.</span></div></div>`;}
function photoThumbnail(src){return src.replace('../track-photos/','../track-photo-thumbnails/').replace(/\.[^.]+$/,'.webp');}
function loadImage(src){
  return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});
}
async function orientedPlanImage(src,rotation=0){
  const degrees=((Number(rotation)||0)%360+360)%360;if(!degrees)return src;
  const key=`${src}|${degrees}`;if(orientedPlanImages.has(key))return orientedPlanImages.get(key);
  const pending=loadImage(src).then(image=>{
    const sideways=degrees===90||degrees===270,canvas=document.createElement('canvas');
    canvas.width=sideways?image.naturalHeight:image.naturalWidth;canvas.height=sideways?image.naturalWidth:image.naturalHeight;
    const context=canvas.getContext('2d');context.translate(canvas.width/2,canvas.height/2);context.rotate(degrees*Math.PI/180);context.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2);
    return new Promise(resolve=>canvas.toBlob(blob=>resolve(blob?URL.createObjectURL(blob):src),'image/jpeg',.92));
  }).catch(()=>src);
  orientedPlanImages.set(key,pending);return pending;
}
async function renderEvent(id,updateAddress=true){
  const sequence=++renderSequence;
  const event=events.find(item=>String(item.id)===String(id))||events[0];if(!event)return;
  activeId=String(event.id);const plan=planFor(event),entry=gallery.events?.[activeId]||{},photos=Array.isArray(entry.photos)?entry.photos:[];
  $('eventTitle').textContent=event.name;$('eventMeta').textContent=eventDate(event);
  const race=encodeURIComponent(event.defaultRace||''),eventId=encodeURIComponent(event.id),links=[];
  if(entry.actions){
    for(const action of entry.actions)links.push(actionLink(action.label,action.url,action.style));
  }else{
  if(/^\d+$/.test(String(event.id)))links.push(actionLink('Event results',`https://cobracardiff.liverc.com/results/?p=view_event&id=${eventId}`,'results'));
  for(const playlist of gallery.youtubePlaylists?.[activeId]||[])links.push(actionLink(`▶ YouTube ${playlist.label}`,playlist.url,'youtube'));
  if(event.defaultRace)links.push(actionLink('2D replay',`../virtual-race-replay/?event=${eventId}&race=${race}`,'primary'));
  if(event.defaultRace&&threeDAvailable(event))links.push(actionLink('3D replay',`../virtual-race-replay/3d.html?event=${eventId}&race=${race}&flyover=race&autoplay=1`));
  if(designAvailable(event)){
    links.push(actionLink('Track flyover',entry.flyoverUrl||`../virtual-race-replay/3d.html?event=${eventId}&race=${race}&flyover=track`,'flyover'));
    links.push(actionLink('Explore track in 3D',entry.exploreUrl||`../virtual-race-replay/3d.html?event=${eventId}&race=${race}&explore=track`,'explore'));
  }
  if(!event.defaultRace)links.push('<span class="availability">Race replays will appear after results are recorded.</span>');
  }
  $('eventActions').innerHTML=links.join('');
  const originalImage=entry.designImage|| (plan?.image?`../virtual-race-replay/${plan.image}`:'');
  const image=originalImage?await orientedPlanImage(originalImage,entry.designImage?0:plan?.rotation):'';
  if(sequence!==renderSequence)return;
  const replayDesign=!image&&event.defaultRace?`../virtual-race-replay/?event=${eventId}&race=${race}&design=track`:'';
  $('designStatus').textContent=designAvailable(event)?'Measured 3D design':image?'Track plan available':replayDesign?'Replay design':'Awaiting plan';
  $('designImageButton').hidden=!image;
  $('designReplay').hidden=!replayDesign;
  if(replayDesign)$('designReplayFrame').src=replayDesign;else $('designReplayFrame').removeAttribute('src');
  $('designPlaceholder').hidden=Boolean(image||replayDesign);
  if(image){$('designImage').src=image;$('designImage').alt=`${event.name} track design`;$('designImageButton').dataset.image=image;$('designImageButton').dataset.caption=`${event.name} track design`;}
  if(!image&&designAvailable(event))$('designPlaceholder').innerHTML='<strong>3D track model available</strong><span>Use Track flyover or Explore track in 3D to view this layout.</span>';
  else if(!image)$('designPlaceholder').innerHTML='<strong>Track design not available</strong><span>The archive keeps this space ready when a plan is added.</span>';
  $('photoSource').hidden=!photos.length;
  if(photos.length)$('photoSource').href=entry.sourcePost||gallery.facebookGroup||'https://www.facebook.com/groups/cobracardiff';
  $('photoScroller').innerHTML=photos.length?photos.map((photo,index)=>`<button class="track-photo" type="button" data-image="${escapeHtml(photo.image)}" data-caption="${escapeHtml(photo.caption||`${event.name} track photograph ${index+1}`)}"><img src="${escapeHtml(photoThumbnail(photo.image))}" alt="${escapeHtml(photo.caption||`${event.name} track photograph ${index+1}`)}" loading="${index<2?'eager':'lazy'}" decoding="async"><span>View fullscreen</span></button>`).join(''):[1,2,3].map(photoPlaceholder).join('');
  $('eventSelect').value=activeId;document.querySelectorAll('[data-event-id]').forEach(button=>button.setAttribute('aria-current',String(button.dataset.eventId)===activeId?'true':'false'));
  if(updateAddress){const url=new URL(location.href);url.searchParams.set('event',activeId);history.replaceState({},'',url);}
}
function renderArchive(){
  const years=new Map();for(const event of events){const year=event.date.slice(0,4);if(!years.has(year))years.set(year,[]);years.get(year).push(event);}
  $('trackArchive').innerHTML=[...years].map(([year,items],index)=>`<details ${index===0?'open':''}><summary>${year}<span>${items.length}</span></summary><div>${items.map(event=>`<button type="button" data-event-id="${event.id}"><strong>${escapeHtml(event.name)}</strong><small>${eventDate(event)}${designAvailable(event)?' · 3D flyover':''}</small></button>`).join('')}</div></details>`).join('');
  $('eventSelect').innerHTML=events.map(event=>`<option value="${event.id}">${eventDate(event)} — ${escapeHtml(event.name)}</option>`).join('');
  $('trackArchive').addEventListener('click',event=>{const button=event.target.closest('[data-event-id]');if(button)renderEvent(button.dataset.eventId);});
  $('eventSelect').addEventListener('change',event=>renderEvent(event.target.value));
}
let opener, swipe;
const lightbox=$('trackLightbox');
const figure=lightbox.querySelector('figure');
let album=[];
let imageRequest=0;
function displayImage(image,caption,thumbnail){
  const current=$('lightboxImage');
  const request=++imageRequest;
  current.alt=caption;
  $('lightboxCaption').textContent=caption;
  if(!thumbnail?.complete || !thumbnail.naturalWidth || thumbnail.currentSrc===new URL(image,document.baseURI).href){
    current.fetchPriority='high';
    current.src=image;
    return;
  }
  // The tapped thumbnail is already decoded. Keep it visible while the original loads.
  current.src=thumbnail.currentSrc;
  const full=new Image();
  full.id='lightboxImage';
  full.alt=caption;
  full.fetchPriority='high';
  full.src=image;
  full.decode().then(()=>{
    if(request===imageRequest)current.replaceWith(full);
  }).catch(()=>{}); // Keep the available preview if the original fails to load.
}
function openLightbox(image,caption,button){
  opener=button;
  album=button===$('designImageButton') ? [{image,caption}] : gallery.events[activeId].photos;
  for(const id of ['lightboxPrevious','lightboxNext']) $(id).hidden=album.length<2;
  const found=album.findIndex(item=>item.image===image);lightboxIndex=found<0?0:found;
  displayImage(image,caption,button.querySelector('img'));$('trackLightbox').hidden=false;document.body.classList.add('track-lightbox-open');$('lightboxClose').focus();
  if(document.fullscreenEnabled&&$('trackLightbox').requestFullscreen)$('trackLightbox').requestFullscreen().catch(()=>{});
}
function showLightbox(offset){
  if(album.length<2)return;
  lightboxIndex=(lightboxIndex+offset+album.length)%album.length;
  const item=album[lightboxIndex];
  const button=$('photoScroller').querySelector('[data-image="'+CSS.escape(item.image)+'"]');
  displayImage(item.image,item.caption||'',button?.querySelector('img'));
}
function resetSwipe(){
  swipe=null;
  figure.style.removeProperty('transform');
}
function closeLightbox(){
  if(lightbox.hidden)return;
  resetSwipe();
  ++imageRequest;
  lightbox.hidden=true;
  $('lightboxImage').removeAttribute('src');
  document.body.classList.remove('track-lightbox-open');
  if(document.fullscreenElement===lightbox)document.exitFullscreen().catch(()=>{});
  opener?.focus({preventScroll:true});
}
lightbox.addEventListener('pointerdown',event=>{
  if(!event.isPrimary){resetSwipe();return;}
  if(event.pointerType==='mouse'||event.target.closest('button'))return;
  swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
  lightbox.setPointerCapture(event.pointerId);
});
lightbox.addEventListener('pointermove',event=>{
  if(swipe?.id!==event.pointerId)return;
  const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
  if(!swipe.axis && Math.max(Math.abs(dx),Math.abs(dy))>10)
    swipe.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
  if(swipe.axis)figure.style.transform=swipe.axis==='x'?
    `translateX(${dx*.45}px)`:`translateY(${dy}px)`;
});
lightbox.addEventListener('pointerup',event=>{
  if(swipe?.id!==event.pointerId)return;
  const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
  const axis=swipe.axis||(Math.abs(dx)>Math.abs(dy)?'x':'y');
  resetSwipe();
  if(axis==='x' && Math.abs(dx)>Math.min(70,lightbox.clientWidth*.13))showLightbox(dx<0?1:-1);
  if(axis==='y' && Math.abs(dy)>Math.min(115,lightbox.clientHeight*.18))closeLightbox();
});
lightbox.addEventListener('pointercancel',resetSwipe);
lightbox.addEventListener('lostpointercapture',resetSwipe);
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement && !lightbox.hidden)closeLightbox();
});

$('designImageButton').addEventListener('click',event=>openLightbox(event.currentTarget.dataset.image,event.currentTarget.dataset.caption,event.currentTarget));
$('photoScroller').addEventListener('click',event=>{const button=event.target.closest('[data-image]');if(button)openLightbox(button.dataset.image,button.dataset.caption,button);});
$('lightboxClose').addEventListener('click',closeLightbox);$('lightboxPrevious').addEventListener('click',()=>showLightbox(-1));$('lightboxNext').addEventListener('click',()=>showLightbox(1));
document.addEventListener('keydown',event=>{if($('trackLightbox').hidden)return;if(event.key==='Escape')closeLightbox();if(event.key==='ArrowLeft')showLightbox(-1);if(event.key==='ArrowRight')showLightbox(1);});

async function start(){
  try{const request={cache:'no-store'},[catalogResponse,plansResponse,galleryResponse]=await Promise.all([fetch('../virtual-race-replay/catalog.json',request),fetch('../virtual-race-replay/track-plans.json',request),fetch('../data/track-gallery.json',request)]);if(!catalogResponse.ok||!plansResponse.ok||!galleryResponse.ok)throw Error('The track archive could not be loaded.');const catalog=await catalogResponse.json();plans=await plansResponse.json();gallery=await galleryResponse.json();const merged=new Map((Array.isArray(catalog.events)?catalog.events:[]).map(event=>[String(event.id),event]));for(const [id,entry]of Object.entries(gallery.events||{}))if(entry.showInArchive&&entry.name&&entry.date&&!merged.has(id))merged.set(id,{id,name:entry.name,date:entry.date,defaultRace:''});events=[...merged.values()].sort((a,b)=>b.date.localeCompare(a.date));renderArchive();const requested=new URLSearchParams(location.search).get('event');renderEvent(requested||events[0]?.id,false);}catch(error){$('eventTitle').textContent='Track gallery unavailable';$('eventMeta').textContent=error.message;}
}
start();
