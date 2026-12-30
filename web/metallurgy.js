import {kernel} from './kernel.js'

export const metallurgyPreset=(profile,preset)=>profile==='AoC'&&kernel.metallurgy_preset(true,preset)===1

// Only newly started games opt in. Old saves retain their original costs.
export function metalShift(player,price){
  if(player?.metallurgy!==1||!price||!(price.gold||price.iron))return 0
  return kernel.metallurgy_shift(player.gold,player.iron,price.gold??0,price.iron??0)
}

export function shiftPrice(price,shift){
  if(!shift)return price
  return {...price,gold:(price.gold??0)+shift,iron:(price.iron??0)-shift}
}

export const metalPrice=(player,price)=>shiftPrice(price,metalShift(player,price))

export function validShift(player,price,shift){
  return shift===undefined||player?.metallurgy===1&&Number.isFinite(shift)&&shift!==0&&
    !!price&&shift>=-(price.gold??0)&&shift<=(price.iron??0)
}
