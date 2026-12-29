import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {checkSite} from '../web/construction.js'
import {checkSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

for(const settings of [{mapType:'river'},{mapType:'plains',seed:42}]){
  test(settings.mapType+' preserves exact house positions through a queue, reload and replay',()=>{
    let game=createGame(2,settings)
    const workers=game.entities.filter(e=>e.owner===0&&e.type==='villager')
    const {x,z}=workers[0]
    const positions=[[x-2.418739,z-1.228576],[x+2.123456789,z-3.012345678]]
    const fog=updateVision(game)
    const data={game,fog,version:1,seats:['a','b'],replay:recordFrom(game,fog)}
    for(const [index,[x,z]] of positions.entries()){
      const cmd={type:'build',kind:'house',x,z,ids:workers.map(w=>w.id),append:index>0}
      assert.equal(checkSite(game.entities,0,'house',cmd,settings).error,undefined)
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,index+1,cmd)
    }
    const houses=g=>g.entities.filter(e=>e.type==='house')
    const coords=g=>houses(g).map(e=>[e.x,e.z])
    assert.deepEqual(coords(game),positions)
    for(let i=0;i<10;i++)step(game)
    data.fog=updateVision(game,fog)
    const loaded=JSON.parse(JSON.stringify(data))
    checkSave(loaded)
    game=loaded.game
    assert.deepEqual(coords(game),positions)
    while(game.tick<400&&houses(game).some(h=>h.buildLeft))step(game)
    assert.deepEqual(coords(game),positions)
    assert.ok(houses(game).every(e=>e.buildLeft===0))
    const result=replay(loaded.replay,game.tick)
    assert.deepEqual(coords(result),positions)
    assert.equal(checksum(result),checksum(game))
  })
}

test('continuous clearance changes within a thousandth of a metre and still requires valid terrain',()=>{
  const existing=[{type:'house',owner:0,x:0,z:13.345,hp:500}]
  const error=(x,z)=>checkSite(existing,0,'house',{x,z}).error
  assert.equal(error(3.549999,13.345),'occupied')
  assert.equal(error(3.550001,13.345),undefined)
  assert.equal(error(3.550001,5.999999),'position')
  assert.equal(error('3.550001',13.345),'position')
  assert.equal(error(NaN,13.345),'position')
  assert.equal(checkSite(existing,0,'farm',{x:4.245,z:12.369}).error,'granary')
})
