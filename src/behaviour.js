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

// Target priority is stable in entity order. Aggressive soldiers retain
// their quarry until it dies, ceases to be hostile or leaves their own sight.
export function contactAction(game,e,other,d,home,reach){
  return kernel.behaviour_action(modes.indexOf(e.behaviour),
    seesContact(e,other,0,game.settings),d,home,reach)
}
