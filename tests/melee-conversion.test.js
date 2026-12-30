import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {updateVision} from '../src/visibility.js'
import {kernel} from '../web/kernel.js'
import {specialists} from '../web/faith.js'

const tick=(game,n)=>{while(n-->0)step(game)}
const own=(game,owner,type)=>game.entities.find(e=>e.owner===owner&&e.type===type)
const troop=(game,owner,kind)=>game.entities.find(e=>e.owner===owner&&e.unit===kind)

function encounter(profile,kind){
  const game=createGame(2,{profile,startEpoch:2,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  // Player 0 improves sword health, player 1 improves spear health.
  for(const i of [0,1]){
    const choice={profile,preset:0,version:9,mask:[0,2**(i?11:5)]}
    submit(i,{type:'civilization',choice})
  }
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  const order=(actor,type,options)=>assert.equal(command(live,actor.owner,{type,ids:[actor.id],...options}),null)
  for(const i of [0,1]){
    const sign=i?-1:1
    order(own(live,i,'villager'),'build',{kind:'temple',x:-10.125*sign,z:8.25*sign})
    if(kind==='clubman')order(own(live,i,'barracks'),'train',{kind})
  }
  tick(live,300)
  for(const i of [0,1]){
    order(own(live,i,'temple'),'train',{kind:'priest'})
    order(troop(live,i,kind),'attribute',{kind:'health'})
  }
  tick(live,specialists.priest.ticks)
  order(troop(live,1,kind),'attribute',{kind:'health'})
  tick(live,kernel.attribute_ticks())
  return room.data
}

for(const profile of ['EE','AoC'])for(const [kind,maxima] of [
  ['clubman',[186,176]],['spearman',[98,133]]
]){
  test(profile+' wounded '+kind+' uses the new owner’s rank and bonus after conversion and recapture',()=>{
    const data=encounter(profile,kind),{game}=data
    const unit=troop(game,0,kind)
    assert.deepEqual([unit.maxHp,troop(game,1,kind).maxHp],maxima)
    // Set up an isolated battlefield, then replay both casts from this point.
    Object.assign(unit,{hp:41,x:-25,z:20})
    const priests=[0,1].map(i=>Object.assign(own(game,i,'priest'),{x:-26+2*i,z:20}))
    data.fog=updateVision(game)
    data.replay=recordFrom(game,data.fog)
    for(const owner of [1,0]){
      const {hp,maxHp,id}=unit
      const cmd={type:'convert',target:id,ids:[priests[owner].id]}
      assert.equal(command(game,owner,cmd),null)
      recordOrder(data,owner,1,cmd)
      tick(game,kernel.faith_delay(false)-1)
      assert.deepEqual([unit.owner,unit.hp,unit.maxHp],[1-owner,hp,maxHp])
      const {payload,format}=encodeMatch(data)
      const saved=JSON.parse(JSON.stringify({...payload,format}))
      checkSave(saved)
      step(game)
      step(saved.game)
      assert.deepEqual([unit.owner,unit.unit,unit.hp,unit.maxHp],
        [owner,kind,Math.round(hp*maxima[owner]/maxHp),maxima[owner]])
      assert.equal(checksum(saved.game),checksum(game))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
      checkSave(data)
      const stale=structuredClone(data)
      stale.game.entities.find(e=>e.id===id).maxHp=maxHp
      assert.throws(()=>checkSave(stale),IncompatibleSave)
    }
  })
}
