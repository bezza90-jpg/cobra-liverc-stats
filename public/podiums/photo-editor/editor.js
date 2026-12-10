const $ = id => document.getElementById(id);
const photos = [];
const W = 1200, H = 1000, anchorX = W / 2, anchorY = H * .24;
let active, mode, firstCorner, busy = false;
const status = message => { $('status').textContent = message; };

function framing(photo, image) {
  const { x, y } = photo.head;
  const b = photo.bounds || { left: 0, top: 0, right: image.naturalWidth, bottom: image.naturalHeight };
  const scale = Math.min(anchorX / Math.max(1, x - b.left),
    (W-anchorX) / Math.max(1, b.right-x), anchorY / Math.max(1, y-b.top),
    (H-anchorY) / Math.max(1, b.bottom-y)) * photo.zoom / 100;
  return { scale, left: anchorX - x * scale, top: anchorY - y * scale };
}
function draw(canvas, photo, image) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14231c';
  ctx.fillRect(0, 0, W, H);
  const {scale,left,top} = framing(photo,image);
  ctx.drawImage(image,left,top,image.naturalWidth*scale,image.naturalHeight*scale);
}
function refresh() {
  const image = $('original'), ready = active?.head && image.complete && image.naturalWidth && image.src === active.url;
  $('point').hidden = !ready;
  $('bounds').hidden = !(ready && active.bounds);
  if (ready) {
    draw($('crop'), active, image);
    const pct = (v,n) => (100*v/n)+'%';
    Object.assign($('point').style,{left:pct(active.head.x,image.naturalWidth),top:pct(active.head.y,image.naturalHeight)});
    if (active.bounds) {
      const b = active.bounds;
      Object.assign($('bounds').style,{left:pct(b.left,image.naturalWidth),top:pct(b.top,image.naturalHeight),
        width:pct(b.right-b.left,image.naturalWidth),height:pct(b.bottom-b.top,image.naturalHeight)});
    }
  } else $('crop').getContext('2d').clearRect(0,0,W,H);
  $('group').disabled = !ready;
  $('export').disabled = busy || !photos.some(p=>p.head);
  $('amount').value = active.zoom+'%';
  $('queue').options[photos.indexOf(active)].textContent = (active.head?'✓ ':'') + active.file.name;
}
function setMode(value) {
  mode=value; firstCorner=null;
  $('hint').textContent = value==='head'?'Tap between the driver’s eyes.':value==='group'?
    'Tap the top-left corner of the area containing both people, the board and the car.':
    'Check the crop. Mark what to keep to trim the background more closely.';
}
function select(index) {
  active=photos[index]; $('queue').value=String(index); $('zoom').value=active.zoom;
  setMode(active.head?'review':'head'); $('original').src=active.url; refresh();
}
function add(files) {
  const start=photos.length;
  for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))) {
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|avif|heic)$/i.test(file.name)) continue;
    const index=photos.length;
    const saved=Object.values(assignments).find(a=>a.photo===photoKey({file}));
    photos.push({file,url:URL.createObjectURL(file),head:saved?.head||null,bounds:saved?.bounds||null,zoom:saved?.zoom||94});
    $('queue').add(new Option(file.name,String(index)));
  }
  if(start===photos.length){status('Choose image files from your device or synced Drive folder.');return;}
  $('editor').hidden=false;status(photos.length+' photos in this session. Only aligned photos are included in the download.');
  setupReview(start);select(start);
}
$('original').onload=refresh;
$('original').onerror=()=>status('This image could not be opened. Try a JPEG, PNG or WebP copy.');
$('files').onchange=e=>{add(e.target.files);e.target.value='';};
for(const name of ['dragover','dragleave','drop']) $('drop').addEventListener(name,e=>{
  e.preventDefault();$('drop').classList.toggle('active',name==='dragover');
  if(name==='drop')add(e.dataTransfer.files);
});
$('queue').onchange=e=>select(Number(e.target.value));
$('head').onclick=()=>setMode('head'); $('group').onclick=()=>setMode('group');
$('zoom').oninput=e=>{active.zoom=Number(e.target.value);saveFraming();refresh();};
$('source').onclick=e=>{
  const img=$('original'), r=img.getBoundingClientRect();
  if(!img.complete || !img.naturalWidth || img.src!==active.url)return;
  const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*img.naturalWidth;
  const y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*img.naturalHeight;
  if(mode==='head'){active.head={x,y};setMode('review');}
  else if(mode==='group'){
    if(!firstCorner){firstCorner={x,y};$('hint').textContent='Now tap the opposite corner, beyond the board and car.';return;}
    const b={left:Math.min(firstCorner.x,x),right:Math.max(firstCorner.x,x),top:Math.min(firstCorner.y,y),bottom:Math.max(firstCorner.y,y)};
    if(b.right-b.left<4 || b.bottom-b.top<4){setMode('group');return;}
    active.bounds=b;setMode('review');
  }
  saveFraming();refresh();
};

// Store the already-compressed WebP files in a standard ZIP archive.
function zip(files) {
  const parts=[], directory=[];
  let offset=0;
  function fields(values) {
    const bytes=new Uint8Array(values.reduce((n,[size])=>n+size,0)), view=new DataView(bytes.buffer);
    let at=0;
    for(const [size,value] of values){if(size===4)view.setUint32(at,value,true);else view.setUint16(at,value,true);at+=size;}
    return bytes;
  }
  for(const {name,bytes} of files){
    const label=new TextEncoder().encode(name);
    let crc=-1;
    for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    const common=[[2,20],[2,2048],[2,0],[2,0],[2,33],[4,~crc],[4,bytes.length],[4,bytes.length],[2,label.length],[2,0]];
    const header=fields([[4,0x04034b50],...common]);
    parts.push(header,label,bytes);
    directory.push(fields([[4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]]),label);
    offset+=header.length+label.length+bytes.length;
  }
  const total=directory.reduce((n,b)=>n+b.length,0);
  return new Blob([...parts,...directory,fields([[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,total],[4,offset],[2,0]])],{type:'application/zip'});
}
$('export').onclick=async()=>{
  busy=true;refresh();
  try{
    const out=[], canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    for(const [index,p] of photos.entries()){
      if(!p.head || (Object.keys(assignments).length && !Object.values(assignments).some(a=>a.photo===photoKey(p))))continue;
      const img=new Image();img.src=p.url;await img.decode();draw(canvas,p,img);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.92));
      if(!blob || blob.type!=='image/webp')throw Error('This browser could not export WebP images.');
      const stem=p.file.name.replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'-') || 'portrait';
      out.push({name:(index+1)+'-'+stem+'.webp',bytes:new Uint8Array(await blob.arrayBuffer())});
    }
    if(!out.length){status('Mark the driver’s eyes on at least one selected podium photo before downloading.');return;}
    const manifest={};
    for(const [slot,assignment] of Object.entries(assignments)){
      const index=photos.findIndex(p=>photoKey(p)===assignment.photo && p.head);
      if(index<0)continue;
      const [race,driver]=slot.split('/');
      const filename=out.find(f=>f.name.startsWith((index+1)+'-'))?.name;
      if(filename)(manifest[race] ||= {})[driver]=filename;
    }
    if(Object.keys(manifest).length)out.push({name:'podium-selections.json',bytes:new TextEncoder().encode(JSON.stringify(manifest,null,2))});
    const url=URL.createObjectURL(zip(out)), link=document.createElement('a');
    link.href=url;link.download='podium-presentation-photos.zip';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);status('Your aligned photos and available podium selections are ready.');
  }catch(e){status('Export failed. '+e.message);}finally{busy=false;refresh();}
};
const candidates = ['A','B'];
let chosen=0, finals=[], assignments={};
const storageKey='cobra-gpw-podium-selection-v1';
try { assignments=JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(assignments));}catch{status('Browser storage is unavailable. Download your selections before closing.');}};
const photoKey=p=>p.file.name+'|'+p.file.size;
function renderSlots(){
  const final=finals[$('final').value];
  if(!final)return;
  $('slots').replaceChildren(...final.places.map(({place,name,key})=>{
    const id=final.id+'/'+key, box=document.createElement('div'), button=document.createElement('button');
    button.textContent=place+' · '+name;
    const info=document.createElement('small');info.textContent=assignments[id]?.filename||'Drop photo here';
    const remove=document.createElement('button');remove.textContent='Clear';remove.hidden=!assignments[id];
    remove.onclick=()=>{delete assignments[id];persist();renderSlots();refresh();};
    function assign(i){
      const p=photos[i];if(!p)return;
      assignments[id]={photo:photoKey(p),filename:p.file.name,head:p.head,bounds:p.bounds,zoom:p.zoom};
      persist();select(i);renderSlots();status('Selected '+p.file.name+' for '+name+'. Check the framing below.');
    }
    button.onclick=()=>assign(chosen);
    box.ondragover=e=>e.preventDefault();
    box.ondrop=e=>{e.preventDefault();const idx=e.dataTransfer.getData('application/x-cobra-photo');if(/^\d+$/.test(idx))assign(Number(idx));};
    box.append(button,info,remove);return box;
  }));
}
function saveFraming(){
  if(!active)return;
  for(const a of Object.values(assignments))if(a.photo===photoKey(active)){
    Object.assign(a,{head:active.head,bounds:active.bounds,zoom:active.zoom});
  }
  persist();
}
function choose(i){chosen=i;for(const k of candidates)$('pick'+k).setAttribute('aria-pressed',String(Number($('candidate'+k).value)===i));}
function showCandidate(k,i){
  const select=$('candidate'+k);select.value=String(i);
  $('image'+k).src=photos[i].url;
}
function setupReview(start){
  for(const k of candidates){
    const sel=$('candidate'+k);
    sel.replaceChildren(...photos.map((p,i)=>new Option(p.file.name,String(i))));
    showCandidate(k,Math.min(photos.length-1,start+(k==='B'?1:0)));
  }
  choose(start);$('review').hidden=false;renderSlots();
}
for(const k of candidates){
  const sel=$('candidate'+k),img=$('image'+k);
  sel.onchange=()=>{showCandidate(k,Number(sel.value));choose(Number(sel.value));};
  $('pick'+k).onclick=()=>choose(Number(sel.value));
  img.ondragstart=e=>{choose(Number(sel.value));e.dataTransfer.setData('application/x-cobra-photo',sel.value);};
  $('large'+k).onclick=()=>{$('large').querySelector('img').src=img.src;$('large').showModal();};
}
$('closeLarge').onclick=()=>$('large').close();
function shift(n){const i=Math.max(0,Math.min(photos.length-1,Number($('candidateA').value)+n));showCandidate('A',i);showCandidate('B',Math.min(i+1,photos.length-1));choose(i);}
$('prevPair').onclick=()=>shift(-2);$('nextPair').onclick=()=>shift(2);
$('final').onchange=renderSlots;
fetch('gpw-finals.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(list=>{
  finals=list;$('final').replaceChildren(...list.map((f,i)=>new Option(f.label,String(i))));renderSlots();
}).catch(()=>status('The GPW final list could not load. Reload to assign podium places.'));
