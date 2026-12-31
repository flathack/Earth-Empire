import {kernel} from '../web/kernel.js'
import {lowWord,thirdWord} from '../web/civilizations.js'
import {marineCommand} from './fishing.js'
import {finish} from './production.js'

const hull={boat:finish.fishing,transport:finish.ferry,warRaft:finish.fleet}
const levelKey={[finish.fishing]:'boatLevel',[finish.ferry]:'ferryLevel',[finish.fleet]:'frigateLevel'}

export function dockQuote(game,p,kind){
  const tag=hull[kind]
  const ptr=kernel.fleet_quote(tag,p.epoch,game.settings.profile==='AoC',p[levelKey[tag]]??0)
  const [wood,food,iron,ticks]=new Uint32Array(kernel.memory.buffer,ptr,4)
  if(!wood)return null
  const paid={wood}
  if(food)paid.food=food
  if(iron)paid.iron=iron
  return {paid,ticks}
}

function hullHealth(game,p,tag,level){
  const mask=p.civilization?.mask
  return kernel.fleet_hp(tag,level,game.transport,lowWord(mask),thirdWord(mask))
}

export function launch(game,p,ship,kind){
  const tag=hull[kind],level=p[levelKey[tag]]??0
  const hp=hullHealth(game,p,tag,level)
  if(tag===finish.fleet){
    Object.assign(ship,{warRaft:true,cooldown:0,hp,maxHp:hp})
    if(level)ship.frigateLevel=level
  }else if(tag===finish.ferry){
    Object.assign(ship,{transport:true,passengers:[],hp,maxHp:hp})
  }else if(level||p.civilization){
    Object.assign(ship,{hp,maxHp:hp,level})
  }
}

export function refitFleet(game,owner,tag=finish.fleet){
  const p=game.players[owner],key=levelKey[tag]
  const level=(p[key]??0)+1
  p[key]=level
  const max=hullHealth(game,p,tag,level)
  for(const ship of game.entities){
    if(ship.type!=='boat'||ship.hunter)continue
    const type=ship.warRaft?finish.fleet:ship.transport?finish.ferry:finish.fishing
    const hp=kernel.fleet_refit(owner,tag,max,ship.owner,type,ship.hp,ship.maxHp)
    if(!hp)continue
    ship.hp=hp
    ship.maxHp=max
    if(tag===finish.fishing){
      ship.level=level
      // The first motor refit changes the required clearance mid-voyage.
      const order=ship.order
      if(level===3&&game.fishing>=3&&order){
        if(order.type==='move'){
          if(marineCommand([ship],order,null,game.settings,game.fishing,game.entities))ship.order=null
        }else{
          delete order.path
          delete order.portX
          delete order.portZ
        }
      }
    }
    if(tag===finish.fleet)ship.frigateLevel=level
  }
}
