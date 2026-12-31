import {concealed} from './emissaries.js'
import {kernel} from '../web/kernel.js'
import {isStrategist} from '../web/warriors.js'

const HEADER=8,STRIDE=8
const land=new Set(['soldier','villager','dog','priest','prophet'])
const issueErrors=[null,'invalid','recovering','cryTarget']

export function battleCry(game,units,target,hostile){
  const [hero]=units
  const targetOk=!!(target?.hp>0&&land.has(target.type)&&hostile(game,hero.owner,target.owner))
  const code=kernel.cry_issue(game.heroes??0,units.length===1,!!hero?.hp,isStrategist(hero?.unit),
    hero?.cryWait??0,targetOk,targetOk?target.x-hero.x:0,targetOk?target.z-hero.z:0)
  if(code)return issueErrors[code]
  hero.order={type:'cry',target:target.id,left:kernel.cry_delay()}
  hero.cryWait=hero.order.left+kernel.cry_recovery()
  return null
}

// Expire previous effects after combat. Resolve new cries only after every
// recipient has aged, so entity ordering cannot shorten their duration.
export function cryStep(game,byId,hostile){
  let active=false
  for(const unit of game.entities){
    if(unit.cryWait||unit.shaken||unit.order?.type==='cry'||
      unit.passengers?.some(p=>p.cryWait||p.shaken)){active=true;break}
  }
  if(!active)return
  const rows=[],indexOf=new Map()
  for(const unit of game.entities){
    indexOf.set(unit.id,rows.length)
    rows.push({unit,passenger:false})
    if(unit.passengers)for(const p of unit.passengers)rows.push({unit:p,passenger:true})
  }
  const n=rows.length,size=HEADER+STRIDE*n
  const buf=new Float64Array(kernel.memory.buffer,kernel.cry_buffer(n),size)
  const seats=Math.min(8,game.players?.length??game.teams?.length??8)
  for(let a=0;a<8;a++){
    let mask=0
    if(a<seats)for(let b=0;b<seats;b++)if(hostile(game,a,b))mask|=1<<b
    buf[a]=mask
  }
  for(let i=0;i<n;i++){
    const {unit,passenger}=rows[i],b=HEADER+STRIDE*i
    buf[b]=unit.owner
    buf[b+1]=unit.x??0
    buf[b+2]=unit.z??0
    buf[b+3]=(unit.hp>0?1:0)|(land.has(unit.type)?2:0)|(passenger?4:0)
    buf[b+4]=unit.cryWait??0
    buf[b+5]=unit.shaken??0
    if(!passenger&&unit.order?.type==='cry'){
      const centre=byId.get(unit.order.target)
      buf[b+6]=unit.order.left
      buf[b+7]=centre&&!concealed(game,unit.owner,centre)?indexOf.get(centre.id)??-1:-1
    }else{
      buf[b+6]=0
      buf[b+7]=-1
    }
  }
  kernel.cry_run(n)
  const out=new Float64Array(kernel.memory.buffer,kernel.cry_buffer(n),size)
  for(let i=0;i<n;i++){
    const {unit,passenger}=rows[i],b=HEADER+STRIDE*i
    const wait=out[b+4],shaken=out[b+5],left=out[b+6]
    if(wait)unit.cryWait=wait
    else delete unit.cryWait
    if(shaken)unit.shaken=shaken
    else delete unit.shaken
    if(!passenger&&unit.order?.type==='cry'){
      if(left)unit.order.left=left
      else unit.order=null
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
