import {concealed} from './emissaries.js'
import {worldSize} from '../web/terrain-rules.js'
import {footprint} from '../web/construction.js'
import {entitySight} from '../web/building-stats.js'
import {kernel} from '../web/kernel.js'
import {seesContact} from './visibility.js'

const modes=['retaliate','scout','stand','guard','aggressive']
export const behaviourCode=kind=>kind===undefined?0:modes.indexOf(kind)
const valid=(game,kind)=>kernel.behaviour_valid(game.movement??0,modes.indexOf(kind))

export function setBehaviour(game,units,kind){
  if(!valid(game,kind))return 'invalid'
  if(!units.every(e=>e.type==='soldier'&&e.hp>0))return 'unit'
  for(const e of units){
    if(e.order?.automatic)e.order=null
    if(kind==='retaliate')delete e.behaviour
    else e.behaviour=kind
  }
  return null
}

export function validBehaviours(game){
  const version=game.movement??0
  function check(e){
    const a=e.order
    const hasBehaviour=e.behaviour!==undefined
    const code=hasBehaviour?modes.indexOf(e.behaviour):0
    if(hasBehaviour&&code<0)return false
    return kernel.behaviour_record_valid(
      version,e.type==='soldier',hasBehaviour,code,
      a?.automatic!==undefined,a?.automatic===true,a?.type==='move',
      Number.isFinite(a?.x)&&Number.isFinite(a?.z),!!a?.guard,!!a?.engage
    )
  }
  return (game.entities??[]).every(e=>check(e)&&(!e.passengers||e.passengers.every(check)))
}

export function retreat(game,e,source,legal){
  if(!seesContact(e,source,0,game.settings,game.forts,game.contactVision,game.players[e.owner],game.tick))return
  const dx=e.x-source.x,dz=e.z-source.z
  for(let i=0;i<9;i++){
    const x=e.x+kernel.scout_offset(1,dx,dz,i,false)
    const z=e.z+kernel.scout_offset(1,dx,dz,i,true)
    if(legal({x,z})){
      e.order={type:'move',x,z,automatic:true}
      return
    }
  }
}

export function automaticPost(e,tower=false){
  const code=behaviourCode(e.behaviour)
  if(code<0)return
  const post=kernel.automatic_post_mode(!!e.order,code,tower)
  if(!post)return
  e.order={type:'move',x:e.x,z:e.z,engage:true,automatic:true,guard:post===2}
}

// One lazy Rust index per simulation tick. The WASM instance is shared
// between rooms, so switching contexts invalidates the previous index.
let active
export function contactIndex(){
  const token=Symbol()
  let entities,slots
  function sync(game){
    if(active!==token||entities!==game.entities||slots.size>game.entities.length){
      kernel.march_reset(worldSize(game.settings))
      active=token
      entities=game.entities
      slots=new Map()
    }
    // Production and transport landings append new entities during a tick.
    for(let i=slots.size;i<entities.length;i++){
      const e=entities[i]
      slots.set(e,i)
      kernel.march_insert(e.x,e.z,footprint(e),e.owner,e.id,e.housing??0)
    }
  }
  function moved(e){
    if(active!==token)return
    const slot=slots.get(e)
    if(slot!==undefined)kernel.march_relocate(slot,e.x,e.z)
  }
  // Unit upgrades may change eligibility without moving any actors.
  function invalidate(){if(active===token)active=undefined}
  return {sync,moved,invalidate}
}

export function chooseContact(game,e,range,hostile,canHit,index=contactIndex()){
  let enemies=0
  for(let owner=0;owner<game.players.length;owner++)
    if(hostile(game,e.owner,owner))enemies|=1<<owner
  if(!enemies)return null
  index.sync(game)
  const {x,z,order}=e
  const mode=order.automatic?modes.indexOf(e.behaviour):0
  const sight=entitySight(e,0,game.forts,game.players[e.owner],game.tick)
  let rejected=0
  while(true){
    const choice=kernel.march_choose(rejected,x,z,order.x,order.z,range,sight,
      !!order.guard,mode,enemies,order.target??NaN,game.contactVision===1,e.owner)
    if(!choice)return null
    const target=game.entities[Math.abs(choice)-1]
    // Earlier actors may kill a target or begin building a blueprint.
    rejected=Math.abs(choice)
    if(!target.hp||target.planned)continue
    if(concealed(game,e.owner,target))kernel.march_conceal(rejected-1,e.owner)
    else if(canHit(target))return {target,intercept:choice<0}
  }
}
