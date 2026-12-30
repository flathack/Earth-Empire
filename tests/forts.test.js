import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {updateVision,playerView,canTarget} from '../src/visibility.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {refund} from '../web/construction.js'
import {buildingHealth,sightRadius} from '../web/building-stats.js'
import {kernel} from '../web/kernel.js'
import {
  forts,fortLatest,fortSpec,fortSupported,fortAvailable,fortSight,fortHealth,fortRefund,
  fortIshtar,fortScale,fortTowerRange
} from '../web/forts.js'

const ids=[3,4,5,6]
const line={type:'wallLine',version:fortLatest,ids,x:-23.83720930232552,z:9.883720930232684,endX:-19.942654877613442,endZ:11.439255511854416}
const build=(kind,x=line.x,z=line.z)=>({type:'build',kind,x,z,ids})
const run=(game,n)=>{while(n--)step(game)}
function complete(game,cmd){
  assert.equal(command(game,0,cmd),null)
  const site=game.entities.at(-1)
  for(let i=0;i<1800&&site.buildLeft;i++)step(game)
  assert.equal(site.buildLeft,0)
  return site
}

test('fort rules are versioned in the Rust core and keep the project table',()=>{
  assert.equal(fortLatest,4)
  assert.equal(kernel.fort_latest(),4)
  assert.equal(fortSupported(1),true)
  assert.equal(fortSupported(2),true)
  assert.equal(fortSupported(0),false)
  assert.equal(fortSupported(3),true)
  assert.equal(fortSupported(5),false)
  for(const revision of [1,2,3,4]){
    assert.deepEqual(fortSpec('wall',revision),{stone:15,ticks:35,hp:450})
    assert.deepEqual(fortSpec('gate',revision),{stone:60,wood:30,ticks:90,hp:750})
    assert.deepEqual(fortSpec('tower',revision),{stone:100,wood:75,ticks:140,hp:900})
    assert.deepEqual(forts.wall,fortSpec('wall',fortLatest))
    assert.equal(fortAvailable('wall',2,revision),false)
    assert.equal(fortAvailable('wall',3,revision),true)
    assert.equal(fortAvailable('gate',2,revision),false)
    assert.equal(fortAvailable('gate',3,revision),true)
    assert.equal(fortAvailable('tower',1,revision),true)
    assert.equal(fortSight('wall',0,revision),12)
    assert.equal(fortSight('tower',3,revision),15)
    assert.equal(sightRadius('wall',3,revision),15)
    assert.equal(fortHealth('tower',150,revision),900)
    assert.equal(buildingHealth('tower',{tech:['pulley','concrete','buildingCodes']},revision),900)
    assert.equal(fortRefund('gate',30,1,3,revision),10)
    assert.equal(fortTowerRange(revision),9)
    assert.equal(kernel.tower_damage(revision,9,true),12)
    assert.equal(kernel.tower_damage(revision,9.001,true),0)
    assert.equal(kernel.tower_reload(revision),10)
    assert.ok(kernel.tower_prefer(revision,8,2,8,3))
    assert.ok(!kernel.tower_prefer(revision,8,3,8,2))
    assert.equal(fortIshtar(450,false,revision),675)
    assert.equal(fortIshtar(450,true,revision),900)
    assert.equal(fortScale(101,450,675,revision),152)
    assert.equal(fortScale(300,900,450,revision),150)
  }
  for(const bad of [0,5,2**32+3,3-2**32]){
    assert.equal(fortSpec('wall',bad),null)
    assert.equal(fortAvailable('wall',3,bad),false)
    assert.equal(fortSight('wall',0,bad),0)
    assert.equal(fortHealth('wall',0,bad),0)
    assert.equal(fortRefund('wall',15,1,3,bad),0)
    assert.equal(fortTowerRange(bad),0)
  }
})

for(const profile of ['EE','AoC']){
  const make=(opts={},count=2)=>createGame(count,{profile,startEpoch:14,stock:'deathmatch',...opts})
  test(profile+' atomic free wall drag, cancellation, visibility, save and replay',()=>{
    const game=make(),fog=updateVision(game)
    assert.equal(game.forts,fortLatest)
    const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
    const stock=game.players[0].stone
    for(const bad of [{version:1},{version:2},{version:3},{version:5},{endZ:NaN},{endX:49},{endZ:0},{ids:[1]},{endX:-10,endZ:16}]){
      const before=checksum(game)
      assert.ok(command(game,0,{...line,...bad}))
      assert.equal(checksum(game),before)
    }
    game.players[0].stone=45
    assert.equal(command(game,0,line),'resources')
    assert.equal(game.players[0].stone,45)
    game.players[0].stone=stock
    assert.equal(command(game,0,line),null)
    recordOrder(data,0,1,line)
    const walls=game.entities.filter(e=>e.type==='wall')
    assert.equal(walls.length,4)
    assert.ok(walls.every(wall=>!('facing' in wall)))
    assert.deepEqual([walls[0].x,walls[0].z,walls[3].x,walls[3].z],[line.x,line.z,line.endX,line.endZ])
    const cancel={type:'abandon',ids:[walls[3].id]}
    assert.equal(command(game,1,cancel),'ownership')
    assert.equal(command(game,0,cancel),null)
    recordOrder(data,0,2,cancel)
    assert.equal(game.players[0].stone,stock-45)
    for(const ticks of [15,350]){
      run(game,ticks)
      data.fog=updateVision(game,data.fog)
      assert.ok(!playerView(game,1,data.fog[1]).entities.some(e=>e.type==='wall'))
      assert.ok(!canTarget(game,data.fog[1],{type:'attack',target:walls[0].id},1))
      const {payload,format}=JSON.parse(JSON.stringify(encodeMatch(data)))
      checkSave({...payload,format})
      assert.equal(checksum(replay(payload.replay,game.tick)),checksum(game))
    }
    assert.ok(walls.slice(0,3).every(e=>e.hp===fortSpec('wall',game.forts).hp&&!e.buildLeft))
    const partial={...walls[0],buildLeft:walls[0].buildTotal>>1}
    assert.equal(refund(partial,'stone',game.forts),7)
    data.replay.orders[0].cmd.version=1
    assert.throws(()=>checkSave(data),/Mauerzug/)
    data.replay.orders[0].cmd.version=line.version
    data.replay.initial.game.forts=5
    assert.throws(()=>checkSave(data),/Befestigung/)
  })

  test(profile+' revision 1 saves and replays remain readable',()=>{
    const game=make()
    game.forts=1
    const legacy={...line,version:1}
    const fog=updateVision(game)
    const data={version:1,seats:['a','b'],game,fog,replay:recordFrom(game,fog)}
    const before=checksum(game)
    assert.equal(command(game,0,{...legacy,version:2}),'invalid')
    assert.equal(checksum(game),before)
    assert.equal(command(game,0,legacy),null)
    recordOrder(data,0,1,legacy)
    run(game,40)
    data.fog=updateVision(game,data.fog)
    const {payload,format}=JSON.parse(JSON.stringify(encodeMatch(data)))
    assert.equal(format.components.forts,1)
    checkSave({...payload,format})
    assert.equal(checksum(replay(payload.replay,40)),checksum(game))
    const wrong=JSON.parse(JSON.stringify({...payload,format}))
    wrong.replay.orders[0].cmd.version=2
    assert.throws(()=>checkSave(wrong),/Mauerzug/)
    const unsupported=JSON.parse(JSON.stringify({...payload,format}))
    unsupported.game.forts=5
    unsupported.replay.initial.game.forts=5
    unsupported.replay.orders=[]
    assert.throws(()=>checkSave(unsupported),/Befestigungsversion/)
    const bare=make()
    delete bare.forts
    checkSave({version:1,seats:['a','b'],game:bare})
  })

  test(profile+' early towers, old saves, allied passage, hostile detour and destruction',()=>{
    const early=make({startEpoch:1})
    for(const type of ['gate','wall'])assert.equal(command(early,0,build(type)),'epoch')
    assert.equal(command(early,0,build('tower')),null)
    const game=make({},3)
    delete game.forts
    assert.equal(command(game,0,build('gate')),'epoch')
    game.forts=5
    assert.equal(command(game,0,build('gate')),'epoch')
    game.forts=1
    const gate=complete(game,build('gate'))
    for(const owner of [0,1]){
      for(const allied of [true,false]){
        const match=structuredClone(game)
        match.teams=allied?[0,0,2]:[0,1,2]
        const unit=match.entities.find(e=>e.owner===owner&&e.type==='villager')
        Object.assign(unit,{x:gate.x,z:gate.z+4})
        assert.equal(command(match,owner,{type:'move',ids:[unit.id],x:gate.x,z:gate.z-3}),null)
        let closest=Infinity
        for(let i=0;i<50;i++){
          step(match)
          closest=Math.min(closest,Math.hypot(unit.x-gate.x,unit.z-gate.z))
        }
        assert.ok(owner===0||allied?closest<.3:closest>=1.6-1e-8)
        assert.ok(Math.abs(unit.z-(gate.z-3))<.1)
      }
    }
    const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
    Object.assign(enemy,{x:gate.x,z:gate.z+2})
    gate.hp=1
    assert.equal(command(game,1,{type:'attack',ids:[enemy.id],target:gate.id}),null)
    run(game,5)
    assert.ok(!game.entities.includes(gate))
  })

  test(profile+' a unilateral treaty change closes the cached gate route and peace restores it',()=>{
    const game=make({},3),gate=complete(game,build('gate'))
    Object.assign(game,{teams:[0,0,2],diplomacy:1,stances:[2,1,0]})
    const unit=game.entities.find(e=>e.owner===1&&e.type==='villager')
    function cross(open){
      Object.assign(unit,{x:gate.x,z:gate.z+4})
      assert.equal(command(game,1,{type:'move',ids:[unit.id],x:gate.x,z:gate.z-3}),null)
      let closest=Infinity
      for(let i=0;i<60;i++){
        step(game)
        closest=Math.min(closest,Math.hypot(unit.x-gate.x,unit.z-gate.z))
      }
      assert.ok(open?closest<.3:closest>=1.6-1e-8)
      assert.ok(Math.hypot(unit.x-gate.x,unit.z-gate.z+3)<.1)
    }
    cross(true)
    assert.equal(command(game,0,{type:'diplomacy',version:1,mask:0,gifts:[]}),null)
    cross(false)
    assert.equal(command(game,0,{type:'diplomacy',version:1,mask:2,gifts:[]}),null)
    cross(true)
  })

  test(profile+' own and allied units pass a slanting wall gate while enemies detour',()=>{
    const game=make({},3)
    const gate=complete(game,build('gate'))
    const u=Math.SQRT1_2,nx=-u,nz=u
    const walls=[]
    for(const sign of [-1,1]){
      const a={x:gate.x+sign*2.5*u,z:gate.z+sign*2.5*u}
      const b={x:gate.x+sign*4.17*u,z:gate.z+sign*4.17*u}
      assert.equal(command(game,0,{type:'wallLine',version:game.forts,ids,x:a.x,z:a.z,endX:b.x,endZ:b.z}),null)
    }
    for(const wall of game.entities.filter(e=>e.type==='wall')){
      wall.buildLeft=0
      delete wall.planned
      wall.hp=wall.maxHp=fortSpec('wall',game.forts).hp
      walls.push(wall)
    }
    assert.equal(walls.length,4)
    for(const wall of walls)assert.ok(Math.abs((wall.x-gate.x)*u+(wall.z-gate.z)*u)>=2.5-1e-8)
    for(const owner of [0,1]){
      for(const allied of [true,false]){
        const match=structuredClone(game)
        match.teams=allied?[0,0,2]:[0,1,2]
        const unit=match.entities.find(e=>e.owner===owner&&e.type==='villager')
        Object.assign(unit,{x:gate.x+nx*4,z:gate.z+nz*4})
        assert.equal(command(match,owner,{type:'move',ids:[unit.id],x:gate.x-nx*3,z:gate.z-nz*3}),null)
        let closest=Infinity
        for(let i=0;i<100;i++){
          step(match)
          closest=Math.min(closest,Math.hypot(unit.x-gate.x,unit.z-gate.z))
        }
        assert.ok(owner===0||allied?closest<.3:closest>=1.6-1e-8)
        assert.ok(Math.hypot(unit.x-(gate.x-nx*3),unit.z-(gate.z-nz*3))<.1)
      }
    }
  })

  test(profile+' tower only fires on hostile troops in reach',()=>{
    const game=make({},3),tower=complete(game,build('tower'))
    const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
    Object.assign(enemy,{x:tower.x,z:tower.z+8})
    game.teams=[0,0,2]
    const before=enemy.hp
    step(game)
    assert.equal(enemy.hp,before)
    game.teams=[0,1,2]
    step(game)
    assert.equal(enemy.hp,before-12)
    enemy.z+=2
    run(game,15)
    assert.equal(enemy.hp,before-12)
  })

  for(const moraleMode of ['scenario','tournament']){
    for(const revision of [1,2,3,4]){
      test(profile+' Ishtar before and after construction, wounds and final loss · '+moraleMode+' · v'+revision,()=>{
        const game=make({moraleMode})
        game.forts=revision
        const wall=complete(game,build('wall')),gate=complete(game,build('gate',-21,10))
        wall.hp=101
        const first=complete(game,build('ishtar',-3.125,10))
        const tower=complete(game,build('tower',-25,15))
        const second=complete(game,build('ishtar',7.125,10))
        const factor=moraleMode==='tournament'?2:1.5
        first.hp=0
        step(game)
        for(const e of [wall,gate,tower])assert.equal(e.maxHp,fortSpec(e.type,revision).hp*factor)
        assert.equal(wall.hp,Math.ceil(101*factor))
        tower.hp=300
        checkSave({version:1,seats:['a','b'],game})
        second.hp=0
        step(game)
        assert.equal(wall.hp,101)
        assert.equal(tower.hp,300/factor)
        for(const e of [wall,gate,tower])assert.equal(e.maxHp,fortSpec(e.type,revision).hp)
      })
    }
  }
}

for(const profile of ['EE','AoC']){
  test(profile+' converts a complete diagonal five-wall span without cost and replays the gate',()=>{
    const game=createGame(2,{profile,startEpoch:3,stock:'deathmatch'})
    const cmd={...line,endX:line.x+6.03,endZ:line.z+2.41}
    const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    const walls=game.entities.filter(e=>e.type==='wall')
    assert.equal(walls.length,5)
    const center=walls[2],id=center.id
    const order={type:'openGate',kind:'gate',ids:[id]}
    assert.equal(command(game,0,order),'site')
    run(game,600)
    const before=checksum(game)
    assert.equal(command(game,1,order),'ownership')
    assert.equal(command(game,0,{...order,ids:[id,id]}),'invalid')
    assert.equal(command(game,0,{...order,ids:[walls[1].id]}),'site')
    assert.equal(checksum(game),before)
    for(const forts of [1,2]){
      const old=structuredClone(game)
      old.forts=forts
      assert.equal(command(old,0,order),'invalid')
      checkSave({version:1,seats:['a','b'],game:old})
    }
    for(const change of [{owner:1},{buildLeft:1},{planned:true},{hp:0},{z:walls[4].z+.1}]){
      const broken=structuredClone(game)
      Object.assign(broken.entities.find(e=>e.id===walls[4].id),change)
      assert.equal(command(broken,0,order),'site')
    }
    const blocked=structuredClone(game)
    Object.assign(blocked.entities.find(e=>e.id===ids[0]),{x:center.x,z:center.z+1.4})
    assert.equal(command(blocked,0,order),'site')
    for(const patch of [
      {hp:2**32+1},{hp:1.5},{maxHp:2**32+450},{buildTotal:'35'},
      {buildTotal:2**32+35},{buildLeft:null},{ishtarBase:0},{ishtarBase:null},
      {ishtarBase:450,maxHp:900},{ishtarBase:450,maxHp:675,buildLeft:1}
    ]){
      const bad=structuredClone(game)
      Object.assign(bad.entities.find(e=>e.id===id),patch)
      const before=structuredClone(bad)
      assert.equal(command(bad,0,order),'site')
      assert.deepEqual(bad,before)
      assert.throws(()=>checkSave({version:1,seats:['a','b'],game:bad}),/Befestigung/)
    }
    const boosted=structuredClone(game)
    const damaged=boosted.entities.find(e=>e.id===id)
    Object.assign(damaged,{ishtarBase:450,hp:225,maxHp:675})
    assert.equal(command(boosted,0,order),null)
    assert.deepEqual([damaged.hp,damaged.maxHp,damaged.ishtarBase],[375,1125,750])
    checkSave({version:1,seats:['a','b'],game:boosted})
    const tournament=structuredClone(game)
    tournament.settings.moraleMode='tournament'
    const last=tournament.entities.find(e=>e.id===id)
    Object.assign(last,{ishtarBase:450,hp:1,maxHp:900})
    assert.equal(command(tournament,0,order),null)
    assert.deepEqual([last.hp,last.maxHp,last.ishtarBase],[2,1500,750])
    for(const snapshot of [boosted,tournament]){
      const fog=updateVision(snapshot)
      const match={version:1,seats:['a','b'],game:snapshot,fog,replay:recordFrom(snapshot,fog)}
      const {payload,format}=JSON.parse(JSON.stringify(encodeMatch(match)))
      checkSave({...payload,format})
      assert.equal(checksum(payload.game),checksum(snapshot))
      payload.replay.initial.game.entities.find(e=>e.id===id).ishtarBase=450
      assert.throws(()=>checkSave({...payload,format}),/Befestigung/)
    }
    const stock=structuredClone(game.players),{x,z}=center
    assert.equal(command(game,0,order),null)
    recordOrder(data,0,2,order)
    assert.deepEqual(game.players,stock)
    assert.deepEqual([center.id,center.x,center.z,center.type,center.hp,center.buildTotal],[id,x,z,'gate',750,90])
    assert.equal(command(game,0,order),'site')
    const length=Math.hypot(cmd.endX-cmd.x,cmd.endZ-cmd.z)
    const nx=(cmd.z-cmd.endZ)/length,nz=(cmd.endX-cmd.x)/length
    for(const allied of [true,false]){
      const match=createGame(3,{profile,startEpoch:3,stock:'deathmatch'})
      for(const wall of walls)match.entities.push({...wall,id:match.nextId++})
      match.teams=allied?[0,0,2]:[0,1,2]
      const walker=match.entities.find(e=>e.owner===1&&e.type==='villager')
      Object.assign(walker,{x:x+3*nx,z:z+3*nz})
      assert.equal(command(match,1,{type:'move',ids:[walker.id],x:x-3*nx,z:z-3*nz}),null)
      let closest=Infinity
      for(let i=0;i<120;i++){
        step(match)
        closest=Math.min(closest,Math.hypot(walker.x-x,walker.z-z))
      }
      assert.ok(allied?closest<.3:closest>=1.6-1e-8)
      assert.ok(Math.hypot(walker.x-x+3*nx,walker.z-z+3*nz)<.1)
    }
    run(game,10)
    data.fog=updateVision(game,data.fog)
    const saved=JSON.parse(JSON.stringify(encodeMatch(data)))
    checkSave({...saved.payload,format:saved.format})
    assert.equal(checksum(replay(saved.payload.replay,game.tick)),checksum(game))
    saved.payload.replay.orders[1].cmd.ids=[]
    assert.throws(()=>checkSave({...saved.payload,format:saved.format}),/Torumbau/)
  })
}

for(const profile of ['EE','AoC']){
  const startEpoch=profile==='EE'?14:15
  const make=()=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const order=(game,rank)=>({type:'research',ids:[game.entities.find(e=>e.owner===0&&e.type==='town').id],kind:'fortification'+rank})
  test(profile+' researches every fort rank in order with save, restart and replay parity',()=>{
    const game=make(),p=game.players[0],stock=p.stone
    const tower=complete(game,build('tower'))
    const data={version:1,seats:['a','b'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const hp=[900,1305,1575,2813,4163,4388,4725,4950]
    for(let i=1;i<=(profile==='EE'?6:7);i++){
      const cmd=order(game,i)
      assert.equal(command(game,0,cmd),null)
      recordOrder(data,0,i,cmd)
      assert.equal(command(game,0,cmd),'queued')
      run(game,i===6?19:89)
      assert.equal(tower.maxHp,hp[i-1])
      const saved=JSON.parse(JSON.stringify(encodeMatch(data)))
      checkSave({...saved.payload,format:saved.format})
      const resumed=saved.payload.game
      step(resumed)
      step(game)
      assert.equal(checksum(resumed),checksum(game))
      assert.equal(tower.maxHp,hp[i])
      assert.equal(tower.hp,hp[i])
      assert.equal(command(game,0,cmd),'epoch')
    }
    assert.equal(p.stone,stock-100-(profile==='EE'?1050:1150))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    checkSave(data)
    if(profile==='EE')assert.equal(command(game,0,order(game,7)),'invalid')
    const enemy=game.entities.find(e=>e.owner===1&&e.type==='villager')
    const distance=profile==='EE'?13:14
    Object.assign(enemy,{x:tower.x,z:tower.z+distance-.01})
    step(game)
    assert.equal(tower.shot.target,enemy.id)
  })
  test(profile+' rejects early ranks, old revisions, invalid queues and missing prerequisites',()=>{
    const game=make(),cmd=order(game,1)
    assert.equal(command(game,0,order(game,2)),'epoch')
    for(const forts of [1,2,3]){
      const old=structuredClone(game)
      old.forts=forts
      assert.equal(command(old,0,cmd),'invalid')
      old.players[0].tech.push(cmd.kind)
      assert.throws(()=>checkSave({version:1,seats:['a','b'],game:old}),/Forschungsstand/)
    }
    const early=createGame(2,{profile,startEpoch:2})
    assert.equal(command(early,0,order(early,1)),'epoch')
    assert.equal(command(game,0,cmd),null)
    for(const patch of [{left:0},{total:89},{paid:{stone:900}},{kind:'fortification2'}]){
      const bad=structuredClone(game)
      Object.assign(bad.entities.find(e=>e.id===cmd.ids[0]).queue[0],patch)
      assert.throws(()=>checkSave({version:1,seats:['a','b'],game:bad}),/Forschungsstand/)
    }
  })
  test(profile+' upgrades damaged Ishtar walls, converts them and upgrades a busy tower foundation',()=>{
    const game=make()
    const wallsCmd={...line,endX:line.x+6.03,endZ:line.z+2.41}
    assert.equal(command(game,0,wallsCmd),null)
    run(game,600)
    const wall=game.entities.filter(e=>e.type==='wall')[2]
    const wonder=complete(game,build('ishtar',-3.125,10))
    wall.hp=225
    assert.equal(command(game,0,order(game,1)),null)
    run(game,90)
    assert.equal(wall.hp,225)
    assert.equal(command(game,0,order(game,2)),null)
    run(game,89)
    assert.equal(command(game,0,build('tower',-25,15)),null)
    const tower=game.entities.at(-1)
    assert.equal(tower.maxHp,1305)
    step(game)
    assert.equal(tower.maxHp,1575)
    assert.ok(tower.buildLeft>0)
    assert.deepEqual([wall.ishtarBase,wall.maxHp,wall.hp],[499,fortIshtar(499,false),Math.ceil(fortIshtar(499,false)/3)])
    assert.equal(command(game,0,{type:'openGate',kind:'gate',ids:[wall.id]}),null)
    assert.equal(wall.ishtarBase,858)
    assert.equal(wall.maxHp,1287)
    run(game,500)
    assert.equal(tower.maxHp,fortIshtar(1575,false))
    wonder.hp=0
    step(game)
    assert.deepEqual([tower.maxHp,wall.maxHp],[1575,858])
    checkSave({version:1,seats:['a','b'],game})
    assert.equal(complete(game,build('wall',-20,17)).maxHp,499)
  })
}

test('capital refunds research and upgrades a partially completed damaged tower without healing it',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:4,stock:'deathmatch'})
  const capital=game.entities.find(e=>e.owner===0&&e.type==='town')
  capital.type='capital'
  const p=game.players[0],stock=p.stone
  const job={type:'research',kind:'fortification1',ids:[capital.id]}
  assert.equal(command(game,0,job),null)
  run(game,5)
  assert.equal(command(game,0,{...job,type:'cancel'}),null)
  assert.equal(p.stone,stock)
  p.stone=49
  assert.equal(command(game,0,job),'resources')
  p.stone=stock
  assert.equal(command(game,0,job),null)
  run(game,42)
  assert.equal(command(game,0,{...build('tower'),ids:[3]}),null)
  const site=game.entities.at(-1)
  run(game,47)
  assert.ok(site.completedHp>10&&site.buildLeft>0)
  site.hp-=10
  step(game)
  assert.equal(site.maxHp,1305)
  assert.ok(site.hp<site.completedHp&&site.buildLeft>0)
  const damage=site.completedHp-site.hp
  run(game,400)
  assert.equal(site.buildLeft,0)
  assert.equal(site.hp,1305-damage)
  assert.equal(sightRadius('tower',0,4,p),12)
  assert.equal(command(game,0,{...job,kind:'fortification2'}),null)
  run(game,90)
  assert.equal(sightRadius('tower',0,4,p),13)
  assert.equal(sightRadius('tower',0,4,game.players[1]),12)
})
