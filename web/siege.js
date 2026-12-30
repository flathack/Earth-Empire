import {kernel} from './kernel.js'

const price=(object,upgrade=false)=>{
  if(kernel.gun_cost(object,upgrade,1)||kernel.gun_cost(object,upgrade,0)){
    return Object.fromEntries(['food','wood','gold','iron'].map((key,i)=>[key,kernel.gun_cost(object,upgrade,i)]).filter(([,n])=>n))
  }
  const cost=kernel.siege_cost(object,upgrade)
  return {wood:cost,gold:cost}
}
export const workshop={wood:kernel.siege_cost(63,false),hp:kernel.siege_hp(63),ticks:kernel.siege_ticks(63,false)}
function machine(id,object,de,en,from,previous=null,to=6){
  return {id,object,de,en,gear:kernel.siege_tower_capacity(object)?'siege-tower':from>=7?'field-gun':object===102||object===287?'ram':'stone-launcher',from,to,price:price(object),ticks:kernel.siege_ticks(object,false),
    speed:kernel.siege_speed(object),hp:kernel.siege_hp(object),attack:kernel.siege_attack(object),range:kernel.siege_reach(object),interval:kernel.siege_interval(object),
    population:1,previous,upgrade:previous?{price:price(object,true),ticks:kernel.siege_ticks(object,true)}:null}
}
const early=[machine('ram',102,'Rammbock','Ram',4),machine('heavy-ram',287,'Schwerer Rammbock','Heavy Ram',6,'ram'),
  machine('catapult',104,'Katapult','Catapult',4),machine('trebuchet',105,'Tribok','Trebuchet',6,'catapult'),
  machine('stone-thrower',14,'Steinwerfer','Stone Thrower',4),machine('ballista',144,'Balliste','Ballista',6,'stone-thrower')]
const guns=[...early,
  machine('basilisk',141,'Basilisk','Basilisk',7,null,15),
  machine('serpentine',107,'Serpentine','Serpentine',9,'basilisk',15),
  machine('howitzer',602,'Haubitze','Howitzer',10,'serpentine',15),
  machine('paladin',603,'Paladin','Paladin',13,'howitzer',15),
  // Raw end 8 conflicts with bronze training in IX. Retain the line through IX pending live verification.
  machine('culverin',106,'Feldschlange','Culverin',7,null,9),
  machine('bronze-cannon',142,'Bronzekanone','Bronze Cannon',9,'culverin',9),
  machine('bombard',187,'Bombarde','Bombard',8,null,15),
  machine('artillery',143,'Artillerie','Artillery',10,'bombard',15),
  machine('colossus',101,'Koloss','Colossus',13,'artillery',15),
  machine('at-57',91,'57-mm-Pak','57 mm AT Gun',10,null,15),
  machine('at-120',18,'120-mm-Pak','120 mm AT Gun',12,'at-57',15),
  machine('thor',248,'Thor','Thor',13,'at-120',15),
  machine('hercules',174,'Herkules','Hercules',14,'thor',15)]
const towers=[machine('siege-tower',103,'Belagerungsturm','Siege Tower',4),
  machine('heavy-siege-tower',308,'Schwerer Belagerungsturm','Heavy Siege Tower',6,'siege-tower')]
export const siege=[...guns,...towers]
const baseGuns=guns.map(u=>u.to===15?{...u,to:14}:u)
const base=[...baseGuns,...towers]
const rams=early.filter(u=>u.gear==='ram')
export function siegeFor(revision,profile){
  if(revision===5)return profile==='EE'?base:siege
  if(revision===3||revision===4)return profile==='EE'?baseGuns:guns
  return revision===2?early:revision===1?rams:[]
}
export const siegeById=new Map(siege.map(u=>[u.id,u]))
