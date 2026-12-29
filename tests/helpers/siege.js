import assert from 'node:assert/strict'
import {createGame,command} from '../../src/sim.js'
import {equip} from '../../src/army.js'
import {catalogue} from '../../web/army.js'

export function siege(profile='EE',weapon='trench-mortar',span=10){
  const game=createGame(2,{profile,startEpoch:10,stock:'deathmatch'})
  const find=(type,owner)=>game.entities.find(e=>e.type===type&&e.owner===owner)
  const gun=find('soldier',0),site=find('barracks',1),worker=find('villager',1)
  equip(gun,catalogue(profile).byId.get(weapon))
  Object.assign(gun,{x:20,z:10})
  Object.assign(site,{x:20+span,z:10,hp:90})
  Object.assign(worker,{x:site.x+2.4,z:10})
  assert.equal(command(game,0,{type:'attack',ids:[gun.id],target:site.id}),null)
  return {game,gun,site,worker}
}
