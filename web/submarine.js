import {kernel} from './kernel.js'

// Combat objects only. Training IDs and surface ships use separate namespaces.
export const hunters=Array.from({length:3},(_,level)=>{
  const read=field=>kernel.sub_field(level,field)
  return {object:read(0),epoch:read(1),hp:read(2),attack:read(3),range:read(4),
    sight:read(5),armor:read(6),reload:read(7),speed:read(8)}
})

export function hunterOrder(profile,epoch,level,refit=false,third=0){
  if(!['EE','AoC'].includes(profile)||!Number.isInteger(epoch)||epoch<1||epoch>15||
    !Number.isInteger(level)||level<0||level>=hunters.length)return null
  const read=field=>kernel.sub_quote(epoch,profile==='AoC',level,refit,third,field)
  const object=read(0)
  if(!object)return null
  const each=read(1)
  return {object,price:{wood:each,iron:each},ticks:read(2),hp:read(3)}
}

// Pass only a currently visible hostile contact. No stale coordinates on loss.
export function hunterStep(boat,target,third=0){
  if(!Number.isInteger(boat.level)||!hunters[boat.level])throw RangeError('Unknown hunter hull')
  const ptr=kernel.hunter_step(boat.level,third,boat.x,boat.z,boat.cooldown??0,
    target?.family??0,target?.x??0,target?.z??0,target?.missileArmor??0)
  const [x,z,cooldown,action,damage]=new Float64Array(kernel.memory.buffer,ptr,5)
  return {x,z,cooldown,action:['drop','approach','reload','fire'][action],damage}
}
