import {hunterOrder,hunters} from '../web/submarine.js'
import {thirdWord} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'
import {validNavalCourse} from './transport.js'
import {boatPoint} from '../web/terrain-rules.js'
import {ferryBlock} from '../web/shore-sites.js'
import {population} from '../web/population.js'
import {productionOrder} from '../web/production.js'
import {enqueue} from './production.js'

export function quoteHunter(game,p,refit=false){
  return p&&hunterOrder(game.settings.profile,p.epoch,p.hunterLevel??0,refit,thirdWord(p.civilization?.mask))
}

export function orderHunter(game,owner,units,refit,batch){
  const [site]=units,p=game.players[owner]
  if(![2,3,4].includes(game.submarines)||units.length!==1||site.type!=='navalYard'||site.buildLeft)return 'site'
  const quote=quoteHunter(game,p,refit)
  if(!quote)return 'epoch'
  const blocked=!refit&&ferryBlock(game,site,true)
  if(blocked)return blocked
  const kind=refit?'hunterRefit':'hunter'
  const queued=refit&&game.entities.some(e=>e.owner===owner&&e.queue?.some(job=>job.kind===kind))
  const places=refit?0:1,free=refit?0:population(game,owner).free
  const order=productionOrder(site.queue.length,queued,places,free)
  if(order.reason)return order.reason
  const {price,ticks}=quote
  return enqueue(p,site.queue,order.slot,{kind,left:ticks,total:ticks,paid:price},price,{batch,places,free})
}

export function launchHunter(game,p,ship){
  const {hp}=quoteHunter(game,p)
  if(game.submarines===4)ship.ocean=true
  Object.assign(ship,{hunter:true,hunterLevel:p.hunterLevel??0,cooldown:0,hp,maxHp:hp})
}

export function refitHunters(game,owner){
  const p=game.players[owner]
  p.hunterLevel=(p.hunterLevel??0)+1
  const {hp}=quoteHunter(game,p)
  for(const ship of game.entities){
    if(!ship.hunter||ship.owner!==owner||!ship.hp)continue
    ship.hp=kernel.civic_health(ship.hp,ship.maxHp,hp)
    ship.maxHp=hp
    ship.hunterLevel=p.hunterLevel
  }
}

export function validHunters(game){
  const enabled=game.submarines>=2,pending=new Set()
  for(const p of game.players??[]){
    if(p?.hunterLevel!==undefined&&(!enabled||![1,2].includes(p.hunterLevel)||!quoteHunter(game,p)))return false
  }
  for(const e of game.entities??[]){
    if(e.ocean!==(e.hunter&&game.submarines===4?true:undefined))return false
    const p=game.players[e.owner]
    if(e.passengers?.some(u=>u?.hunter!==undefined||u?.hunterLevel!==undefined))return false
    if(e.hunter!==undefined||e.hunterLevel!==undefined){
      const quote=enabled&&quoteHunter(game,p)
      if(!quote||e.type!=='boat'||e.hunter!==true||e.hunterLevel!==(p.hunterLevel??0)||
        e.transport!==undefined||e.warRaft!==undefined||e.level!==undefined||e.passengers!==undefined||
        e.load||e.maxHp!==quote.hp||!(e.hp>0&&e.hp<=quote.hp)||!boatPoint(game.settings,e.x,e.z)||
        !Number.isInteger(e.cooldown)||e.cooldown<0||e.cooldown>hunters[e.hunterLevel].reload)return false
      const a=e.order
      if(a&&!(a.type==='move'&&boatPoint(game.settings,a.x,a.z)||
        a.type==='attack'&&Number.isSafeInteger(a.target)&&a.target>0&&a.target!==e.id))return false
      if(game.submarines>=3){
        if(!validNavalCourse(game,e))return false
      }else if(a?.path!==undefined&&(!Array.isArray(a.path)||!a.path.every(v=>v&&boatPoint(game.settings,v.x,v.z))))return false
    }
    for(const job of e.queue??[]){
      const refit=job?.kind==='hunterRefit'
      if(!refit&&job?.kind!=='hunter'){
        if(e.type==='navalYard')return false
        continue
      }
      const quote=enabled&&quoteHunter(game,p,refit)
      if(!quote||e.type!=='navalYard'||e.buildLeft||job.unit!==undefined||refit&&pending.has(e.owner)||
        job.total!==quote.ticks||!Number.isInteger(job.left)||job.left<1||job.left>job.total||
        job.paid?.wood!==quote.price.wood||job.paid.iron!==quote.price.iron||Object.keys(job.paid).length!==2)return false
      if(refit)pending.add(e.owner)
    }
  }
  return true
}
