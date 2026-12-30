// Display names belong to the fleet level, not the boat's production command.
export const frigateLabels=[
  ['Kriegsfloß','War Raft'],
  ['Verstärktes Kriegsfloß','Reinforced War Raft'],
  ['Pentekontere','Penteconter'],
  ['Schwere Pentekontere','Heavy Penteconter'],
  ['Dekere','Decereme'],
  ['Galeone','Galleon'],
  ['Henri-Fregatte','Henri Frigate'],
  ['Königsfregatte','Royal Frigate'],
  ['Good Hope','Good Hope'],
  ['Warrington','Warrington'],
  ['Juggernaut','Juggernaut']
].map(([de,en],level)=>({id:level?'frigate-'+level:'warRaft',de,en}))

// A refit ahead of a build changes that build's output. Only decorate
// the local queue for the HUD. The simulation owns the original orders.
export function frigateQueue(queue,level){
  if(!queue?.some(j=>j.kind==='warRaft'||j.kind==='frigateRefit'))return queue
  return queue.map(job=>{
    if(job.kind==='frigateRefit')level++
    else if(job.kind!=='warRaft')return job
    return {...job,unit:frigateLabels[level].id}
  })
}
