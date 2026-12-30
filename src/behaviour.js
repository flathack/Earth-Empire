import {worldSize} from '../web/terrain-rules.js'
import {footprint} from '../web/construction.js'
import {sightRadius} from '../web/building-stats.js'
import {kernel} from '../web/kernel.js'
import {seesContact} from './visibility.js'

const modes=['retaliate','scout','stand','guard','aggressive']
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
  function check(e){
    if(e.behaviour===undefined)return e.order?.automatic===undefined
    if(e.type!=='soldier'||!valid(game,e.behaviour)||e.behaviour==='retaliate')return false
    const a=e.order
    return a?.automatic===undefined||a.automatic===true&&a.type==='move'&&
      Number.isFinite(a.x)&&Number.isFinite(a.z)&&!!a.guard===(e.behaviour==='guard')&&
      !!a.engage===(e.behaviour!=='scout')
  }
  return (game.entities??[]).every(e=>check(e)&&(!e.passengers||e.passengers.every(check)))
}

export function retreat(game,e,source,legal){
  if(!seesContact(e,source,0,game.settings))return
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

export function automaticPost(e){
  if(e.order||!e.behaviour||e.behaviour==='scout')return
  e.order={type:'move',x:e.x,z:e.z,engage:true,automatic:true,guard:e.behaviour==='guard'}
}

// Soldiers are the dominant contact type. Their footprint does not depend
// on the troop catalogue, its rank or the owner's civilization.
const soldierRadius=footprint({type:'soldier',owner:0})

// The observer uses personal sight. Never use a team's combined map here.
// Only the rectangular prefilter is on the host. Near the world boundary
// keep out-of-bounds contacts for the kernel's clamped visibility cells.
export function chooseContact(game,e,range,hostile,canHit){
  const width=worldSize(game.settings),half=width/2
  const sight=sightRadius(e.type,0,game.forts),span=kernel.march_span(sight,width)
  const {x,z,order}=e
  const left=x-span<=-half?-Infinity:x-span,right=x+span>=half?Infinity:x+span
  const top=z-span<=-half?-Infinity:z-span,bottom=z+span>=half?Infinity:z+span
  let enemies=0
  for(let owner=0;owner<game.players.length;owner++)
    if(hostile(game,e.owner,owner))enemies|=1<<owner
  if(!enemies)return null
  const size=game.entities.length,ptr=kernel.march_contacts(size)
  const rows=new Float64Array(kernel.memory.buffer,ptr,size*4)
  const mode=order.automatic?modes.indexOf(e.behaviour):0
  const contacts=[]
  for(const other of game.entities){
    if(other.z<top||other.z>bottom||other.x<left||other.x>right||
       !other.hp||other.planned||other.owner<0||!(enemies&(1<<other.owner)))continue
    const i=contacts.length*4
    rows[i]=other.x
    rows[i+1]=other.z
    rows[i+2]=other.type==='soldier'?soldierRadius:footprint(other)
    rows[i+3]=other.id===order.target?1:0
    contacts.push(other)
  }
  while(contacts.length){
    const choice=kernel.march_choose(contacts.length,x,z,order.x,order.z,range,sight,width,!!order.guard,mode)
    if(!choice)return null
    const i=Math.abs(choice)-1,target=contacts[i]
    if(canHit(target))return {target,intercept:choice<0}
    rows[4*i+2]=-1
  }
  return null
}
