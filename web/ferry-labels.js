// Display IDs are shared with the public catalogue. Orders still use transport.
export const ferryLabels=[
  ['Transportboot','Transport boat'],
  ['Kupfertransporter','Copper transport'],
  ['Bronzetransporter','Bronze transport'],
  ['Kaiserlicher Transporter','Imperial transport'],
  ['Dampftransporter','Steam transport'],
  ['Gargantua-Transporter','Gargantua transport']
].map(([de,en],level)=>({id:level?'transport-'+level:'transport',de,en}))

// A refit changes every later launch in the same dock. Leave the actual
// production records untouched so cancellation keeps its original job kind.
export function ferryQueue(queue,level){
  if(!queue?.some(job=>job.kind==='transport'||job.kind==='ferryRefit'))return queue
  return queue.map(job=>{
    if(job.kind==='ferryRefit')level++
    else if(job.kind!=='transport')return job
    return {...job,unit:ferryLabels[level].id}
  })
}
