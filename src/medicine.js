import {modified} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'
import {medicalRank} from '../web/medicine.js'
import {scaledHealth} from '../web/building-stats.js'

export function citizenHealth(player){
  return modified(player,'health',kernel.medical_hp(65,medicalRank(player,'citizenCombat')))
}

export function strengthen(game,owner){
  const maximum=citizenHealth(game.players[owner])
  function apply(unit){
    if(unit.hp<=0||!(unit.type==='villager'||unit.type==='dog'))return
    const next=unit.type==='dog'?kernel.medical_hp(unit.maxHp,1):maximum
    unit.hp=scaledHealth(unit.hp,unit.maxHp,next)
    unit.maxHp=next
  }
  for(const e of game.entities){
    if(e.owner!==owner)continue
    apply(e)
    for(const passenger of e.passengers??[])apply(passenger)
  }
}

export function heal(game,treated){
  const sites=game.entities.filter(e=>e.type==='hospital'&&e.hp>0&&!e.buildLeft&&!e.planned)
  if(!sites.length)return
  const patients=game.entities.filter(e=>e.owner>=0&&e.hp>0&&e.hp<e.maxHp&&
    (e.type==='villager'||e.type==='soldier'||e.type==='priest'||e.type==='prophet'||e.type==='dog'))
  if(!patients.length)return
  let levels=0
  for(const [seat,player] of game.players.entries())levels|=medicalRank(player,'healing')<<(4*seat)

  // Both allocations can grow memory. Obtain the views only afterwards.
  const buildings=kernel.care_sites(sites.length)
  const units=kernel.care_patients(patients.length)
  const memory=kernel.memory.buffer
  const positions=new Float64Array(memory,buildings,3*sites.length)
  const owners=new Uint32Array(memory,buildings,6*sites.length)
  for(let i=0;i<sites.length;i++){
    const site=sites[i]
    positions[3*i]=site.x
    positions[3*i+1]=site.z
    owners[6*i+4]=site.owner
  }
  const health=new Float64Array(memory,units,5*patients.length)
  const seats=new Uint32Array(memory,units,10*patients.length)
  for(let i=0;i<patients.length;i++){
    const e=patients[i]
    health[5*i]=e.x
    health[5*i+1]=e.z
    health[5*i+2]=treated?.get(e)??e.hp
    health[5*i+3]=e.maxHp
    seats[10*i+8]=e.owner
  }
  kernel.care_pulse(levels,game.housing>=3)
  for(let i=0;i<patients.length;i++)patients[i].hp=Math.max(patients[i].hp,health[5*i+2])
}
