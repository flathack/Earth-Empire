import {techById} from './research.js'

// Manual p. 125. Each tribute is an integral number of 100-unit lots.
// Keep the fee per lot in one place for both server and preview.
export const resources=['food','wood','stone','gold','iron']
const empty=()=>Object.fromEntries(resources.map(k=>[k,0]))

export function tributeQuote(gifts,player){
  if(!Array.isArray(gifts)||!gifts.length||gifts.length>7)return null
  const fee=empty(),total=empty(),seen=new Set()
  const perLot=player.tech?.includes('commercialLaw')?techById.get('commercialLaw').fee:40
  for(const gift of gifts){
    if(!gift||typeof gift!=='object'||Array.isArray(gift)||
       !Number.isInteger(gift.to)||gift.to<0||gift.to>=8||seen.has(gift.to))return null
    seen.add(gift.to)
    let any=false
    for(const [key,n] of Object.entries(gift)){
      if(key==='to')continue
      if(!resources.includes(key)||!Number.isSafeInteger(n)||n<=0||n%100!==0)return null
      const extra=n/100*perLot
      total[key]+=n+extra
      if(!Number.isSafeInteger(total[key]))return null
      fee[key]+=extra
      any=true
    }
    if(!any)return null
  }
  return {fee,total}
}
