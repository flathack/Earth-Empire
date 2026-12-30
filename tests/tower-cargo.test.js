import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {population} from '../web/population.js'
import {towerPlaces,towerCapacity} from '../web/tower-cargo.js'

function setup(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const unit=startEpoch===6?'heavy-siege-tower':'siege-tower'
  assert.equal(command(game,0,{type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284}),null)
  const site=game.entities.at(-1)
  for(let i=0;i<160;i++)step(game)
  for(const revision of [1,2,3,4,5]){
    game.siege=revision
    assert.equal(command(game,0,{type:'train',kind:unit,ids:[site.id]}),revision===5?null:'invalid')
  }
  for(let i=0;i<60;i++)step(game)
  const tower=game.entities.at(-1)
  assert.equal(tower.unit,unit)
  assert.deepEqual(tower.passengers,[])
  Object.assign(tower,{x:-31,z:15})
  const first=game.entities.find(e=>e.id===3)
  Object.assign(first,{x:-32,z:15,load:7,resource:'wood'})
  const wall={id:game.nextId++,type:'wall',owner:1,x:-29.5,z:15,hp:450,maxHp:450,queue:[],buildTotal:35,buildLeft:0}
  game.entities.push(wall)
  return {game,tower,first,wall,site}
}
const save=game=>({game,version:1,seats:['a','b']})
for(const profile of ['EE','AoC']){
  for(const epoch of [4,6])test(profile+' tower '+epoch+' loads, saves and crosses a wall with a full party',()=>{
    const {game,tower,first,wall}=setup(profile,epoch)
    const capacity=epoch===4?8:12
    assert.equal(towerCapacity(tower),capacity)
    const party=[first]
    while(party.length<capacity){
      const worker={...first,id:game.nextId++}
      game.entities.push(worker)
      party.push(worker)
    }
    const before=population(game,0)
    const fog=updateVision(game),data={game,replay:recordFrom(game,fog)}
    function send(cmd){
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    const ids=party.map(e=>e.id)
    send({type:'board',ids,target:tower.id})
    assert.deepEqual(population(game,0),before)
    assert.equal(command(game,0,{type:'board',ids:[4],target:tower.id}),'hold')
    const visible=playerView(game,1,updateVision(game,fog)[1]).entities.find(e=>e.id===tower.id)
    assert.ok(visible)
    assert.equal(visible.passengers,undefined)
    assert.equal(command(game,0,{type:'attack',ids:[tower.id],target:wall.id}),'targetClass')
    checkSave(save(game))
    for(const tamper of [t=>t.passengers[0].id=1,t=>t.passengers[0].owner=1,t=>t.passengers.push(t.passengers[0]),t=>delete t.passengers]){
      const copy=structuredClone(game)
      tamper(copy.entities.find(e=>e.id===tower.id))
      assert.throws(()=>checkSave(save(copy)),IncompatibleSave)
    }
    const exit={type:'disembark',ids:[tower.id],x:-28,z:15}
    const places=towerPlaces(game,tower,exit)
    assert.equal(places.length,capacity)
    send(exit)
    assert.deepEqual(party.map(({x,z})=>({x,z})),places)
    assert.ok(party.every(p=>p.x>wall.x&&p.load===7&&game.entities.includes(p)))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    checkSave(save(game))
  })
  test(profile+' loaded tower upgrades in place and rejects blocked exits and boarding from behind walls',()=>{
    const {game,tower,first,site}=setup(profile,4)
    const board={type:'board',ids:[first.id],target:tower.id}
    first.x=-28
    assert.equal(command(game,0,board),'towerReach')
    first.x=-32
    assert.equal(command(game,0,board),null)
    game.players[0].epoch=6
    assert.equal(command(game,0,{type:'upgrade',kind:'heavy-siege-tower',ids:[site.id]}),null)
    for(let i=0;i<80;i++)step(game)
    assert.equal(tower.unit,'heavy-siege-tower')
    assert.equal(tower.passengers[0],first)
    assert.equal(towerCapacity(tower),12)
    checkSave(save(game))
    for(const x of [-29.5,-25,NaN]){
      assert.equal(command(game,0,{type:'disembark',ids:[tower.id],x,z:15}),'towerReach')
      assert.equal(tower.passengers[0],first)
    }
  })
}

test('only empty towers may be ferried and can disembark with their hold intact',()=>{
  const {game,tower,first}=setup('AoC',4)
  const ship={id:game.nextId++,type:'boat',owner:0,x:-31,z:2,hp:120,maxHp:120,transport:true,passengers:[],order:null}
  game.entities.push(ship)
  tower.z=first.z=5
  const load={type:'board',ids:[tower.id],target:ship.id}
  assert.equal(command(game,0,{type:'board',ids:[first.id],target:tower.id}),null)
  assert.equal(command(game,0,load),'hold')
  assert.equal(command(game,0,{type:'disembark',ids:[tower.id],x:-31,z:2}),'towerReach')
  assert.equal(command(game,0,{type:'disembark',ids:[tower.id],x:-32,z:5}),null)
  assert.equal(command(game,0,load),null)
  checkSave(save(game))
  tower.passengers.push(first)
  assert.throws(()=>checkSave(save(game)),IncompatibleSave)
  tower.passengers.pop()
  assert.equal(command(game,0,{type:'disembark',ids:[ship.id],x:-31,z:5}),null)
  assert.ok(game.entities.includes(tower))
  assert.equal(command(game,0,{type:'board',ids:[first.id],target:tower.id}),null)
  checkSave(save(game))
})

test('tower accepts a foot soldier but rejects an entire mixed crew with mounted archers',()=>{
  const {game,tower}=setup('EE',4)
  const soldiers=game.entities.filter(e=>e.owner===0&&e.type==='soldier'&&e!==tower)
  for(const s of soldiers)Object.assign(s,{x:-32,z:15})
  soldiers[1].unit='chariot-archer'
  const order={type:'board',ids:soldiers.map(e=>e.id),target:tower.id}
  const hash=checksum(game)
  assert.equal(command(game,0,order),'unit')
  assert.equal(checksum(game),hash)
  assert.equal(command(game,0,{...order,ids:[soldiers[0].id]}),null)
  assert.equal(tower.passengers[0],soldiers[0])
})

test('automatic guard does not jam an unarmed tower after stop',()=>{
  const {game,tower,first}=setup('EE',4)
  for(const cmd of [{type:'behaviour',kind:'guard'},{type:'guard'},{type:'stop'}]){
    assert.equal(command(game,0,{...cmd,ids:[tower.id]}),null)
    step(game)
  }
  assert.equal(tower.order,null)
  assert.equal(command(game,0,{type:'board',ids:[first.id],target:tower.id}),null)
})
