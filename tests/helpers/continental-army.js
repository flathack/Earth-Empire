import assert from 'node:assert/strict'
import {command,createGame} from '../../src/sim.js'
import {updateVision,playerView} from '../../src/visibility.js'
import {footprint} from '../../web/construction.js'
import {landPoint} from '../../web/terrain-rules.js'
import {catalogue} from '../../web/army.js'
import {kernel} from '../../web/kernel.js'

// A synthetic initial save, well above the production population cap.
// Use normal placement commands but start with completed buildings so that
// construction speed does not change the workload between runs.
function district(game,town){
  const {owner}=town,player=game.players[owner]
  const worker=game.entities.find(e=>e.type==='villager'&&e.owner===owner)
  const angle=Math.atan2(-town.z,-town.x),c=Math.cos(angle),s=Math.sin(angle)
  function build(kind,x,z,extra={}){
    const error=command(game,owner,{type:'build',kind,x,z,...extra,ids:[worker.id]})
    if(error==='occupied'||error==='position')return false
    assert.equal(error,null,kind+' '+owner+' '+error)
    const site=game.entities.at(-1)
    assert.equal(site.type,kind)
    assert.equal(site.x,x)
    assert.equal(site.z,z)
    site.buildLeft=0
    site.hp=site.maxHp
    delete site.planned
    worker.order=null
    return true
  }
  for(let i=0;i<64;i++){
    const a=i*.5
    if(build('airfield',town.x+32*Math.cos(a)+.011,town.z+32*Math.sin(a)+.123,
      {runway:{version:1,yaw:-(a+Math.PI/2)%Math.PI}}))break
  }
  assert.ok(game.entities.some(e=>e.owner===owner&&e.type==='airfield'))
  // Two residential blocks with a four-metre central street.
  let houses=0
  for(let depth=70;depth<=120&&houses<16;depth+=10)
    for(const offset of [-16,-6,6,16]){
      if(build('house',town.x+c*depth-s*offset,town.z+s*depth+c*offset)&&++houses===16)break
    }
  assert.equal(houses,16)
  // Place the city's older training buildings in their supported epoch.
  const current=player.epoch
  player.epoch=6
  for(const [index,kind] of ['stable','siege','archery'].entries()){
    for(let i=0;i<32;i++){
      const depth=132+14*Math.floor(i/4),offset=[-24,-9,9,24][(index+i)%4]
      if(build(kind,town.x+c*depth-s*offset,town.z+s*depth+c*offset))break
    }
    assert.ok(game.entities.some(e=>e.owner===owner&&e.type===kind))
  }
  player.epoch=current
}

export function continentalArmy(profile,sustained=false){
  const game=createGame(8,{profile,startEpoch:10,stock:'deathmatch',mapType:'generated',terrainKind:3,mapSize:8,seed:42})
  const base=game.entities.find(e=>e.type==='soldier')
  game.entities=game.entities.filter(e=>e.type!=='soldier')
  const towns=game.entities.filter(e=>e.type==='town')
  assert.equal(towns.length,8)
  for(const town of towns)district(game,town)
  const town=towns.find(e=>e.owner===7)
  const center={x:town.x+97,z:town.z+97}
  const obstacles=game.entities.filter(e=>Math.hypot(e.x-center.x,e.z-center.z)<130)
  function clear(x,z){
    return landPoint(game.settings,x,z,.5)&&!obstacles.some(e=>e.type==='airfield'?
      kernel.runway_circle(x-e.x,z-e.z,e.runway.yaw,1,game.aviation):
      Math.hypot(e.x-x,e.z-z)<footprint(e)+.75)
  }
  // Interleave opponents so all eight observers see the front line.
  // Leave enough space between opposing pairs to keep splash damage
  // from ending the firefight before the measurement window closes.
  const extent=sustained?64:44
  if(sustained){
    const unit=catalogue(profile).byId.get('grenade-launcher')
    Object.assign(base,{unit:unit.id,hp:unit.hp,maxHp:unit.hp})
  }
  let pairs=0
  for(let z=-extent;z<=extent&&pairs<1024;z+=sustained?3.8:2.5){
    for(let x=-extent;x<=extent&&pairs<1024;x+=sustained?2.45:1.25){
      const px=center.x+x,pz=center.z+z
      if(!clear(px,pz)||!clear(px,pz+1.1))continue
      const id=game.nextId
      for(let j=0;j<2;j++)game.entities.push({...base,owner:2*(pairs%4)+j,x:px,z:pz+j*1.1,
        id:game.nextId++,cooldown:pairs%20,order:{type:'attack',target:id+1-j}})
      pairs++
    }
  }
  assert.equal(pairs,1024)
  const fog=updateVision(game)
  const view=playerView(game,7,fog[7])
  assert.equal(view.entities.filter(e=>e.type==='soldier').length,2048)
  return {center,start:{version:1,seats:Array(8).fill(null),game,lobby:[0,1,0,1,0,1,0,1],fog}}
}
