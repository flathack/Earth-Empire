import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Scene,Object3D} from 'three'
import {createGame,command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {recordFrom,replay,checksum} from '../src/replay.js'
import {fireEffects} from '../web/fire.js'

function siege(profile='EE',weapon='trench-mortar',span=10){
  const game=createGame(2,{profile,startEpoch:10,stock:'deathmatch'})
  const find=(type,owner)=>game.entities.find(e=>e.type===type&&e.owner===owner)
  const gun=find('soldier',0),site=find('barracks',1),worker=find('villager',1)
  equip(gun,catalogue(profile).byId.get(weapon))
  Object.assign(gun,{x:20,z:10})
  Object.assign(site,{x:20+span,z:10,hp:90})
  Object.assign(worker,{x:site.x+2.4,z:10})
  assert.equal(command(game,0,{type:'attack',ids:[gun.id],target:site.id}),null)
  return {game,gun,site,worker}
}
function until(game,tick){
  while(game.tick<tick&&game.winner===null)step(game)
  assert.equal(game.tick,tick)
}

for(const profile of ['EE','AoC']){
  test(profile+' two mortar hits at 6 and 22, same-tick repair follows impact',()=>{
    for(const repair of [false,true]){
      const {game,gun,site,worker}=siege(profile)
      if(repair)assert.equal(command(game,1,{type:'repair',ids:[worker.id],target:site.id}),null)
      const shots=[],hp=[]
      for(let i=0;i<22;i++){
        step(game)
        if(gun.shot?.tick===game.tick)shots.push(game.tick)
        if([5,6,21,22].includes(game.tick))hp.push(site.hp)
      }
      assert.deepEqual(shots,[1,17])
      assert.deepEqual(hp,repair?[150,135,345,330]:[90,45,45,0])
      assert.equal(game.entities.includes(site),repair)
      assert.equal(game.projectiles,undefined)
    }
  })

  test(profile+' shell survives upgrade, source death and target loss without friendly fire',()=>{
    const {game,gun,site,worker}=siege(profile)
    const friendly=game.entities.find(e=>e.owner===0&&e.type==='villager')
    step(game)
    const view=playerView(game,0,updateVision(game)[0])
    assert.equal(view.projectiles,undefined)
    assert.equal(view.entities.find(e=>e.id===gun.id).shot.flight,5)
    const fog={vision:'0'.repeat(10000),known:[]}
    assert.equal(playerView(game,0,fog).entities.find(e=>e.id===gun.id).shot,undefined)
    equip(gun,catalogue(profile).byId.get('heavy-mortar'))
    gun.hp=0
    site.hp=0
    worker.x=friendly.x=31
    friendly.z=worker.z
    until(game,6)
    assert.equal(worker.hp,worker.maxHp-45)
    assert.equal(friendly.hp,friendly.maxHp)
  })

  test(profile+' moving target escapes and other explosives use catalogue ranges',()=>{
    const {game,gun,worker}=siege(profile)
    worker.x=29
    assert.equal(command(game,0,{type:'attack',ids:[gun.id],target:worker.id}),null)
    step(game)
    worker.x=32
    until(game,6)
    assert.equal(worker.hp,worker.maxHp)
    for(const kind of ['hand-cannon','trench-mortar','heavy-mortar','grenade-launcher','bazooka']){
      const unit=catalogue(profile).byId.get(kind),span=unit.range+2
      const {game,gun}=siege(profile,kind,span)
      step(game)
      assert.equal(gun.shot.flight,Math.ceil(span/2))
      const outside=siege(profile,kind,span+.1)
      step(outside.game)
      assert.equal(outside.gun.shot,undefined)
    }
  })
}

test('mid-flight save resumes with identical replay and strict component validation',t=>{
  const dir=mkdtempSync(join(tmpdir(),'earth-shell-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'save.json')
  for(const direct of [false,true]){
    const {game,site}=siege()
    if(direct)delete game.ballistics
    let fog=updateVision(game)
    const log=recordFrom(game,fog)
    step(game)
    fog=updateVision(game,fog)
    assert.equal(site.hp,direct?45:90)
    const data={version:1,seats:[null,null],game,fog,replay:log}
    checkSave(data)
    saveMatch(file,data)
    const restored=JSON.parse(readFileSync(file,'utf8'))
    checkSave(restored)
    assert.equal(restored.format.components.ballistics,direct?undefined:1)
    if(!direct){
      for(const change of [{due:0},{due:7},{unit:'spearman'},{x:null},{owner:2}]){
        const copy=structuredClone(data)
        Object.assign(copy.game.projectiles[0],change)
        assert.throws(()=>checkSave(copy),/Geschoss/)
      }
      const invalid=structuredClone(data)
      delete invalid.replay.initial.game.ballistics
      assert.throws(()=>checkSave(invalid),/Geschossversion/)
    }
    for(let i=2;i<=22;i++){
      step(game)
      fog=updateVision(game,fog)
      step(restored.game)
      restored.fog=updateVision(restored.game,restored.fog)
      assert.equal(checksum(game),checksum(restored.game))
    }
    assert.equal(checksum(game),checksum(replay(log,22)))
  }
})

test('visible trajectory stays fixed when both endpoints move and stops at impact',()=>{
  const {game,gun,site}=siege()
  step(game)
  const scene=new Scene(),show=fireEffects(scene,()=>0)
  const a=new Object3D(),b=new Object3D(),nodes=new Map([[gun.id,a],[site.id,b]])
  a.userData.shot=gun.shot
  show(nodes,0,3.5)
  const trace=scene.children[0]
  assert.equal(trace.position.x,25)
  b.position.x=40
  a.position.x=2
  show(nodes,0,3.5)
  assert.equal(trace.position.x,25)
  show(nodes,0,6)
  assert.equal(trace.visible,false)
})

test('simultaneous launches cannot damage allied troops or unstarted foundations',()=>{
  const {game,gun,site,worker}=siege()
  const second=game.entities.find(e=>e.owner===0&&e.type==='soldier'&&e!==gun)
  equip(second,catalogue('EE').byId.get('trench-mortar'))
  Object.assign(second,{x:20.1,z:11,order:{...gun.order}})
  const ally={...worker,id:game.nextId++,x:31,owner:2}
  const plan={...site,id:game.nextId++,x:29,planned:true,buildLeft:10}
  game.teams=[0,1,0]
  game.players.push(structuredClone(game.players[0]))
  game.entities.push(ally,plan)
  step(game)
  assert.deepEqual(game.projectiles.map(p=>p.due),[6,6])
  until(game,6)
  assert.equal(site.hp,0)
  assert.equal(ally.hp,ally.maxHp)
  assert.equal(plan.hp,90)
  assert.equal(game.projectiles,undefined)
})
