import {concealed} from './emissaries.js'
import {kernel} from '../web/kernel.js'
import {isStrategist} from '../web/warriors.js'

const land=new Set(['soldier','villager','dog','priest','prophet'])
function reaches(game,owner,centre,target,hostile){
  return target?.hp>0&&land.has(target.type)&&hostile(game,owner,target.owner)&&
    kernel.cry_reaches(target.x-centre.x,target.z-centre.z)
}
export function battleCry(game,units,target,hostile){
  const [hero]=units
  if(![4,5].includes(game.heroes)||units.length!==1||!hero.hp||!isStrategist(hero.unit))return 'invalid'
  if(hero.cryWait)return 'recovering'
  if(!reaches(game,hero.owner,hero,target,hostile))return 'cryTarget'
  hero.order={type:'cry',target:target.id,left:kernel.cry_delay()}
  hero.cryWait=hero.order.left+kernel.cry_recovery()
  return null
}

function age(unit){
  if(unit.cryWait&&!--unit.cryWait)delete unit.cryWait
  if(unit.shaken&&!--unit.shaken)delete unit.shaken
}

// Expire previous effects after combat. Resolve new cries only after every
// recipient has aged, so entity ordering cannot shorten their duration.
export function cryStep(game,byId,hostile){
  for(const unit of game.entities){
    age(unit)
    if(unit.passengers)for(const passenger of unit.passengers)age(passenger)
  }
  for(const hero of game.entities){
    const order=hero.order
    if(!hero.hp||order?.type!=='cry')continue
    const centre=byId.get(order.target)
    if(!reaches(game,hero.owner,hero,centre,hostile)||concealed(game,hero.owner,centre)){hero.order=null;continue}
    if(--order.left)continue
    hero.order=null
    for(const unit of game.entities){
      if(reaches(game,hero.owner,centre,unit,hostile))unit.shaken=kernel.cry_duration()
    }
  }
}

export function validCry(game,unit,embarked){
  const cast=unit.order?.type==='cry'?unit.order:null
  if(!cast&&unit.cryWait===undefined&&unit.shaken===undefined)return true
  const timer=n=>Number.isSafeInteger(n)&&n>0&&n<=0xffffffff
  if(![4,5].includes(game.heroes)||game.scenario||unit.owner<0||
    unit.cryWait!==undefined&&!timer(unit.cryWait)||unit.shaken!==undefined&&!timer(unit.shaken)||
    cast&&(embarked||!timer(cast.left)||!timer(cast.target)||cast.target===unit.id))return false
  return !!kernel.cry_valid(cast?.left??0,unit.cryWait??0,unit.shaken??0,isStrategist(unit.unit),land.has(unit.type))
}
