// Capture the race clock at the click, then restore it once the other player is ready.
export function switchReplay(path,event,race,time,playing,speed){
  const url=new URL(path,location.href);
  url.search=new URLSearchParams({event,race,at:time.toFixed(3),playing:playing?'1':'0',speed});
  location.assign(url);
}

export function resumeReplay(event,race,duration,speedSelect){
  const url=new URL(location.href),q=url.searchParams;
  if(!q.has('at')||q.get('event')!==String(event)||q.get('race')!==String(race))return null;
  const seconds=Number(q.get('at'));
  const time=Number.isFinite(seconds)?Math.max(0,Math.min(duration,seconds)):0;
  if([...speedSelect.options].some(o=>o.value===q.get('speed')))speedSelect.value=q.get('speed');
  const playing=q.get('playing')==='1'&&time<duration;
  for(const key of ['at','playing','speed'])q.delete(key);
  history.replaceState(null,'',url);
  return {time,playing};
}
