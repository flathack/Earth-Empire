import {kernel} from './kernel.js'

export const resources=['food','wood','stone','gold','iron']
// earth-sim tribute ABI: seven [seat, ...amounts] rows, then eight stocks.
// Seat 8 requests a quote in the first two stock-sized rows.
const offset=7*6
const stock=(data,start)=>Object.fromEntries(resources.map((key,i)=>[key,data[start+i]]))

function prepare(gifts){
  if(!Array.isArray(gifts)||!gifts.length||gifts.length>7)return null
  const data=new Float64Array(kernel.memory.buffer,kernel.tribute_buffer(),offset+8*5)
  data.fill(0)
  for(const [i,gift] of gifts.entries()){
    if(!gift||typeof gift!=='object'||Array.isArray(gift)||!Number.isSafeInteger(gift.to))return null
    data[i*6]=gift.to
    for(const [key,n] of Object.entries(gift)){
      if(key==='to')continue
      const slot=resources.indexOf(key)
      if(slot<0||!Number.isSafeInteger(n)||n<=0)return null
      data[i*6+1+slot]=n
    }
  }
  return data
}

export function tributeQuote(gifts,player){
  const data=prepare(gifts)
  if(!data||kernel.tribute(gifts.length,!!player.tech?.includes('commercialLaw'),8,0))return null
  return {fee:stock(data,0),total:stock(data,5)}
}

export function transferTribute(gifts,players,owner,active){
  const data=prepare(gifts)
  if(!data||players.length>8||!players[owner])return 'tribute'
  const seats=[owner,...gifts.map(gift=>gift.to)]
  for(const seat of seats){
    if(!players[seat])return 'tribute'
    const values=resources.map(key=>players[seat][key])
    if(!values.every(Number.isSafeInteger))return 'tribute'
    data.set(values,offset+seat*5)
  }
  const status=kernel.tribute(gifts.length,!!players[owner].tech?.includes('commercialLaw'),owner,active)
  if(status)return status===2?'resources':'tribute'
  for(const seat of seats)Object.assign(players[seat],stock(data,offset+seat*5))
  return null
}
