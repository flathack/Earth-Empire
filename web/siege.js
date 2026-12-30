import {kernel} from './kernel.js'

const price=(object,upgrade=false)=>{
  const cost=kernel.siege_cost(object,upgrade)
  return {wood:cost,gold:cost}
}
export const workshop={wood:kernel.siege_cost(63,false),hp:kernel.siege_hp(63),ticks:kernel.siege_ticks(63,false)}
function machine(id,object,de,en,from,previous=null){
  return {id,object,de,en,gear:object===102||object===287?'ram':'stone-launcher',from,to:6,price:price(object),ticks:kernel.siege_ticks(object,false),
    speed:kernel.siege_speed(object),hp:kernel.siege_hp(object),attack:kernel.siege_attack(object),range:kernel.siege_reach(object),interval:kernel.siege_interval(object),
    population:1,previous,upgrade:previous?{price:price(object,true),ticks:kernel.siege_ticks(object,true)}:null}
}
export const siege=[machine('ram',102,'Rammbock','Ram',4),machine('heavy-ram',287,'Schwerer Rammbock','Heavy Ram',6,'ram'),
  machine('catapult',104,'Katapult','Catapult',4),machine('trebuchet',105,'Tribok','Trebuchet',6,'catapult'),
  machine('stone-thrower',14,'Steinwerfer','Stone Thrower',4),machine('ballista',144,'Balliste','Ballista',6,'stone-thrower')]
const rams=siege.filter(u=>u.gear==='ram')
export const siegeFor=revision=>revision===2?siege:revision===1?rams:[]
export const siegeById=new Map(siege.map(u=>[u.id,u]))
