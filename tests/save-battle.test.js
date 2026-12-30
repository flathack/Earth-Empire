import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {command,createGame,step} from '../src/sim.js'
import {canTarget,updateVision} from '../src/visibility.js'
import {checkpoint,checksum,recordFrom,recordOrder,replayCursor} from '../src/replay.js'
import {checkSave,saveMatch} from '../src/saves.js'

function tick(data){
  step(data.game)
  data.fog=updateVision(data.game,data.fog)
  checkpoint(data)
}

for(const profile of ['EE','AoC'])test(profile+' disk save and replay preserve combat, cargo and research for 500 ticks',t=>{
  const dir=mkdtempSync(join(tmpdir(),'river-battle-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'match.json')
  const game=createGame(2,{profile}),fog=updateVision(game)
  const live={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
  const find=(type,owner=0)=>game.entities.find(e=>e.type===type&&e.owner===owner)
  const sequence=[0,0]
  function send(unit,order){
    const player=unit.owner,cmd={...order,ids:[unit.id]}
    assert.ok(canTarget(game,live.fog[player],cmd))
    assert.equal(command(game,player,cmd),null)
    recordOrder(live,player,++sequence[player],cmd)
  }

  // Set up both sides through normal orders so playback starts at tick zero.
  const town=find('town'),a=find('soldier'),b=find('soldier',1)
  send(find('villager'),{type:'build',kind:'dock',x:-12.12345,z:4.23891})
  send(a,{type:'move',x:-.5,z:0})
  send(b,{type:'move',x:.5,z:0})
  while(game.tick<120)tick(live)
  send(find('dock'),{type:'train',kind:'boat'})
  while(game.tick<180)tick(live)
  const boat=find('boat')
  send(boat,{type:'gather',target:find('fish',-1).id})
  send(town,{type:'research',kind:'research'})
  while(!boat.order?.returning&&game.tick<260)tick(live)
  send(a,{type:'attack',target:b.id})
  send(b,{type:'attack',target:a.id})
  tick(live)
  for(const fighter of [a,b]){
    assert.equal(fighter.order.type,'attack')
    assert.ok(fighter.hp<fighter.maxHp&&fighter.cooldown>0)
  }
  assert.ok(boat.load>0&&boat.order.returning)
  const [job]=town.queue
  assert.equal(job.kind,'research')
  assert.ok(job.left>0&&job.left<job.total)
  const savedTick=game.tick,food=game.players[0].food

  saveMatch(file,live)
  const restored=JSON.parse(readFileSync(file,'utf8'))
  checkSave(restored)
  restored.fog=updateVision(restored.game,restored.fog)
  const seek=replayCursor(restored.replay)
  for(let i=0;i<=500;i++){
    if(i){
      tick(live)
      tick(restored)
    }
    const expected=checksum(game),cursor=seek(savedTick+i)
    assert.equal(game.tick,savedTick+i)
    assert.equal(checksum(restored.game),expected,'load at tick '+game.tick)
    assert.equal(checksum(cursor.game),expected,'replay at tick '+game.tick)
    assert.deepEqual(restored.fog,live.fog)
    assert.deepEqual(cursor.fog,live.fog)
  }
  assert.ok(game.players[0].tech.includes('research'))
  assert.ok(game.players[0].food>food)
  assert.ok(!game.entities.includes(a)&&!game.entities.includes(b))
  assert.deepEqual(restored.replay.checks,live.replay.checks)
})
