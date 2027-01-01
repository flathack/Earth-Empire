import {floatView,kernel} from '../web/kernel.js'

// A hit must not cancel a ready fighter's action just because it comes later.
export function deferHit(contacts,target,source,points){
  if(!contacts.volley||!(target.type==='soldier'||target.type==='villager'&&target.order?.type==='attack'))return false
  contacts.volley.push({target,source,points})
  return true
}

export function resolveVolley(game,hits,hostile,retaliate){
  if(!hits?.length)return 0
  // Targets first, in first-hit order. A fighter that both deals and
  // receives damage must have just one health value in the final snapshot.
  const indices=new Map()
  for(const {target} of hits)if(!indices.has(target))indices.set(target,indices.size)
  const targets=indices.size
  for(const {source} of hits)if(!indices.has(source))indices.set(source,indices.size)
  const actors=[...indices.keys()]
  const length=4*(actors.length+hits.length)
  const ptr=kernel.volley_buffer(actors.length+hits.length)
  const rows=floatView(ptr,length)
  let i=0
  for(const actor of actors){
    rows[i++]=actor.hp
    rows[i++]=actor.owner
    rows[i++]=actor.order?0:1
    rows[i++]=0
  }
  for(const {target,source,points} of hits){
    rows[i++]=indices.get(target)
    rows[i++]=indices.get(source)
    rows[i++]=points
    rows[i++]=!target.order&&hostile(game,target.owner,source.owner)?1:0
  }
  const fallen=kernel.volley_run(actors.length)
  const out=floatView(ptr,length)
  // Retreat and visibility checks can allocate in WASM. Collect every
  // reply before the first callback, after committing all health changes.
  const replies=[]
  for(let j=0;j<targets;j++){
    const target=actors[j],reply=out[4*j+3]
    target.hp=out[4*j]
    if(reply)replies.push([target,actors[reply-1]])
  }
  for(const [target,source] of replies)retaliate(game,target,source)
  return fallen
}
