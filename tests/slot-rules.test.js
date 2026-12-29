import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,hostile,step,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {population} from '../web/population.js'

const roles=['observer','human','closed','computer']
const setup=profile=>createGame(4,{profile,worldLimit:100,startEpoch:profile==='AoC'?15:3})
const find=(game,owner,type)=>game.entities.find(e=>e.owner===owner&&e.type===type)

test('roles apply only once at launch and do not change legacy games or pregame views',()=>{
  const game=setup('EE')
  assert.ok(!('roles' in playerView(game,0,updateVision(game)[0])))
  assert.equal(population(game,0).capacity,25)
  for(const invalid of [null,{},[],roles.slice(1),[...roles,'human'],['human','human',,'observer'],['open',...roles.slice(1)]]){
    assert.throws(()=>withRoles(game,invalid),RangeError)
  }
  const match=withRoles(game,roles)
  assert.throws(()=>withRoles(match,roles),RangeError)
  step(game)
  assert.throws(()=>withRoles(game,roles),RangeError)
})

for(const profile of ['EE','AoC']){
  test(profile+' keeps seat numbers and resources stable while reserving armies for playable roles',()=>{
    const game=setup(profile),original=structuredClone(game),slots=roles.slice()
    const match=withRoles(game,slots)
    slots[1]='closed'
    assert.deepEqual(match.roles,roles)
    assert.equal(match.players.length,4)
    assert.equal(match.nextId,original.nextId)
    assert.deepEqual(match.entities,original.entities.filter(e=>[-1,1,3].includes(e.owner)))
    assert.equal(hostile(match,1,3),true)
    const town=find(match,1,'town')
    for(const seat of [0,2]){
      assert.equal(hostile(match,1,seat),false)
      assert.equal(command(match,seat,{type:'resign'}),'finished')
      assert.equal(command(match,seat,{type:'train',kind:'villager',ids:[town.id]}),'finished')
      assert.deepEqual(population(match,seat),{capacity:0,active:0,reserved:0,free:0})
    }
    const fog=updateVision(match)
    for(const seat of [1,3]){
      const view=playerView(match,seat,fog[seat])
      assert.equal(population(match,seat).capacity,profile==='AoC'?70:50)
      assert.deepEqual(population(view,seat),population(match,seat))
    }
    assert.equal(command(match,1,{type:'train',kind:'villager',ids:[town.id]}),null)
    assert.equal(population(match,1).reserved,1)
    assert.deepEqual(game,original)
  })

  test(profile+' grants spectators public map vision and keeps it out of team sight and saves',()=>{
    const game=setup(profile)
    const fogBefore=updateVision(game)
    const match=withRoles({...game,teams:[0,0,0,1]},roles)
    const worker=find(match,3,'villager'),town=find(match,3,'town')
    Object.assign(worker,{load:5,resource:'food',order:{type:'move',x:10,z:13}})
    town.queue.push({kind:'villager',left:5,total:56})
    const fog=updateVision(match,fogBefore)
    const stored=structuredClone(fog)
    const observer=playerView(match,0,fog[0])
    assert.equal(observer.vision,'2'.repeat(10000))
    assert.deepEqual(observer.roles,roles)
    assert.deepEqual(observer.entities.map(e=>e.id),match.entities.map(e=>e.id))
    assert.ok(observer.players.slice(1).every(p=>p===null))
    const contact=observer.entities.find(e=>e.id===worker.id)
    for(const key of ['order','resource','load'])assert.ok(!(key in contact))
    assert.ok(!('queue' in observer.entities.find(e=>e.id===town.id)))
    for(const seat of [0,2])assert.deepEqual(fog[seat],{vision:'0'.repeat(10000),known:[]})
    assert.deepEqual(playerView(match,2,fogBefore[2]).entities,[])
    const active=playerView(match,1,fog[1])
    assert.ok(!active.entities.some(e=>e.owner===3))
    assert.ok(active.vision.includes('0'))
    assert.deepEqual(fog,stored)
  })

  test(profile+' records human and computer orders with stable seat IDs through victory and replay',()=>{
    const game=withRoles({...setup(profile),teams:[0,1,1,0]},roles)
    const data={game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    function send(player,cmd){
      assert.equal(command(game,player,cmd),null)
      recordOrder(data,player,player===3?null:1,cmd)
    }
    function tick(){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    for(const seat of [1,3])send(seat,{type:'train',kind:'villager',ids:[find(game,seat,'town').id]})
    for(let i=0;i<100;i++)tick()
    assert.equal(game.winner,null)
    assert.deepEqual(game.entities.slice(-2).map(e=>e.owner),[1,3])
    send(1,{type:'resign'})
    tick()
    assert.equal(game.winner,3)
    assert.equal(population(game,3).capacity,profile==='AoC'?70:50)
    assert.equal(checksum(replay(JSON.parse(JSON.stringify(data.replay)),101)),checksum(game))
  })
}
