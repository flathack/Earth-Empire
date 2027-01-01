// Per-connection opt-in static resource delta encoder (#483).
// Only stationary neutral map resources are cached across ticks; every player
// unit, building, ship, deer, carcass and fog-filtered contact stays in the
// dynamic list. Never persisted into saves or replays.
export const isStaticResource=e=>e?.owner===-1&&
  (e.type==='tree'||e.type==='stone'||e.type==='gold'||e.type==='iron')

export function createDeltaEncoder(){
  let known=null,stamp=0
  function reset(){
    known=null
    stamp=0
  }
  function encode(game){
    const entities=game?.entities
    if(!Array.isArray(entities))return game
    if(!known){
      known=new Map()
      for(const e of entities){
        if(!isStaticResource(e))continue
        known.set(e.id,{type:e.type,x:e.x,z:e.z,hp:e.hp,maxHp:e.maxHp,remembered:Boolean(e.remembered),stamp:0})
      }
      return game
    }
    stamp++
    const dynamic=[],added=[],updated=[],removed=[]
    let seen=0
    for(const e of entities){
      if(!isStaticResource(e)){
        dynamic.push(e)
        continue
      }
      const rem=Boolean(e.remembered)
      const prev=known.get(e.id)
      if(!prev){
        known.set(e.id,{type:e.type,x:e.x,z:e.z,hp:e.hp,maxHp:e.maxHp,remembered:rem,stamp})
        added.push(e)
        seen++
      }else{
        prev.stamp=stamp
        seen++
        if(prev.type!==e.type||prev.x!==e.x||prev.z!==e.z||prev.hp!==e.hp||prev.maxHp!==e.maxHp||prev.remembered!==rem){
          prev.type=e.type;prev.x=e.x;prev.z=e.z;prev.hp=e.hp;prev.maxHp=e.maxHp;prev.remembered=rem
          updated.push(e)
        }
      }
    }
    if(seen<known.size){
      for(const [id,entry] of known){
        if(entry.stamp!==stamp){
          known.delete(id)
          removed.push(id)
        }
      }
    }
    return {...game,entities:dynamic,staticDelta:{added,updated,removed}}
  }
  return {encode,reset}
}
