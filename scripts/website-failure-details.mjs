import {execFileSync} from 'node:child_process';

function failedStepDetails(step, log, timedOut) {
  if (/not ok \d+ - track gallery flyovers follow the measured 3D design files/.test(log))
    return 'The published flyover list differs from the measured track designs. Check the approved track assignment and its meeting date.';
  if (/^.*\bError: No upcoming Wix event matched [\w-]+\./m.test(log))
    return 'Wix returned no upcoming event matching the configured booking page. Check the selected event and its booking dates.';
  if (timedOut) return 'GitHub stopped the job when its time limit was reached.';
  if (/##\[error\][^\n]*(?:rate limit|HTTP 429)|\bError: [^\n]*(?:rate limit|HTTP 429)/i.test(log))
    return 'A service rate limit stopped the request. Check the service quota and reset time.';
  const failedTest = log.match(/\bnot ok \d+ - ([A-Za-z][A-Za-z0-9 ,()&.'/-]{3,145})(?:\r?$|\s+#)/m);
  if (failedTest) return 'This automated check failed: '+failedTest[1].trim()+'.';
  if (/non-fast-forward|Updates were rejected because the remote contains work/.test(log))
    return 'Another update reached the repository first. GitHub rejected the conflicting change.';
  if (/\b(ETIMEDOUT|ECONNRESET|EAI_AGAIN)\b/.test(log))
    return 'A network connection timed out or was interrupted.';
  const shortError=log.split(/\r?\n/).map(line=>line.replace(/^.*?\d{2}:\d{2}:\d{2}\.\d+Z\s+/, '').trim())
    .find(line=>/^(?:Error:|##\[error\])/.test(line) && !/Process completed with exit code|token|password|secret|email|https?:|@|[A-Za-z0-9_-]{30,}/i.test(line)
      && /^[a-zA-Z0-9 :.,'()/#\[\]_-]{5,165}$/.test(line));
  return shortError ? shortError.replace(/^(?:Error:|##\[error\])\s*/,'') :
    'The job stopped during '+step+'. GitHub did not report a more specific cause that could be included in this email.';
}

export function diagnoseRun(run, repo, gh=(args)=>execFileSync('gh',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:45000,stdio:['ignore','pipe','pipe']})) {
  const fallback = run.conclusion==='timed_out'?'GitHub stopped the workflow at its time limit.':'GitHub marked the workflow as failed. Step details were unavailable.';
  try {
    const args=['run','view',String(run.id),'--repo',repo,'--attempt',String(run.run_attempt)];
    const {jobs}=JSON.parse(gh([...args,'--json','jobs']));
    const failed=jobs.filter(j=>['failure','timed_out','startup_failure'].includes(j.conclusion));
    if(!failed.length)return fallback;
    let log='';try{log=gh([...args,'--log-failed']);}catch{}
    return failed.flatMap(j=>{
      const steps=j.steps.filter(s=>['failure','timed_out'].includes(s.conclusion));
      return (steps.length?steps:[{name:'Step unavailable'}]).map(s=>{
        const lines=log.split(/\r?\n/).filter(line=>line.startsWith(j.name+'\t'+s.name+'\t') || line.startsWith(j.name+'\tUNKNOWN STEP\t')).join('\n');
        return 'Failed step: '+j.name+' / '+s.name+'\n'+failedStepDetails(s.name,lines,j.conclusion==='timed_out');
      });
    }).slice(0,6).join('\n\n');
  } catch {return fallback;}
}
