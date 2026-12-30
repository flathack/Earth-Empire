import {createGame} from '../../src/sim.js'
import {equip} from '../../src/army.js'
import {catalogue} from '../../web/army.js'

export function convoy(profile,revision=3){
  const game=createGame(2,{profile,startEpoch:6,stock:'deathmatch'})
  game.transport=revision
  const ship={id:game.nextId++,owner:0,type:'boat',transport:true,passengers:[],
    x:-24,z:-1.6,hp:240,maxHp:240,order:null,cooldown:0}
  const soldier=game.entities.find(e=>e.owner===0&&e.type==='soldier')
  const citizen=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const roster=['chariot-archer','cavalry-archer','elephant-archer','bowman',null,null,null,null]
  const units=roster.map((kind,i)=>{
    const unit={...(kind?soldier:citizen),id:game.nextId++,x:-27+i*.85,z:-5,order:null}
    if(kind)equip(unit,catalogue(profile).byId.get(kind))
    return unit
  })
  game.entities.push(ship,...units)
  return {game,ship,units}
}
