import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {botCommands} from '../src/bot.js'
import {updateVision,playerView} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {cavalry,cavalryById} from '../web/stable.js'
import {population} from '../web/population.js'
import {cargoSlots} from '../web/cargo.js'

const build={type:'build',ids:[3],kind:'stable',x:-16.125,z:9.25}
test('stable construction needs the new rules and epochs III through IX',()=>{
  for(const startEpoch of [2,3,10]){
    const game=createGame(2,{startEpoch,stock:'deathmatch'})
    if(startEpoch===3)delete game.stable
    assert.equal(command(game,0,build),'epoch')
  }
})

for(const profile of ['EE','AoC']){
  for(const u of cavalry)test(profile+' stable production, transport and replay for '+u.id,()=>{
    const game=createGame(2,{profile,startEpoch:u.from,stock:'deathmatch'})
    const p=game.players[0],{wood,food,gold}=p
    const fog=updateVision(game)
    const data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
    assert.equal(command(game,0,build),null)
    recordOrder(data,0,1,build)
    const site=game.entities.at(-1)
    assert.deepEqual([site.x,site.z,site.buildLeft,p.wood],[build.x,build.z,90,wood-225])
    const train={type:'train',kind:u.id,ids:[site.id]}
    assert.equal(command(game,0,train),'site')
    for(let i=0;i<200&&site.buildLeft;i++)step(game)
    const before=population(game,0).active
    assert.equal(command(game,0,train),null)
    recordOrder(data,0,2,train)
    assert.deepEqual([p.food,p.gold,population(game,0).reserved],[food-u.price.food,gold-u.price.gold,2])
    const {payload,format}=encodeMatch(data)
    const saved=JSON.parse(JSON.stringify({...payload,format}))
    checkSave(saved)
    const forged=structuredClone(saved)
    forged.game.entities.find(e=>e.id===site.id).queue[0].paid.gold++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    delete saved.game.stable
    assert.throws(()=>checkSave(saved),IncompatibleSave)
    for(let i=1;i<u.ticks;i++)step(game)
    assert.equal(site.queue.length,1)
    step(game)
    const rider=game.entities.at(-1)
    assert.deepEqual([rider.unit,rider.hp,cargoSlots(game,[rider]),population(game,0).active],[u.id,u.hp,2,before+2])
    checkSave(data)
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  })

  test(profile+' computer recruits cavalry through ordinary commands',()=>{
    const game=createGame(2,{profile,startEpoch:4,stock:'deathmatch'})
    let fog=updateVision(game)
    while(game.tick<900){
      if(game.tick%10===0){
        for(const order of botCommands(playerView(game,0,fog[0]),0))assert.equal(command(game,0,order),null)
      }
      step(game)
      fog=updateVision(game,fog)
      if(game.entities.some(e=>e.owner===0&&cavalryById.has(e.unit)))return
    }
    assert.fail('no cavalry')
  })
}

for(const profile of ['EE','AoC'])for(const [startEpoch,kind] of [[5,'persian-cavalry'],[7,'carabineer'],[9,'dragoon']]){
  test(profile+' old stable cannot recruit or restore '+kind,()=>{
    const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
    game.stable=1
    assert.equal(command(game,0,build),null)
    const site=game.entities.at(-1)
    for(let i=0;i<200;i++)step(game)
    const train={type:'train',ids:[site.id],kind}
    const data={version:1,game,seats:['a','b']}
    checkSave(data)
    assert.equal(command(game,0,train),'invalid')
    game.stable=2
    assert.equal(command(game,0,train),null)
    checkSave(data)
    game.stable=1
    assert.throws(()=>checkSave(data),IncompatibleSave)
    game.stable=2
    while(site.queue.length)step(game)
    checkSave(data)
    game.stable=1
    assert.throws(()=>checkSave(data),IncompatibleSave)
  })

  test(profile+' computer recruits '+kind+' when starting in epoch '+startEpoch,()=>{
    const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
    let fog=updateVision(game)
    for(let i=0;i<900;i++){
      if(i%10===0){
        for(const order of botCommands(playerView(game,0,fog[0]),0))assert.equal(command(game,0,order),null)
      }
      step(game)
      fog=updateVision(game,fog)
      if(game.entities.some(e=>e.owner===0&&e.unit===kind))return
    }
    assert.fail('missing '+kind)
  })
}
