import {kernel} from './kernel.js'
import {mutual} from './diplomacy.js'
import {entitySight} from './building-stats.js'
import {isPlayerRole} from './population.js'

export const phase=p=>typeof p.phase==='string'?p.phase:Object.keys(p.phase)[0]
export const airborne=p=>p.hp>0&&['Patrol','Return','Waiting'].includes(phase(p))
export function aircraft(game){
  const rows=[]
  if(game.aviation>=2)game.wings?.forEach((state,owner)=>{
    if(!state)return
    state.wing.planes.forEach((plane,id)=>{
      if(!airborne(plane))return
      const [x,z]=plane.position
      rows.push({owner,id:plane.id??id,level:state.wing.level,x,z,hp:plane.hp,facing:state.facing[id]})
    })
  })
  return rows
}

export function sources(game,player,entities,sight,add){
  if(game.wings)for(const e of aircraft(game)){
    if(mutual(game,player,e.owner))add(e.x,e.z,kernel.fighter_stat(e.level,5))
  }
  for(const e of entities){
    if(e.owner<0||!(e.hp>0)||e.planned)continue
    if(game.roles&&!isPlayerRole(game.roles[e.owner]))continue
    if(mutual(game,player,e.owner))
      add(e.x,e.z,entitySight(e,sight[e.owner],game.forts,game.players[e.owner],game.tick))
  }
}
