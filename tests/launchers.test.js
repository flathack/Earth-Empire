import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {productionOptions} from '../web/army.js'

const build={type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284}
const make=(profile,startEpoch)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const advance=(game,n)=>{while(n-->0)step(game)}

test('siege v1 keeps the two rams and excludes stone weapons',()=>{
  const game=make('EE',4)
  game.siege=1
  assert.equal(command(game,0,build),null)
  const site=game.entities.at(-1)
  advance(game,160)
  assert.deepEqual(productionOptions(game.settings,game.players[0],'siege',1).train.map(u=>u.id),['ram'])
  assert.equal(command(game,0,{type:'train',kind:'catapult',ids:[site.id]}),'invalid')
  const data={game,seats:['a','b'],version:1}
  checkSave(data)
  game.siege=2
  assert.equal(command(game,0,{type:'train',kind:'catapult',ids:[site.id]}),null)
  checkSave(data)
  game.siege=1
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

for(const profile of ['EE','AoC']){
  for(const [unit,next,cost,ticks] of [['catapult','trebuchet',70,160],['stone-thrower','ballista',80,150]]){
    test(profile+' upgrades '+unit+' while another is queued',()=>{
      const game=make(profile,5),p=game.players[0]
      assert.equal(command(game,0,build),null)
      const site=game.entities.at(-1),order=(type,kind)=>command(game,0,{type,kind,ids:[site.id]})
      advance(game,160)
      assert.equal(order('train',unit),null)
      advance(game,100)
      const veteran=game.entities.at(-1)
      assert.equal(veteran.unit,unit)
      assert.equal(order('upgrade',next),'epoch')
      p.epoch=6
      const {wood,gold}=p
      assert.equal(order('upgrade',next),null)
      assert.deepEqual([p.wood,p.gold],[wood-cost,gold-cost])
      assert.equal(order('train',unit),null)
      advance(game,ticks)
      assert.equal(veteran.unit,next)
      assert.equal(site.queue[0].unit,next)
      assert.equal(site.queue[0].trainedAs,unit)
      const bad=structuredClone(game)
      bad.entities.find(e=>e.id===site.id).queue[0].trainedAs='ram'
      assert.throws(()=>checkSave({game:bad,seats:['a','b'],version:1}),IncompatibleSave)
      checkSave({game,seats:['a','b'],version:1})
    })
  }
  for(const [start,unit,price,ticks,hit] of [[4,'catapult',150,100,298],[6,'trebuchet',150,110,525],
    [4,'stone-thrower',160,100,65],[6,'ballista',160,100,75]]){
    test(profile+' '+unit+' saves and replays a stone in flight',()=>{
      const game=make(profile,start),fog=updateVision(game)
      const data={game,fog,version:1,seats:['a','b'],replay:recordFrom(game,fog)}
      const send=(owner,cmd)=>{
        assert.equal(command(game,owner,cmd),null)
        recordOrder(data,owner,data.replay.orders.length+1,cmd)
      }
      send(0,build)
      const site=game.entities.at(-1)
      send(1,{type:'build',ids:[27,28,29,30],kind:'wall',x:-13,z:7})
      const wall=game.entities.at(-1)
      const tick=()=>{step(game);data.fog=updateVision(game,data.fog)}
      while((site.buildLeft||wall.buildLeft)&&game.tick<300)tick()
      send(0,{type:'train',ids:[site.id],kind:unit})
      assert.deepEqual(site.queue[0].paid,{wood:price,gold:price})
      for(let i=0;i<ticks;i++)tick()
      const gun=game.entities.at(-1),hp=wall.hp
      assert.equal(gun.unit,unit)
      send(0,{type:'attack',ids:[gun.id],target:wall.id})
      while(!game.projectiles&&game.tick<550)tick()
      const shot=game.projectiles[0]
      assert.equal(wall.hp,hp)
      assert.equal(playerView(game,0,data.fog[0]).entities.find(e=>e.id===gun.id).shot.target,wall.id)
      const {payload,format}=encodeMatch(data)
      const copy=JSON.parse(JSON.stringify({...payload,format}))
      checkSave(copy)
      assert.equal(checksum(replay(copy.replay,game.tick)),checksum(copy.game))
      const corrupt=structuredClone(copy)
      corrupt.game.projectiles[0].due++
      assert.throws(()=>checkSave(corrupt),IncompatibleSave)
      const blast=structuredClone(game)
      const [enemy,friend,far]=[27,3,28].map(id=>blast.entities.find(e=>e.id===id))
      for(const [u,offset] of [[enemy,1],[friend,-1],[far,4]]){
        Object.assign(u,{order:null,x:shot.x+offset,z:shot.z,hp:500,maxHp:500})
      }
      advance(blast,shot.due-blast.tick)
      assert.ok(enemy.hp<500)
      assert.equal(friend.hp,500)
      assert.equal(far.hp,500)
      while(game.tick<shot.due){tick();step(copy.game)}
      assert.equal(wall.hp,Math.max(0,hp-hit))
      assert.equal(checksum(copy.game),checksum(game))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
  }
}
