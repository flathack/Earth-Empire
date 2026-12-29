import {buildingHealth} from '../web/building-stats.js'
import {round} from './damage.js'
import {civic,isDepot,staffCount,marginalBonus} from '../web/civic.js'

export function populate(worker,site,player){
  worker.order=null
  const spec=civic[site.type]
  if(staffCount(site)>=spec.max)return
  site.staff=staffCount(site)+1
  worker.hp=0
  if(site.staff===spec.max&&spec.next){
    site.type=spec.next
    const hp=buildingHealth(site.type,player)
    site.hp=Math.max(1,Math.round(hp*site.hp/site.maxHp))
    site.maxHp=hp
  }
}

export function nearestDepot(game,worker){
  let nearest,dist=Infinity
  for(const site of game.entities){
    if(site.owner!==worker.owner||!site.hp||site.buildLeft||!isDepot(site.type))continue
    const d=(worker.x-site.x)**2+(worker.z-site.z)**2
    if(d<dist){dist=d;nearest=site}
  }
  return nearest
}

export function deposit(player,worker,site,source){
  const resource=worker.resource
  player[resource]+=worker.load
  // Only award source-specific bonuses for an actual delivery from that
  // source. Old saves have no staff state until the first staffing order.
  if(!site.staff||!source||source.id!==worker.source)return
  if((source.x-site.x)**2+(source.z-site.z)**2>20)return
  if(site.type==='granary'){
    if(source.type!=='farm'||source.granary!==site.id||resource!=='food')return
  }else if(!['gold','iron','stone'].includes(resource)||source.type!==resource)return
  const factor=Math.fround(1+marginalBonus(site)/1000)
  player[resource]+=round(Math.fround(worker.load*factor),'nearest')-worker.load
}
