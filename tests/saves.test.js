import {spawnSync} from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createGame,command,step} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {botCommands} from '../src/bot.js'
import {checksum,recordFrom,recordOrder,checkpoint,replay} from '../src/replay.js'
import {checkSave,saveMatch,interval,slots} from '../src/saves.js'

function tick(data){
  const {game,fog}=data
  if(game.tick%10===0)for(let i=0;i<2;i++){
    for(const cmd of botCommands(playerView(game,i,fog[i]),i)){
      assert.equal(command(game,i,cmd),null)
      recordOrder(data,i,game.tick,cmd)
    }
  }
  step(game)
  data.fog=updateVision(game,fog)
  checkpoint(data)
}

for(const profile of ['EE','AoC'])test(profile+' rotating saves resume a live fight for 500 matching ticks',t=>{
  const dir=mkdtempSync(join(tmpdir(),'river-saves-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'match.json')
  const game=createGame(2,{profile,worldLimit:800}),fog=updateVision(game)
  const data={version:1,seats:[null,null],game,fog,replay:recordFrom(game,fog)}
  assert.equal(interval,100)
  assert.equal(slots,3)
  while(game.tick<3000){
    tick(data)
    if(game.tick%interval===0){
      saveMatch(file,data,true)
      if(game.entities.some(e=>e.order?.type==='attack'&&e.cooldown>0))break
    }
  }
  assert.ok(game.tick<3000)
  assert.equal(readdirSync(dir).length,4)
  const copies=[1,2,3].map(i=>JSON.parse(readFileSync(file+'.auto-'+i))).sort((a,b)=>b.game.tick-a.game.tick)
  assert.deepEqual(copies.map(d=>d.game.tick),[game.tick,game.tick-100,game.tick-200])
  const restored=copies[0]
  checkSave(restored)
  restored.fog=updateVision(restored.game,restored.fog)
  for(let i=0;i<500;i++){
    tick(data)
    tick(restored)
    assert.equal(checksum(restored.game),checksum(game))
  }
  assert.deepEqual(restored.fog,data.fog)
  assert.equal(checksum(replay(restored.replay,game.tick)),checksum(game))
  saveMatch(file,restored)
  assert.equal(readdirSync(dir).length,4)
})

test('batch verification reports damaged saves and continues with subsequent copies',t=>{
  const dir=mkdtempSync(join(tmpdir(),'river-batch-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'match.json'),bad=file+'.auto-1'
  const game=createGame(),fog=updateVision(game)
  const data={version:1,seats:[null,null],game,fog,replay:recordFrom(game,fog)}
  saveMatch(file,data)
  writeFileSync(bad,'{"private":"not-for-logs",')
  const result=spawnSync(process.execPath,['tools/verify-save.mjs',bad,file],{encoding:'utf8'})
  assert.equal(result.status,1)
  assert.match(result.stderr,/Invalid JSON/)
  assert.doesNotMatch(result.stderr,/not-for-logs/)
  assert.match(result.stdout,/Replay OK/)
})
