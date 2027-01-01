import {floatView,kernel} from '../web/kernel.js'
import {footprint as radius} from '../web/construction.js'
import {catalogue} from '../web/army.js'
import {fireClass} from '../web/faith.js'

// Queue indices in launch order. Copy the object references before any
// other WASM call can invalidate the flight schedule's backing memory.
function advance(game){
  const shots=game.projectiles
  const flights=floatView(kernel.flight_buffer(shots.length),shots.length*2)
  let i=0
  for(const shot of shots){
    flights[i++]=shot.due
    flights[i++]=game.players[shot.owner].resigned?1:0
  }
  const ptr=kernel.flight_advance(game.tick)
  const [due,left]=new Uint32Array(kernel.memory.buffer,ptr,2)
  const indices=new Uint32Array(kernel.memory.buffer,ptr+8,due+left)
  const arrivals=[],pending=[]
  for(let j=0;j<due;j++)arrivals.push(shots[indices[j]])
  for(let j=due;j<indices.length;j++)pending.push(shots[indices[j]])
  if(left)game.projectiles=pending
  else delete game.projectiles
  return arrivals
}

// No unit moves between impacts. Health can change after each hit.
export function impacts(game,byId,zones,hostile,hit,retaliate){
  const arrivals=advance(game)
  if(!arrivals.length)return
  const size=game.entities.length
  const rows=floatView(kernel.blast_buffer(size),size*3)
  let i=0
  for(const e of game.entities){
    rows[i++]=e.x
    rows[i++]=e.z
    rows[i++]=e.hp&&!e.planned&&e.owner>=0?radius(e):-1
  }
  kernel.blast_prepare(arrivals.length)
  const weapons=catalogue(game.settings.profile).byId
  for(const shot of arrivals){
    const base=weapons.get(shot.unit).object
    const object=shot.flaming?kernel.flaming_object(1,6,base):base
    const ptr=kernel.blast_query(shot.x,shot.z)
    const result=new Uint32Array(kernel.memory.buffer,ptr,game.entities.length+1)
    // Retaliation may grow WASM memory while iterating a volley.
    for(const index of result.slice(1,1+result[0])){
      const target=game.entities[index]
      if(!target.hp)continue
      const divisor=kernel.blast_divisor(object,hostile(game,shot.owner,target.owner),
        target.id===shot.target,Math.hypot(shot.x-target.x,shot.z-target.z),radius(target))
      if(!divisor)continue
      const points=hit(game,shot,target,zones)
      if(!points)continue
      // Regular shells return a single value without a per-hit result view.
      if(!shot.flaming)target.hp=kernel.after_blast(target.hp,points,divisor)
      else{
        const effect=kernel.impact_apply(target.hp,points,divisor,true,!!target.burning,
          fireClass(target),game.settings.seed,shot.tick,shot.id,target.id)
        if(!effect)continue
        const [hp,fire]=new Uint32Array(kernel.memory.buffer,effect,2)
        target.hp=hp
        if(fire)target.burning=fire
      }
      retaliate(game,target,byId.get(shot.id))
    }
  }
}
