import {kernel} from '../web/kernel.js'
import {mutual} from '../web/diplomacy.js'
import {isStrategist,patients} from '../web/warriors.js'

const HEADER=8,STRIDE=8

export function fieldCare(game,byId=new Map(game.entities.map(e=>[e.id,e]))){
  const revision=game.heroes??0
  const treated=revision>=4?new Map():null
  if(!game.entities.some(e=>isStrategist(e.unit)||e.order?.type==='heal'))return treated
  const n=game.entities.length
  const indexOf=new Map(game.entities.map((e,i)=>[e.id,i]))
  const size=HEADER+STRIDE*n
  const buf=new Float64Array(kernel.memory.buffer,kernel.field_care_buffer(n),size)
  const seats=Math.min(8,game.players?.length??game.teams?.length??8)
  for(let a=0;a<8;a++){
    let mask=0
    if(a<seats)for(let b=0;b<seats;b++)if(mutual(game,a,b))mask|=1<<b
    buf[a]=mask
  }
  for(let i=0;i<n;i++){
    const e=game.entities[i],b=HEADER+STRIDE*i
    buf[b]=e.owner
    buf[b+1]=e.x
    buf[b+2]=e.z
    buf[b+3]=e.hp
    buf[b+4]=e.maxHp
    buf[b+5]=(isStrategist(e.unit)?1:0)|(patients.has(e.type)?2:0)
    if(e.order?.type==='heal'){
      const target=byId.get(e.order.target)
      buf[b+6]=target&&!target.remembered?indexOf.get(target.id)??-2:-2
    }else buf[b+6]=-1
    buf[b+7]=0
  }
  kernel.field_care_run(revision,n)
  const out=new Float64Array(kernel.memory.buffer,kernel.field_care_buffer(n),size)
  for(let i=0;i<n;i++){
    const e=game.entities[i],b=HEADER+STRIDE*i
    e.hp=out[b+3]
    if(out[b+5])e.order=null
    if(treated&&out[b+6]>=0)treated.set(e,out[b+6])
  }
  return treated
}
