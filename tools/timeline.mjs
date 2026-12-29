import {isBuilding} from '../web/building-stats.js'

// Observe only completed steps. An accepted order does not prove a citizen
// delivered a load, a building was finished or a technology was acquired.
export function timeline(log){
  const initial=log.initial.game
  const existing=new Set(initial.entities.map(e=>e.id))
  const loads=new Map(initial.entities.filter(e=>e.load).map(e=>[e.id,e.load]))
  const seats=initial.players.map((p,i)=>({
    seat:i+1,startEpoch:p.epoch,firstLoad:null,firstDelivery:null,
    firstBuilding:null,firstRecruit:null,firstResearch:null,firstAdvance:null,
    firstAttackOrder:log.orders.find(o=>o.player===i&&o.cmd.type==='attack')?.tick??null
  }))
  function observe({tick,players,entities}){
    for(const e of entities){
      const row=seats[e.owner]
      if(!row)continue
      if(e.type==='villager'){
        if(e.load)row.firstLoad??=tick
        if(loads.get(e.id)>0&&e.load===0)row.firstDelivery??=tick
        loads.set(e.id,e.load)
      }
      if(existing.has(e.id)||e.planned||e.buildLeft)continue
      if(isBuilding(e.type))row.firstBuilding??=tick
      else if(e.type==='villager'||e.type==='soldier')row.firstRecruit??=tick
    }
    players.forEach((p,i)=>{
      const row=seats[i],start=initial.players[i]
      if(p.epoch>start.epoch)row.firstAdvance??=tick
      if((p.tech?.length??0)>(start.tech?.length??0)||p.researched&&!start.researched)
        row.firstResearch??=tick
    })
  }
  return {observe,seats}
}
