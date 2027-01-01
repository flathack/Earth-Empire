import {kernel} from '../web/kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mountedFigure,mountedUnits} from '../web/mounts.js'
import {pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'
import {Scene,Object3D,Vector3} from 'three'
import {siege} from './helpers/siege.js'
import {command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {recordFrom,replay,checksum} from '../src/replay.js'
import {fireEffects} from '../web/fire.js'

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
    assert.equal(restored.format.components.ballistics,direct?undefined:2)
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

test('mounted arrows leave the posed bow and follow the arc toward the opposing rider',()=>{
  for(const unit of mountedUnits){
    const scene=new Scene(),show=fireEffects(scene,()=>0)
    const source=mountedFigure(unit,0x4398cc,1),target=mountedFigure('elephant-archer',0xff0000,2)
    const nodes=new Map([[1,source],[2,target]])
    source.position.set(1,.7,2)
    source.rotation.y=1.1
    target.position.set(11,.2,4)
    target.rotation.y=-1
    detail(source,10)
    pose(source,{id:1,order:{type:'attack'}},250,false)
    pose(target,{id:2},210,true)
    source.userData.shot=Object.freeze({time:10,target:2})
    const bow=source.userData.rider.children[2].children[1].children[0].children[0]
    const origin=bow.getWorldPosition(new Vector3())
    const aim=target.userData.rider.localToWorld(new Vector3(0,1.24,0))
    const delta=aim.clone().sub(origin),length=delta.length()
    const transforms=()=>{
      const values=[]
      for(const root of nodes.values())root.traverse(part=>values.push(...part.position,...part.quaternion,...part.scale,part.visible))
      return values
    }
    for(const f of [0,.25,.75,.999]){
      const before=transforms()
      show(nodes,10+135*f,0)
      assert.deepEqual(transforms(),before)
      const trace=scene.children[0]
      assert.ok(trace.material.vertexColors)
      assert.equal(trace.scale.y,source.userData.rider.scale.y)
      const colours=trace.geometry.attributes.color
      assert.equal(new Set(Array.from({length:colours.count},(_,i)=>colours.getX(i))).size,3)
      const expected=origin.clone().lerp(aim,f)
      expected.y+=length*f*(1-f)
      assert.ok(trace.position.distanceTo(expected)<1e-8)
      const tangent=delta.clone()
      tangent.y+=length*(1-2*f)
      assert.ok(new Vector3(0,1,0).applyQuaternion(trace.quaternion).distanceTo(tangent.normalize())<1e-8)
      source.position.x+=.2
    }
    show(nodes,145,0)
    assert.equal(scene.children[0].visible,false)
    releaseRig(source)
    releaseRig(target)
  }
})

for(const profile of ['EE','AoC']){
  test(profile+' resignation cancels even a shell due on this tick',()=>{
    for(const tick of [1,5]){
      const {game,site,worker}=siege(profile)
      worker.x=site.x+1
      until(game,tick)
      assert.equal(game.projectiles[0].due,6)
      assert.equal(command(game,0,{type:'resign'}),null)
      step(game)
      assert.equal(game.projectiles,undefined)
      assert.equal(site.hp,90)
      assert.equal(worker.hp,worker.maxHp)
    }
  })

  test(profile+' current diplomacy and positions decide splash after launch',()=>{
    for(const peace of [true,false]){
      const {game,site,worker}=siege(profile)
      Object.assign(game,{diplomacy:1,stances:[0,0]})
      until(game,5)
      if(peace)assert.equal(command(game,0,{type:'diplomacy',version:1,mask:2,gifts:[]}),null)
      // A new contact enters the blast. Another enters the bounding square
      // but remains outside the circular blast.
      const corner=game.entities.find(e=>e.owner===1&&e.type==='villager'&&e!==worker)
      Object.assign(worker,{x:site.x+1.8,z:site.z})
      Object.assign(corner,{x:site.x+1.8,z:site.z+1.8})
      step(game)
      assert.equal(game.projectiles,undefined)
      assert.equal(site.hp,peace?90:45)
      assert.equal(worker.hp,worker.maxHp-(peace?0:45))
      assert.equal(corner.hp,corner.maxHp)
    }
  })

  test(profile+' earlier arrival does not reorder remaining shells',()=>{
    const {game,gun,site}=siege(profile)
    const guns=[]
    for(const [i,span] of [2,8].entries()){
      const extra={...gun,id:game.nextId++,x:site.x-span,order:{...gun.order}}
      game.entities.push(extra)
      guns[i]=extra
    }
    step(game)
    assert.deepEqual(game.projectiles.map(p=>p.due),[6,2,5])
    step(game)
    assert.equal(site.hp,45)
    assert.deepEqual(game.projectiles.map(p=>p.id),[gun.id,guns[1].id])
    until(game,5)
    assert.equal(site.hp,0)
    assert.deepEqual(game.projectiles.map(p=>p.id),[gun.id])
    step(game)
    assert.equal(game.projectiles,undefined)
  })
}

test('salvo buffer preserves exact radial hits and entity order after growth and shrinkage',()=>{
  const radii=[.35,.7,1.25,1.65,2,3,4,-1]
  for(const [count,shots] of [[1,1],[2048,1024],[0,0],[128,64],[2048,32],[127,256]]){
    const ptr=kernel.blast_buffer(count)
    const rows=new Float64Array(kernel.memory.buffer,ptr,3*count)
    for(let i=0;i<count;i++)rows.set([(i%83-41)*.37,(i%31-15)*.27,radii[i%8]],i*3)
    const data=rows.slice()
    kernel.blast_prepare(shots)
    for(let n=0;n<40;n++){
      const x=n*.71-14,z=n*.13-3
      const hit=i=>kernel.blast_divisor(152,true,false,Math.hypot(x-data[i*3],z-data[i*3+1]),data[i*3+2])
      const all=Array.from({length:count},(_,i)=>i).filter(hit)
      const result=kernel.blast_query(x,z)
      const words=new Uint32Array(kernel.memory.buffer,result,count+1)
      assert.deepEqual([...words.subarray(1,1+words[0])].filter(hit),all)
    }
  }
})

test('flight schedule retains safe integer ticks and launch order through mixed waves',()=>{
  const now=2**32+11
  for(const n of [0,1,8192,13,0]){
    const ptr=kernel.flight_buffer(n)
    const input=new Float64Array(kernel.memory.buffer,ptr,2*n)
    const arrivals=[],pending=[]
    for(let i=0;i<n;i++){
      const resigned=i%5===1,due=now+i%4-1
      input[2*i]=due
      input[2*i+1]=Number(resigned)
      if(!resigned)(due<=now?arrivals:pending).push(i)
    }
    const result=kernel.flight_advance(now)
    const expected=[arrivals.length,pending.length,...arrivals,...pending]
    assert.deepEqual([...new Uint32Array(kernel.memory.buffer,result,expected.length)],expected)
  }
})
