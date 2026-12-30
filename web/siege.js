import {kernel} from './kernel.js'

const price=(object,upgrade=false)=>{
  const cost=kernel.siege_cost(object,upgrade)
  return {wood:cost,gold:cost}
}
export const workshop={wood:kernel.siege_cost(63,false),hp:kernel.siege_hp(63),ticks:kernel.siege_ticks(63,false)}
function ram(id,object,de,en,from,previous=null){
  return {id,object,de,en,gear:'ram',from,to:6,price:price(object),ticks:kernel.siege_ticks(object,false),
    hp:kernel.siege_hp(object),attack:kernel.ram_attack(object),range:kernel.ram_reach(object),interval:4,
    population:1,previous,upgrade:previous?{price:price(object,true),ticks:kernel.siege_ticks(object,true)}:null}
}
export const siege=[ram('ram',102,'Rammbock','Ram',4),ram('heavy-ram',287,'Schwerer Rammbock','Heavy Ram',6,'ram')]
export const isRam=id=>id==='ram'||id==='heavy-ram'
