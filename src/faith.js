import {concealed} from './emissaries.js'
import {buildTicks} from '../web/construction.js'
import {isHero} from '../web/warriors.js'
import {babelTargets} from '../web/wonder-effects.js'
import {kernel} from '../web/kernel.js'
import {conversionDelay} from '../web/civilizations.js'
import {wardAt,targetedSpell,fireClass,statusSpell,susceptible,hurricaneOf,waterCourse,invocationTarget,validCentre,faithRank,faithHealth,faithRange,specialist,near,templeRadius,disasters,patterns} from '../web/faith.js'
import {isFort} from '../web/forts.js'
import {buildingHealth,scaledHealth,isBuilding} from '../web/building-stats.js'
import {worldSize} from '../web/terrain-rules.js'
export {validCentre} from '../web/faith.js'
import {population,populationCost} from '../web/population.js'
import {protectedByUniversity} from '../web/research.js'
import {catalogue} from '../web/army.js'
import {levels} from '../web/attributes.js'
import {equip} from './army.js'

const convertible=new Set(['stable','barracks','archery','siege','house','university','temple','hospital'])
export function updateClergy(game,owner,tech){
  const type=tech.priestHp?'priest':tech.prophetHp?'prophet':null
  if(!type&&!tech.conversionCooldown)return
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(e.type===type){
      const hp=faithHealth(game.players[owner],type)
      e.hp=scaledHealth(e.hp,e.maxHp,hp)
      e.maxHp=hp
    }
    if(tech.conversionCooldown&&e.type==='priest'){
      e.cooldown=Math.max(e.order?.type==='convert'?e.order.left:0,
        e.cooldown-kernel.faith_recovery(false,false)+kernel.faith_recovery(false,true))
    }
  }
}

function eligible(game,caster,target,hostile){
  if(!target?.hp||target.passengers?.length||isHero(target.unit)||target.planned||target.buildLeft||!hostile(game,caster.owner,target.owner))return false
  const p=game.players[caster.owner]
  const category=target.type==='soldier'?1:target.type==='priest'?2:convertible.has(target.type)?3:0
  return near(caster,target,faithRange(p,'priest'))&&
    kernel.faith_permit(category,p.tech.includes('conversionTarget1'),p.tech.includes('conversionTarget2'),
      population(game,caster.owner).free,populationCost(target.unit))&&!protectedByUniversity(game,target)
}

export function cast(game,units,cmd,target,hostile){
  const [e]=units,p=game.players[e.owner]
  const prophet=cmd.type!=='convert'
  if(!game.faith||units.length!==1||!e.hp||e.type!==(prophet?'prophet':'priest'))return 'invalid'
  const field=hurricaneOf(game,e)
  if(cmd.type==='steer'){
    if(!field||!waterCourse(game,field,cmd))return 'target'
    field.destination={x:cmd.x,z:cmd.z}
    return null
  }
  if(field&&cmd.kind==='hurricane')return 'recovering'
  if(e.cooldown)return 'recovering'
  let left
  if(prophet){
    left=kernel.faith_delay(true)
    const {x,z,kind}=cmd
    if(!disasters.includes(kind)||!invocationTarget(game,e,targetedSpell(game,kind)?target:cmd,kind))return 'target'
    const power=kernel.faith_spend(e.power,disasters.indexOf(kind))
    if(power<0)return 'power'
    e.power=power
    e.order=targetedSpell(game,kind)?{type:'invoke',kind,target:target.id,left}:{type:'invoke',kind,x,z,left}
  }else{
    if(!eligible(game,e,target,hostile))return 'conversion'
    left=conversionDelay(game.players[target.owner])
    e.order={type:'convert',target:target.id,left}
    // Another priest may take the target before this order resolves.
    if(left>kernel.faith_delay(false))e.order.defender=target.owner
  }
  e.cooldown=left+kernel.faith_recovery(prophet,p.tech.includes('conversionCooldown1'))
  return null
}

function convert(game,owner,target){
  const p=game.players[owner]
  const previous=game.players[target.owner]
  delete target.cover
  delete target.insured
  target.owner=owner
  delete target.facing
  delete target.shot
  if(target.type==='soldier'){
    target.order=null
    const unit=catalogue(game.settings.profile).byId.get(target.unit)
    if(unit)equip(target,unit,levels(game.settings.profile,p,unit),p)
  }else{
    let hp
    if(target.type==='priest'){
      target.order=null
      hp=faithHealth(p,target.type)
    }else{
      // Do not transfer another player's paid orders or private rally point.
      target.queue=[]
      delete target.rally
      hp=buildingHealth(target.type,p,game.forts)
      // Only finished sites can change ownership. Keep the saved duration
      // consistent with the new seat without adding fields to starting sites.
      if(target.buildTotal!==undefined&&(previous?.civilization?.version>=18||p.civilization?.version>=18))
        target.buildTotal=buildTicks(target.type,p,game.forts)
      for(const unit of game.entities)if(unit.order?.type==='repair'&&unit.order.target===target.id)unit.order=null
    }
    target.hp=scaledHealth(target.hp,target.maxHp,hp)
    target.maxHp=hp
  }
}

function writeWards(game,wards){
  if(!wards.length)return 0
  const buf=new Float64Array(kernel.memory.buffer,kernel.faith_wards_buffer(wards.length),4*wards.length)
  for(let i=0;i<wards.length;i++){
    const w=wards[i],b=4*i
    buf[b]=w.owner
    buf[b+1]=w.x
    buf[b+2]=w.z
    buf[b+3]=templeRadius(game.players[w.owner])
  }
  return wards.length
}

// Resolve in stable entity order after movement. Every conversion rechecks
// the target and current capacity, including earlier completions this tick.
export function faithStep(game,byId,hostile){
  let wards
  const activeWards=()=>wards??=game.entities.filter(w=>w.type==='temple'&&w.hp&&!w.buildLeft&&!w.planned)
  function protectedUnit(e){
    return activeWards().some(w=>(game.faith>=3||w.owner===e.owner)&&near(e,w,templeRadius(game.players[w.owner])))
  }
  if(game.faith>=6)advanceStatuses(game,activeWards)
  for(const e of game.entities){
    if(!specialist(e.type)||!e.hp)continue
    if(e.type==='prophet'&&game.tick%10===0)e.power=kernel.faith_regenerate(e.power,faithRank(game.players[e.owner],'prophetHp'))
    const a=e.order
    if(a?.type!=='convert'&&a?.type!=='invoke')continue
    const target=byId.get(a.target)
    const allowed=!concealed(game,e.owner,target)&&(a.type==='invoke'?!targetedSpell(game,a.kind)||invocationTarget(game,e,target,a.kind):eligible(game,e,target,hostile))
    a.left=kernel.faith_progress(a.left,allowed)
    if(a.left>0)continue
    e.order=null
    if(a.left<0)continue
    if(a.type==='convert'){
      const candidates=babelTargets(game,e,target,hostile)
      convert(game,e.owner,target)
      let extra=0
      for(const other of candidates){
        if(!kernel.wonder_babel(other.x-target.x,other.z-target.z,extra))break
        if(!eligible(game,e,other,hostile))continue
        convert(game,e.owner,other)
        extra++
      }
    }else{
      const {x,z,kind}=a
      // Check the actual centre after the delay, including any new or hidden
      // wards. Energy was reserved at issue and the cooldown is unchanged.
      if(wardAt(game,e.owner,targetedSpell(game,kind)?target:a,null,true))continue
      if(kind==='storm'&&game.faith>=7){
        if(!protectedUnit(target))target.burning=kernel.fire_clock()
        continue
      }
      if(statusSpell(kind)){
        if(kind==='plague')afflict(target,kind,protectedUnit)
        else for(const unit of game.entities){
          if(susceptible(unit)&&near(unit,a,patterns[kind].radius))afflict(unit,kind,protectedUnit)
        }
        continue
      }
      game.disasters??=[]
      game.disasters.push({x,z,kind,...(kind==='hurricane'?{caster:e.id}:{}),owner:e.owner,next:game.tick+(kind==='volcano'?10:0),left:patterns[kind].pulses})
    }
  }
  if(game.faith>=7)advanceFires(game,activeWards)
  if(!game.disasters)return
  for(const field of game.disasters){
    if(field.kind==='hurricane'&&field.destination){
      const {x,z}=field.destination,dx=x-field.x,dz=z-field.z
      const t=kernel.hurricane_step(dx,dz)
      const point=t===1?{x,z}:{x:field.x+t*dx,z:field.z+t*dz}
      if(waterCourse(game,field,point))Object.assign(field,point)
      else delete field.destination
      if(t===1)delete field.destination
    }
  }
  if(game.disasters.some(f=>f.next===game.tick))advanceDisasters(game,activeWards,hostile)
  game.disasters=game.disasters.filter(f=>f.left)
  if(!game.disasters.length)delete game.disasters
}

function advanceDisasters(game,activeWards,hostile){
  const fields=game.disasters,units=game.entities
  const wardCount=writeWards(game,activeWards())
  const fSize=8+6*fields.length
  const fBuf=new Float64Array(kernel.memory.buffer,kernel.faith_fields_buffer(fields.length),fSize)
  const seats=Math.min(8,game.players.length)
  for(let a=0;a<8;a++){
    let mask=0
    if(a<seats)for(let b=0;b<seats;b++)if(hostile(game,a,b))mask|=1<<b
    fBuf[a]=mask
  }
  for(let i=0;i<fields.length;i++){
    const f=fields[i],b=8+6*i
    fBuf[b]=disasters.indexOf(f.kind)
    fBuf[b+1]=f.owner
    fBuf[b+2]=f.x
    fBuf[b+3]=f.z
    fBuf[b+4]=f.next
    fBuf[b+5]=f.left
  }
  const uSize=6*units.length
  const uBuf=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(uSize),uSize)
  for(let i=0;i<units.length;i++){
    const e=units[i],b=6*i
    uBuf[b]=e.owner
    uBuf[b+1]=e.x
    uBuf[b+2]=e.z
    uBuf[b+3]=e.hp
    uBuf[b+4]=e.planned?1:0
    uBuf[b+5]=e.type==='boat'?3:isFort(e.type)?2:isBuilding(e.type)?1:0
  }
  const half=fields.some(f=>f.kind==='volcano'&&f.next===game.tick)?worldSize(game.settings)/2:50
  kernel.faith_disasters_run(game.faith,game.tick,half,wardCount,fields.length,units.length)
  const fOut=new Float64Array(kernel.memory.buffer,kernel.faith_fields_buffer(fields.length),fSize)
  for(let i=0;i<fields.length;i++){
    const f=fields[i],b=8+6*i
    f.next=fOut[b+4]
    f.left=fOut[b+5]
  }
  const uOut=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(uSize),uSize)
  for(let i=0;i<units.length;i++)units[i].hp=uOut[6*i+3]
}

// Take a snapshot before spreading. A new neighbour cannot light a second
// building in this same pulse, regardless of entity order.
function advanceFires(game,activeWards){
  const units=game.entities
  if(!units.some(e=>e.burning))return
  const wardCount=writeWards(game,activeWards())
  const size=6*units.length
  const buf=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(size),size)
  for(let i=0;i<units.length;i++){
    const e=units[i],b=6*i
    buf[b]=e.owner
    buf[b+1]=e.x
    buf[b+2]=e.z
    buf[b+3]=e.hp
    buf[b+4]=fireClass(e)
    buf[b+5]=e.burning??0
  }
  kernel.faith_fires_run(game.faith,wardCount,units.length)
  const out=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(size),size)
  for(let i=0;i<units.length;i++){
    const e=units[i],b=6*i
    e.hp=out[b+3]
    const left=out[b+5]
    if(left)e.burning=left
    else delete e.burning
  }
}

function afflict(unit,kind,protectedUnit){
  if(!susceptible(unit)||unit.affliction?.kind==='plague'||protectedUnit(unit))return
  unit.affliction={kind,left:kernel.affliction_ticks(disasters.indexOf(kind))}
}

function advanceStatuses(game,activeWards){
  const units=game.entities
  if(!units.some(e=>e.affliction))return
  const wardCount=writeWards(game,activeWards())
  const size=8*units.length
  const buf=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(size),size)
  for(let i=0;i<units.length;i++){
    const e=units[i],b=8*i,status=e.affliction
    buf[b]=e.owner
    buf[b+1]=e.x
    buf[b+2]=e.z
    buf[b+3]=e.hp
    buf[b+4]=e.maxHp
    buf[b+5]=susceptible(e)?1:0
    buf[b+6]=status?disasters.indexOf(status.kind):0
    buf[b+7]=status?.left??0
  }
  kernel.faith_statuses_run(game.faith,wardCount,units.length)
  const out=new Float64Array(kernel.memory.buffer,kernel.faith_units_buffer(size),size)
  for(let i=0;i<units.length;i++){
    const e=units[i],b=8*i
    e.hp=out[b+3]
    const kind=out[b+6],left=out[b+7]
    if(kind&&left)e.affliction={kind:disasters[kind],left}
    else delete e.affliction
  }
}

export function validFaith(game){
  const validTime=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max
  // An interrupted order loses its target, but keeps its original cooldown.
  const longest=game.players.reduce((n,p)=>Math.max(n,conversionDelay(p)),kernel.faith_delay(false))
  const priestCooldown=longest+kernel.faith_recovery(false,false)
  const casters=new Set()
  function validCourse(f){
    if(f.kind!=='hurricane')return f.destination===undefined&&f.caster===undefined
    if(!Number.isSafeInteger(f.caster)||f.caster<1||f.caster>=game.nextId||casters.has(f.caster))return false
    casters.add(f.caster)
    // An already summoned field persists after the prophet dies.
    const e=game.entities.find(e=>e?.id===f.caster)
    if(e&&(e.type!=='prophet'||e.owner!==f.owner))return false
    return f.destination===undefined||!!f.destination&&waterCourse(game,f,f.destination)
  }
  if(game.disasters!==undefined&&(!game.faith||!Array.isArray(game.disasters)||
    !game.disasters.every(f=>f&&!targetedSpell(game,f.kind)&&!statusSpell(f.kind)&&disasters.includes(f.kind)&&validCentre(game,f)&&validCourse(f)&&
      Number.isInteger(f.owner)&&game.players[f.owner]&&validTime(f.next-game.tick,10)&&
      validTime(f.left,patterns[f.kind].pulses-(f.kind==='volcano'?0:1)))))return false
  for(const e of game.entities){
    if(!e)return false
    if(Array.isArray(e.passengers)&&e.passengers.some(u=>u?.burning!==undefined||u?.affliction!==undefined))return false
    if(e.burning!==undefined&&(!(game.faith>=7)||!fireClass(e)||!validTime(e.burning,kernel.fire_clock()-1)))return false
    if(e.affliction!==undefined&&(!(game.faith>=6)||!susceptible(e)||!statusSpell(e.affliction?.kind)||
      !validTime(e.affliction.left,kernel.affliction_ticks(disasters.indexOf(e.affliction.kind)))))return false
    const a=e.order,player=game.players[e.owner]
    if(e.type==='temple'&&(!game.faith||!player?.tech||!Array.isArray(e.queue)))return false
    if(specialist(e.type)){
      if(!game.faith||!player?.tech||!Number.isInteger(e.owner)||!(e.hp>0&&e.hp<=e.maxHp)||
        e.maxHp!==faithHealth(player,e.type)||!validTime(e.cooldown+1,e.type==='prophet'?41:priestCooldown+1))return false
      if(e.type==='prophet'&&!validTime(e.power+1,101))return false
      if(a&&!['move','convert','invoke'].includes(a.type))return false
    }
    if(a?.type==='invoke'){
      if(e.type!=='prophet'||!disasters.includes(a.kind)||!validTime(a.left,10)||a.left>e.cooldown)return false
      if(targetedSpell(game,a.kind)){
        if(!(game.faith>=6)||!Number.isSafeInteger(a.target)||a.target<1||a.target>=game.nextId)return false
      }else if(!validCentre(game,a)||!near(e,a,faithRange(player,'prophet')))return false
    }
    if(a?.type==='convert'){
      let delay=kernel.faith_delay(false)
      if(a.defender!==undefined){
        if(!Number.isInteger(a.defender)||a.defender===e.owner||!game.players[a.defender])return false
        delay=conversionDelay(game.players[a.defender])
        if(delay<=kernel.faith_delay(false))return false
      }
      if(e.type!=='priest'||!validTime(a.left,delay)||a.left>e.cooldown||e.cooldown>a.left+kernel.faith_recovery(false,false)||
        !Number.isInteger(a.target)||a.target===e.id)return false
    }
  }
  return true
}
