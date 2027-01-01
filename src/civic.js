import {haulSites} from './haul.js'
import {buildingHealth} from '../web/building-stats.js'
import {kernel} from '../web/kernel.js'
import {civic,isDepot,staffCount} from '../web/civic.js'

export function populate(worker,site,player){
  worker.order=null
  const spec=civic[site.type]
  const count=staffCount(site)
  const next=kernel.civic_accept(spec.object,count)
  if(!next)return
  site.staff=count+1
  delete worker.insured
  worker.hp=0
  if(next!==spec.object){
    site.type=spec.next
    const hp=buildingHealth(site.type,player)
    site.hp=kernel.civic_health(site.hp,site.maxHp,hp)
    site.maxHp=hp
  }
}

export function nearestDepot(game,worker,blocked){
  const sites=[]
  for(const site of game.entities){
    if(site.owner!==worker.owner||!site.hp||site.buildLeft||!isDepot(site.type)||blocked?.has(site.id))continue
    sites.push(site)
  }
  if(sites.length<2)return sites[0]
  haulSites(sites)
  return sites[kernel.haul_depot(worker.x,worker.z)]
}

// Source/cargo tags used by earth-sim. Resolve identity links here, before
// passing the two positions and the load to the numerical rule.
const goods={gold:1,iron:2,stone:3,food:4,farm:5}
export function deposit(player,worker,site,source,housing=0){
  const resource=worker.resource
  const linked=source&&source.id===worker.source&&
    (source.type!=='farm'||source.granary===site.id)
  const delivery=housing>=5&&site.housing===2?kernel.continental_delivery:kernel.civic_delivery
  const amount=linked?delivery(civic[site.type].object,site.staff??0,
    goods[resource]??0,goods[source.type]??0,source.x-site.x,source.z-site.z,worker.load,housing>=6):worker.load
  player[resource]+=amount
}
