import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step} from '../src/sim.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {checksum,recordFrom,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {footprint} from '../web/construction.js'
import {fortSpec} from '../web/forts.js'
import {siege} from './helpers/siege.js'

// A damaged, completed section at the edge of tower range. Keep a worker
// inside the splash radius on both sides of the comparison.
const repaired={
  wall:{hp:[60,55,45],end:54},
  gate:{hp:[69,88,99],end:86},
  tower:{hp:[72,99,117],end:86}
}
for(const profile of ['EE','AoC'])for(const [kind,expected] of Object.entries(repaired)){
  for(const repair of [false,true])test(profile+' mortar against '+kind+' repair='+repair,()=>{
    const {game,gun,site,worker}=siege(profile,'trench-mortar',9)
    const spec=fortSpec(kind,game.forts)
    Object.assign(site,{type:kind,buildTotal:spec.ticks,buildLeft:0,hp:90,maxHp:spec.hp})
    worker.x=site.x+footprint(site)+.4
    assert.equal(command(game,0,{type:'attack',ids:[gun.id],target:site.id}),null)
    if(repair)assert.equal(command(game,1,{type:'repair',ids:[worker.id],target:site.id}),null)
    let fog=updateVision(game),restored
    const log=recordFrom(game,fog)
    const end=repair?expected.end:22,shots=[],returnFire=[],hp=[]
    for(let i=1;i<=end;i++){
      step(game)
      fog=updateVision(game,fog)
      if(restored)step(restored)
      if(i===5){
        const {payload,format}=encodeMatch({version:1,seats:[null,null],game,fog,replay:log})
        const data=JSON.parse(JSON.stringify({...payload,format}))
        checkSave(data)
        restored=data.game
        assert.equal(restored.projectiles[0].due,6)
      }
      if(gun.shot?.tick===i)shots.push(i)
      if(site.shot?.tick===i)returnFire.push(i)
      if([6,22,38].includes(i))hp.push(site.hp)
      assert.equal(game.entities.includes(site),i<end)
    }
    assert.deepEqual(hp,repair?expected.hp:[45,0])
    assert.equal(worker.hp,repair?0:15)
    assert.equal(site.hp,0)
    assert.deepEqual(shots,[1,17,33,49,65,81].filter(t=>t<end))
    assert.deepEqual(returnFire,kind==='tower'?[1,11,21,31,41,51,61,71,81].filter(t=>t<end):[])
    assert.equal(gun.hp,gun.maxHp-returnFire.length*12)
    assert.equal(game.projectiles,undefined)
    assert.equal(checksum(restored),checksum(game))
    assert.equal(checksum(replay(log,end)),checksum(game))
  })
}
