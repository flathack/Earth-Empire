import {kernel} from './kernel.js'

export const resources=['food','wood','stone','gold','iron']
// earth-sim tribute ABI: seven [seat, ...amounts] rows, then eight stocks.
// Quotes return the fee and total in the first two stock-sized rows.
const offset=7*6
const stock=(data,start)=>Object.fromEntries(resources.map((key,i)=>[key,data[start+i]]))

function prepare(gifts){
  if(!Array.isArray(gifts)||gifts.length>7)return null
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
  if(!data||!kernel.tribute_quote(gifts.length,!!player.tech?.includes('commercialLaw')))return null
  return {fee:stock(data,0),total:stock(data,5)}
}

// Wire validation precedes the synchronous transaction. Rust checks the
// stance first even when a malformed payment was supplied in the same order.
const refusals=['','tribute','resources','diplomacy','finished']
export function playerOrder(game,owner,cmd,active,[low,high]){
  const {players}=game
  const diplomacy=cmd.type==='diplomacy'
  if(diplomacy&&(game.diplomacy!==1||cmd.version!==1||!Number.isInteger(cmd.mask)||cmd.mask<0||cmd.mask>255||
    !Array.isArray(cmd.gifts)||Object.keys(cmd).some(k=>!['type','version','mask','gifts'].includes(k))))return 'diplomacy'
  const action=diplomacy?cmd.mask:cmd.type==='resign'?-2:-1
  const gifts=action===-2?[]:cmd.gifts
  const data=prepare(gifts)
  const seats=data&&gifts.length?[owner,...gifts.map(gift=>gift.to)]:[]
  let rows=data?gifts.length:8
  for(const seat of seats){
    const player=players[seat]
    if(!player){rows=8;break}
    const values=resources.map(key=>player[key])
    if(!values.every(Number.isSafeInteger)){rows=8;break}
    data.set(values,offset+seat*5)
  }
  const result=kernel.player_order(players.length,active,owner,game.diplomacy===1,low,high,
    !!game.settings?.lockTeams,action,rows,!!players[owner].tech?.includes('commercialLaw'))
  if(result<0)return refusals[-result]
  for(const seat of seats)Object.assign(players[seat],stock(data,offset+seat*5))
  if(result===256)players[owner].resigned=true
  else if(diplomacy)game.stances[owner]=result
  return null
}
