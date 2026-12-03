const readJson=async path=>{const response=await fetch(path,{cache:'no-store'});if(!response.ok)throw new Error(`Could not load ${path}`);return response.json()};
readJson('../data/gpw-races.json').then(data=>{
  const races=Array.isArray(data.races)?data.races:[];
  if(!races.length)return;
  document.querySelector('#raceList').innerHTML=races.map(r=>`<article class="info-card"><span class="status-chip ready">${r.day||'Race day'}</span><h3>${r.name||'Race'}</h3><p>${r.className||''}${r.round?` · ${r.round}`:''}</p><div class="link-row">${r.resultUrl?`<a class="text-link" target="_blank" rel="noopener" href="${r.resultUrl}">Official result ↗</a>`:''}${r.replayUrl?`<a class="text-link" href="${r.replayUrl}">Watch replay →</a>`:''}</div></article>`).join('');
}).catch(error=>console.warn('Additional race cards could not be loaded',error));
