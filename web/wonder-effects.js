import {wonderRevision} from './wonders.js'
import {kernel} from './kernel.js'
import {isBuilding} from './building-stats.js'
import {fortIshtar,fortScale} from './forts.js'
import {friendly,mutual} from './diplomacy.js'
import {boatPoint,worldSize,isGenerated,hasWater} from './terrain-rules.js'

const complete=e=>e.hp>0&&!e.planned&&!e.buildLeft&&!e.remembered
const people=new Set(['soldier','villager','boat','priest','prophet'])
const forts=new Set(['tower','wall','gate'])
const hidden=()=>false

export function wonderStep(game){
  if(!wonderRevision(game.wonders))return
  let temples=0,gates=0,boosted=false
  for(const e of game.entities){
    if(e.ishtarBase!==undefined)boosted=true
    if(e.type==='zeus'&&complete(e))temples|=1<<e.owner
    if(e.type==='ishtar'&&complete(e))gates|=1<<e.owner
  }
  if(!gates&&(!temples||game.tick%10)&&!boosted)return
  const tournament=game.settings?.moraleMode==='tournament'
  const revision=game.forts??0
  for(const e of game.entities){
    if(e.owner<0||!complete(e))continue
    if(forts.has(e.type)){
      const enabled=!!(gates&(1<<e.owner))
      if(enabled===(e.ishtarBase!==undefined))continue
      const base=e.ishtarBase??e.maxHp
      const maximum=enabled?fortIshtar(base,tournament,revision):base
      e.hp=fortScale(e.hp,e.maxHp,maximum,revision)
      e.maxHp=maximum
      if(enabled)e.ishtarBase=base
      else delete e.ishtarBase
    }else if(people.has(e.type)&&(temples&(1<<e.owner))){
      e.hp=kernel.wonder_zeus(game.tick%10,e.hp,e.maxHp)
      for(const passenger of e.passengers??[]){
        passenger.hp=kernel.wonder_zeus(game.tick%10,passenger.hp,passenger.maxHp)
      }
    }
  }
}

export function babelTargets(game,priest,target,hostile){
  if(!wonderRevision(game.wonders)||target.type!=='soldier'||
    !game.entities.some(e=>e.type==='babel'&&e.owner===priest.owner&&complete(e)))return []
  const distance=e=>(target.x-e.x)**2+(target.z-e.z)**2
  return game.entities.filter(e=>e!==target&&e.type==='soldier'&&complete(e)&&
    hostile(game,priest.owner,e.owner)&&kernel.wonder_babel(e.x-target.x,e.z-target.z,0))
    .sort((a,b)=>distance(a)-distance(b)||a.id-b.id)
}

export function populationDelta(game,owner){
  if(!wonderRevision(game.wonders))return 0
  // Player views include only the server-computed capacity shift. Hidden
  // buildings must not be sent to the client for these calculations.
  if(game.populationShift!==undefined)return game.populationShift
  let seats=0,active=0,holders=0,rivals=0
  for(const [i,p] of game.players.entries()){
    if(game.roles&&!['human','computer'].includes(game.roles[i]))continue
    seats++
    if(!p||p.resigned)continue
    active|=1<<i
    if(!mutual(game,owner,i))rivals|=1<<i
  }
  if(!(active&(1<<owner)))return 0
  for(const e of game.entities)if(e.type==='colosseum'&&complete(e))holders|=1<<e.owner
  return kernel.wonder_population(game.settings?.worldLimit??0,seats,owner,holders&active,rivals)
}

export const pharosRadius=()=>kernel.wonder_pharos_radius()

// Build once for the frame. Only exact objects are granted public sight,
// never an entire cell around a building or a ship's private passenger list.
export function wonderObserver(game,owner){
  if(!wonderRevision(game.wonders)||game.players[owner]?.resigned||
    game.roles&&!['human','computer'].includes(game.roles[owner]))return hidden
  const lights=[]
  let library=false
  for(const site of game.entities){
    if(site.owner!==owner||!complete(site))continue
    if(site.type==='alexandria')library=true
    if(site.type==='pharos')lights.push(site)
  }
  if(!library&&!lights.length)return hidden
  return e=>{
    if(!e||e.owner===owner||e.planned||!(e.hp>0))return false
    if(library&&e.owner>=0&&kernel.wonder_alexandria(!friendly(game,owner,e.owner),
      isBuilding(e.type)||forts.has(e.type),!e.buildLeft))return true
    if(!lights.length||!lights.some(light=>kernel.wonder_pharos(e.x-light.x,e.z-light.z)))return false
    return e.type==='boat'||e.type==='fish'||boatPoint(game.settings,e.x,e.z)
  }
}

export const wonderSight=(game,owner,e)=>wonderObserver(game,owner)(e)

// A lighthouse is stationary. Cache its water footprint by site identity,
// outside the saved state. Do not retain an active WASM terrain or pointer.
const waterCells=new WeakMap()
function illuminated(site,settings){
  const cached=waterCells.get(site)
  if(cached&&cached.settings===settings&&cached.x===site.x&&cached.z===site.z)return cached.cells
  const cells=[],generated=isGenerated(settings),scale=worldSize(settings)/100
  for(let i=0;i<10000;i++){
    const x=(i%100-49.5)*scale,z=(Math.floor(i/100)-49.5)*scale
    if(!kernel.wonder_pharos(site.x-x,site.z-z))continue
    if(generated?kernel.terrain_surface(x,z,0,true):boatPoint(settings,x,z))cells.push(i)
  }
  waterCells.set(site,{settings,x:site.x,z:site.z,cells})
  return cells
}

// Terrain only, after server-side object filtering. Never reuse the outgoing
// view as a source of general targeting rights or persisted exploration.
export function pharosTerrain(game,player,vision){
  if(!wonderRevision(game.wonders)||!hasWater(game.settings))return vision
  let mask
  for(const site of game.entities){
    if(site.owner!==player||site.type!=='pharos'||!complete(site))continue
    for(const i of illuminated(site,game.settings)){
      if(vision[i]!=='0')continue
      mask??=vision.split('')
      mask[i]='1'
    }
  }
  return mask?mask.join(''):vision
}
