import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checkpoint,checksum,recordOrder,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

function fishery(profile,bonus){
  const game=createGame(2,{profile,startEpoch:2,civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const ordinary={profile,preset:0,version:1,mask:1}
  submit(0,{type:'civilization',choice:bonus?{profile,preset:0,version:12,mask:[0,0,32]}:ordinary})
  submit(1,{type:'civilization',choice:ordinary})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  function send(cmd){
    assert.equal(command(room.data.game,0,cmd),null)
    recordOrder(room.data,0,room.data.replay.orders.length+1,cmd)
  }
  const tick=()=>{step(room.data.game);checkpoint(room.data)}
  const find=type=>room.data.game.entities.find(e=>e.type===type)
  send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
  for(let i=0;i<120;i++)tick()
  send({type:'train',kind:'boat',ids:[find('dock').id]})
  for(let i=0;i<60;i++)tick()
  const boat=find('boat'),school=find('fish')
  send({type:'gather',ids:[boat.id],target:school.id})
  return {data:room.data,boat,school,tick}
}

for(const profile of ['EE','AoC'])for(const bonus of [false,true]){
  test(profile+' fishing '+(bonus?'with the fishing bonus':'with only hunting and gathering')+' preserves stock and work across deliveries',()=>{
    const {data,boat,school,tick}=fishery(profile,bonus)
    const {game}=data,player=game.players[0],food=player.food,stock=school.hp
    const trips=[]
    let work=0,saved
    for(let i=0;i<400&&player.food-food<60;i++){
      const before=boat.order.effort,returning=boat.order.returning
      tick()
      if(saved)step(saved.game)
      assert.equal(player.food-food+boat.load+school.hp,stock)
      if(!returning&&boat.order.effort!==before){
        work++
        if(work===10)assert.equal(boat.load,bonus?6:5)
        if(boat.order.returning){
          assert.equal(boat.load,20)
          trips.push(work)
          if(trips.length===1){
            saved=JSON.parse(JSON.stringify(data))
            checkSave(saved)
            for(const invalid of [-1,0.5,bonus?1:2,200,2**32]){
              const bad=structuredClone(saved)
              bad.game.entities.find(e=>e.id===boat.id).order.effort=invalid
              assert.throws(()=>checkSave(bad))
            }
          }
        }
      }
    }
    // Fractional work survives the return voyage, so the second haul takes 33 ticks.
    assert.deepEqual(trips,bonus?[34,67,100]:[40,80,120])
    assert.deepEqual([player.food-food,boat.load,stock-school.hp],[60,0,60])
    assert.equal(checksum(saved.game),checksum(game))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })
}
