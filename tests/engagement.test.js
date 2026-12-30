import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseContact,contactIndex} from '../src/behaviour.js'
import {seesContact} from '../src/visibility.js'
import {hostile} from '../src/sim.js'
import {kernel} from '../web/kernel.js'
import {footprint} from '../web/construction.js'
import {worldSize} from '../web/terrain-rules.js'

const canHit=other=>!other.immune
const find=(game,e,range)=>chooseContact(game,e,range,hostile,canHit)

// Scalar reference from 8233d53. Each rule is evaluated in entity order.
function scalar(game,e,range){
  let best=Infinity,choice=null
  for(const other of game.entities){
    if(!hostile(game,e.owner,other.owner)||!other.hp||other.planned)continue
    const d=(other.x-e.x)**2+(other.z-e.z)**2
    const home=e.order.guard?(other.x-e.order.x)**2+(other.z-e.order.z)**2:0
    const reach=kernel.weapon_reach(range,footprint(other))
    const visible=seesContact(e,other,0,game.settings,game.forts)
    if(e.order.automatic){
      const locked=e.behaviour==='aggressive'&&other.id===e.order.target
      if(!locked&&d>=best)continue
      const mode=['stand','guard','aggressive'].indexOf(e.behaviour)+2
      const action=kernel.behaviour_action(mode,visible,d,home,reach)
      if(!action||!canHit(other))continue
      choice={target:other,intercept:action===2}
      best=d
      if(locked)break
    }else if(kernel.march_rank(e.order.guard,d,home,reach)<best&&visible&&canHit(other)){
      choice={target:other,intercept:e.order.guard&&d>(reach+1e-8)**2}
      best=d
    }
  }
  return choice
}

test('personal vision, prior targets and ranks match scalar search on every map size',()=>{
  let seed=298
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
  for(const mapSize of [-1,0,1,2,3,4,5]){
    const settings=mapSize<0?{}:{mapType:'generated',mapSize,terrainKind:3,mapPlayers:3,seed:42}
    const half=worldSize(settings)/2
    const game={settings,players:[{},{},{}],diplomacy:1,stances:[4,0,0]}
    for(const mode of ['march','post','stand','guard','aggressive']){
      for(let i=0;i<60;i++){
        const x=i%3===0?half:(next()*2-1)*half,z=i%3===1?-half:(next()*2-1)*half
        const e={type:'soldier',owner:0,x,z,behaviour:mode,
          order:{automatic:!['march','post'].includes(mode),guard:['guard','post'].includes(mode),
            target:i%12,x:x+next()*10,z:z-next()*10}}
        game.entities=Array.from({length:48},(_,id)=>({
          id,type:['soldier','villager','gate','wall','house','town'][id%6],
          hp:id%13?10:0,planned:id%17===0,immune:id%7===0,owner:id%5===0?2:1,
          x:x+next()*36-18,z:z+next()*36-18
        }))
        const range=[.7,4,9,20][i%4]
        assert.deepEqual(find(game,e,range),scalar(game,e,range))
      }
    }
  }
})

test('an immune lock falls back to the first damageable contact at equal distance',()=>{
  const e={type:'soldier',owner:0,x:0,z:0,behaviour:'aggressive',order:{automatic:true,target:2}}
  const unit={owner:1,type:'soldier',x:1,z:0,hp:3}
  const game={players:[{},{}],entities:[{...unit,id:7},{...unit,id:3,x:-1},{...unit,id:2,x:4,immune:true}]}
  assert.equal(find(game,e,1).target.id,7)
  for(const other of game.entities)other.immune=true
  assert.equal(find(game,e,1),null)
})

test('live contacts reflect movement, construction, deaths, spawns and room switches',()=>{
  const e={type:'soldier',owner:0,x:0,z:0,order:{}}
  const unit={owner:1,type:'soldier',x:30,z:0,hp:3,id:1}
  const game={players:[{},{}],entities:[unit]}
  const index=contactIndex()
  const pick=()=>chooseContact(game,e,2,hostile,canHit,index)?.target
  assert.equal(pick(),undefined)
  unit.x=1
  index.moved(unit)
  assert.equal(pick(),unit)
  unit.hp=0
  assert.equal(pick(),undefined)
  const house={...unit,id:2,hp:10,type:'house',planned:true}
  game.entities.push(house)
  assert.equal(pick(),undefined)
  house.planned=false
  assert.equal(pick(),house)
  assert.equal(find({...game,entities:[]},e,2),null)
  assert.equal(pick(),house)
  house.x=-30
  index.moved(house)
  assert.equal(pick(),undefined)
})
