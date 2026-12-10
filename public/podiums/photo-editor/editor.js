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
  for(const file of files) {
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|avif|heic)$/i.test(file.name)) continue;
    const index=photos.length;
    photos.push({file,url:URL.createObjectURL(file),head:null,bounds:null,zoom:94});
    $('queue').add(new Option(file.name,String(index)));
  }
  if(start===photos.length){status('Choose image files from your device or synced Drive folder.');return;}
  $('editor').hidden=false;status(photos.length+' photos in this session. Only aligned photos are included in the download.');
  select(start);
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
$('zoom').oninput=e=>{active.zoom=Number(e.target.value);refresh();};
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
  refresh();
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
      if(!p.head)continue;
      const img=new Image();img.src=p.url;await img.decode();draw(canvas,p,img);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.92));
      if(!blob || blob.type!=='image/webp')throw Error('This browser could not export WebP images.');
      const stem=p.file.name.replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'-') || 'portrait';
      out.push({name:(index+1)+'-'+stem+'.webp',bytes:new Uint8Array(await blob.arrayBuffer())});
    }
    const url=URL.createObjectURL(zip(out)), link=document.createElement('a');
    link.href=url;link.download='podium-presentation-photos.zip';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);status('Exported '+out.length+' aligned photos.');
  }catch(e){status('Export failed. '+e.message);}finally{busy=false;refresh();}
};