import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,hostile} from '../src/sim.js'
import {faithStep} from '../src/faith.js'
import {updateVision,playerView,canTarget,broadcastViews} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {invocationTarget,waterCourse} from '../web/faith.js'

const run=(game,n)=>{while(n-->0)step(game)}
function prepare(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  assert.equal(command(game,0,{type:'build',ids:[worker.id],kind:'temple',x:-10.125,z:8.25}),null)
  run(game,300)
  const temple=game.entities.find(e=>e.type==='temple')
  if(startEpoch===15){
    assert.equal(command(game,0,{type:'research',ids:[temple.id],kind:'prophetHp4'}),null)
    run(game,30)
  }
  assert.equal(command(game,0,{type:'train',ids:[temple.id],kind:'prophet'}),null)
  run(game,100)
  return {game,temple,prophet:game.entities.find(e=>e.type==='prophet')}
}

for(const profile of ['EE','AoC']){
  for(const [epoch,range,ward] of [[1,16,8],[3,18,9],[5,18,10],[7,20,11],[10,22,12],[profile==='EE'?14:15,22,12]]){
    for(const [kind,cost,radius,damage,count] of [['storm',40,5,6,4],['quake',70,7,12,3]]){
      test(profile+' epoch '+epoch+' '+kind+' boundary, pulse schedule, ward and replay',()=>{
        const {game,temple,prophet}=prepare(profile,epoch)
        if(kind==='storm')game.faith=6 // Last revision with point targeting.
        // Static targets sample both sides of each circle, independent of pathfinding.
        const x=10,z=30
        Object.assign(prophet,{x:x-range,z})
        Object.assign(temple,{x,z:z+ward+1})
        function probe(dx,dz,owner=1){
          const e={id:game.nextId++,owner,x:x+dx,z:z+dz,type:'house',hp:500,maxHp:500,queue:[]}
          game.entities.push(e)
          return e
        }
        const safe=probe(0,1),outside=probe(0,.999)
        const edge=probe(-radius,0),far=probe(-radius-.001,0),own=probe(0,-radius,0)
        const cmd={type:'invoke',ids:[prophet.id],kind,x,z}
        assert.equal(command(game,0,{...cmd,x:x+.001}),'target')
        assert.equal(prophet.power,100)
        const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
        const start=game.tick
        assert.equal(command(game,0,cmd),null)
        recordOrder(data,0,1,cmd)
        const rate=epoch===15?3:2
        let loaded
        const hits=[]
        for(let tick=0;tick<=40;tick++){
          const previous=edge.hp
          if(tick)step(game)
          if(loaded)step(loaded)
          if(tick===11){
            const copy=JSON.parse(JSON.stringify(data))
            checkSave(copy)
            loaded=copy.game
          }
          if(edge.hp!==previous)hits.push(game.tick-start)
          const hp=500-Math.min(count,Math.floor(tick/10))*damage
          assert.deepEqual([safe.hp,outside.hp,edge.hp,far.hp,own.hp],[500,hp,hp,500,hp])
          assert.equal(prophet.power,100-cost+Math.floor(tick/10)*rate)
          assert.equal(prophet.cooldown,40-tick)
          assert.equal(!!game.disasters,tick>=10&&tick<count*10)
        }
        assert.equal(checksum(game),checksum(loaded))
        assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
        run(game,10*Math.ceil(cost/rate)-40)
        assert.equal(prophet.power,100)
        console.log('calamity',profile,epoch,kind,'cost',cost,'regen',rate,'reach',range,'radius',radius,'ward',ward,'hits',hits.join(','))
      })
    }
  }

  test(profile+' quake refuses water before payment and during load, legacy rules remain playable',()=>{
    const {game,prophet}=prepare(profile,3)
    const cmd={type:'invoke',kind:'quake',ids:[prophet.id],x:-10,z:0}
    assert.equal(invocationTarget(game,prophet,cmd),false)
    assert.equal(command(game,0,cmd),'target')
    assert.equal(prophet.power,100)
    game.faith=profile==='EE'?1:2
    assert.equal(command(game,0,cmd),null)
    checkSave({game,version:1,seats:['a','b']})
    game.faith=3
    assert.throws(()=>checkSave({game,version:1,seats:['a','b']}),IncompatibleSave)
  })

  test(profile+' damage classes, friendly fire, immunity and unfinished wards',()=>{
    const game=createGame(3,{profile,startEpoch:5,stock:'deathmatch'})
    game.teams=[0,0,1]
    for(const kind of ['storm','quake','hurricane','volcano']){
      game.faith=kind==='storm'?6:7
      const types=['house','wall','gate','tower','boat','soldier','villager','prophet','farm']
      const hurt=kind==='volcano'?types:kind==='hurricane'?['boat']:kind==='quake'?['house','wall','gate','tower','farm']:['house','boat','farm']
      const targets=[0,1,2].flatMap(owner=>types.map(type=>({type,owner,hp:100,x:0,z:10})))
      const temple={type:'temple',owner:1,x:0,z:10,hp:100,buildLeft:1}
      game.entities=[...targets,temple]
      const pulse=()=>{
        game.disasters=[{owner:0,x:0,z:10,kind,next:game.tick,left:1}]
        faithStep(game,new Map(),hostile)
      }
      pulse()
      for(const e of targets)assert.equal(e.hp,hurt.includes(e.type)?kind==='volcano'?76:kind==='hurricane'?92:kind==='quake'?88:94:100,e.type)
      temple.buildLeft=0
      const hp=game.entities.map(e=>e.hp)
      pulse()
      assert.deepEqual(game.entities.map(e=>e.hp),hp)
    }
  })
}

for(const profile of ['EE','AoC']){
  test(profile+' hurricane steers without charging, rejects shore and ford, preserves private course across reload and replay',()=>{
    const {game,prophet}=prepare(profile,3)
    Object.assign(prophet,{x:-20,z:8})
    const cast={type:'invoke',ids:[prophet.id],kind:'hurricane',x:-20,z:0}
    game.faith=3
    assert.equal(command(game,0,cast),'target')
    game.faith=4
    assert.equal(command(game,0,{...cast,z:5}),'target')
    assert.equal(prophet.power,100)
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    assert.equal(command(game,0,cast),null)
    recordOrder(data,0,1,cast)
    run(game,10)
    const field=game.disasters[0]
    const course={...cast,type:'steer',x:-35}
    assert.equal(command(game,1,course),'ownership')
    assert.equal(command(game,0,{...course,x:12}),'target')
    assert.equal(command(game,0,{...course,z:4}),'target')
    assert.equal(command(game,0,course),null)
    recordOrder(data,0,2,course)
    assert.equal(prophet.power,22)
    run(game,10)
    assert.ok(Math.abs(field.x+23)<1e-8)
    const visible={vision:'2'.repeat(10000),known:[]}
    assert.deepEqual(playerView(game,1,visible).disasters,[{kind:'hurricane',x:field.x,z:0}])
    assert.equal(playerView(game,0,fog[0]).disasters[0].caster,prophet.id)
    const copy=JSON.parse(JSON.stringify(data))
    checkSave(copy)
    const bad=structuredClone(copy)
    bad.game.disasters[0].destination.x=10
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const turn={...course,x:-19}
    recordOrder(data,0,3,turn)
    for(const g of [game,copy.game]){
      assert.equal(command(g,0,turn),null)
      run(g,15)
      assert.equal(g.disasters[0].x,-19)
      assert.equal(g.disasters[0].destination,undefined)
    }
    for(const g of [game,copy.game])run(g,65)
    assert.equal(game.disasters,undefined)
    assert.equal(command(game,0,turn),'target')
    assert.equal(checksum(game),checksum(copy.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

test('generated coast blocks a hurricane between disconnected water points',()=>{
  const game=createGame(2,{mapType:'generated',terrainKind:1,mapSize:0,seed:42})
  const samples=[]
  for(let x=-44;x<=44;x+=2)for(let z=-44;z<=44;z+=2){
    const p={x,z}
    if(waterCourse(game,p,p))samples.push(p)
  }
  assert.ok(samples.some(a=>samples.some(b=>!waterCourse(game,a,b))))
  assert.ok(samples.some(a=>samples.some(b=>a!==b&&waterCourse(game,a,b))))
})

for(const profile of ['EE','AoC']){
  test(profile+' volcano hits at impact, survives caster loss, resumes in flight and respects vision',()=>{
    const {game,prophet}=prepare(profile,3)
    const x=-30,z=profile==='EE'?25:0
    Object.assign(prophet,{x,z:z+10})
    const cast={type:'invoke',ids:[prophet.id],kind:'volcano',x,z}
    game.faith=4
    assert.equal(command(game,0,cast),'target')
    game.faith=5
    assert.equal(command(game,0,{...cast,x:51}),'target')
    const house={id:game.nextId++,type:'house',hp:500,maxHp:500,queue:[],x:x+3,z,owner:1}
    game.entities.push(house)
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    assert.equal(command(game,0,cast),null)
    recordOrder(data,0,1,cast)
    assert.equal(prophet.power,0)
    run(game,15)
    const view=vision=>playerView(game,1,{vision:vision.repeat(10000),known:[]}).disasters
    assert.deepEqual(view('0'),[])
    assert.deepEqual(view('2'),[{kind:'volcano',x,z,left:8,next:game.tick+5}])
    const copy=JSON.parse(JSON.stringify(data))
    checkSave(copy)
    const bad=structuredClone(copy)
    bad.game.disasters[0].left=9
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const orphan=structuredClone(game)
    orphan.entities=orphan.entities.filter(e=>e.id!==prophet.id)
    run(orphan,5)
    assert.equal(orphan.entities.find(e=>e.id===house.id).hp,476)
    run(game,4)
    assert.equal(house.hp,500)
    step(game)
    assert.equal(house.hp,476)
    run(game,69)
    assert.equal(game.disasters[0].left,1)
    step(game)
    assert.equal(game.disasters,undefined)
    run(copy.game,75)
    assert.equal(checksum(game),checksum(copy.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

for(const profile of ['EE','AoC'])for(const kind of ['malaria','plague']){
  test(profile+' '+kind+' follows units, respects wards, fog, boarding, saves and replay',()=>{
    const {game,prophet,temple}=prepare(profile,1)
    const plague=kind==='plague'
    const [target,second,third]=game.entities.filter(e=>e.type==='villager'&&e.owner===0)
    const x=-25,z=24
    Object.assign(prophet,{x,z:z+6})
    Object.assign(target,{x,z,hp:plague?target.maxHp:12})
    Object.assign(second,{x:x+2,z})
    Object.assign(third,{x:x+4,z})
    const cast={type:'invoke',ids:[prophet.id],kind,...(plague?{target:target.id}:{x,z})}
    game.faith=5
    assert.equal(command(game,0,cast),'target')
    game.faith=6
    assert.equal(command(game,0,{...cast,target:temple.id,z:0}),'target')
    assert.equal(canTarget(game,{vision:'0'.repeat(10000)},cast,0),!plague)
    assert.equal(prophet.power,100)
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    assert.equal(command(game,0,cast),null)
    recordOrder(data,0,1,cast)
    run(game,5)
    checkSave(structuredClone(data))
    const moved=structuredClone(game)
    moved.entities.find(e=>e.id===target.id).x=40
    run(moved,5)
    assert.ok(!moved.entities.find(e=>e.id===target.id).affliction)
    const shielded=structuredClone(game)
    Object.assign(shielded.entities.find(e=>e.id===temple.id),{x,z,owner:1})
    run(shielded,5)
    assert.ok(!shielded.entities.find(e=>e.id===target.id).affliction)
    run(game,5)
    assert.deepEqual(target.affliction,{kind,left:plague?200:80})
    assert.equal(!!second.affliction,!plague)
    assert.equal(!!third.affliction,!plague)
    const boarding=structuredClone(game)
    const ship={id:boarding.nextId++,type:'boat',owner:0,x:-25,z:2,transport:true,passengers:[],hp:100}
    boarding.entities.push(ship)
    boarding.entities.find(e=>e.id===target.id).z=5
    assert.equal(command(boarding,0,{type:'board',ids:[target.id],target:ship.id}),'afflicted')
    const visible=playerView(game,1,{vision:'2'.repeat(10000),known:[]})
    assert.deepEqual(visible.entities.find(e=>e.id===target.id).affliction,target.affliction)
    const bad=structuredClone(data)
    bad.game.entities.find(e=>e.id===target.id).affliction.left++
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const copy=JSON.parse(JSON.stringify(data))
    checkSave(copy)
    run(game,20)
    if(plague){
      assert.equal(second.affliction.left,200)
      assert.ok(!third.affliction)
    }
    run(game,plague?220:60)
    run(copy.game,plague?240:80)
    if(plague)assert.ok(!game.entities.some(e=>[target,second,third].includes(e)))
    else assert.equal(target.hp,1)
    assert.ok(!game.entities.some(e=>e.affliction))
    assert.equal(checksum(game),checksum(copy.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

test('plague loses a hidden target mid-cast and excludes cyber units',()=>{
  const {game,prophet}=prepare('EE',1)
  const target=game.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(prophet,{x:-25,z:25})
  Object.assign(target,{x:-27,z:25,cyber:true})
  const cast={type:'invoke',ids:[prophet.id],kind:'plague',target:target.id}
  assert.equal(command(game,0,cast),'target')
  assert.equal(prophet.power,100)
  delete target.cyber
  const fog=updateVision(game)
  assert.ok(canTarget(game,fog[0],cast,0))
  assert.equal(command(game,0,cast),null)
  run(game,5)
  target.x=45
  const next=updateVision(game,fog)
  assert.equal(canTarget(game,next[0],cast,0),false)
  assert.equal(prophet.order,null)
  run(game,5)
  assert.ok(!target.affliction)
  assert.equal(prophet.power,27)
})

test('hospital heals after the status pulse, temple prevents damage and spread while clocks run',()=>{
  const {game,temple}=prepare('AoC',1)
  const [patient,other]=game.entities.filter(e=>e.type==='villager'&&e.owner===0)
  Object.assign(patient,{x:-25,z:25,hp:35,affliction:{kind:'plague',left:200}})
  Object.assign(other,{x:-24,z:25})
  game.entities.push({id:game.nextId++,type:'hospital',x:-26,z:25,owner:0,hp:500,maxHp:500,queue:[]})
  run(game,10)
  assert.equal(patient.hp,35-Math.ceil(patient.maxHp*.05)+2)
  const hp=patient.hp
  Object.assign(temple,{x:-25,z:25,owner:1})
  run(game,10)
  assert.equal(patient.hp,hp+2)
  assert.equal(patient.affliction.left,180)
  assert.ok(!other.affliction)
})

for(const profile of ['EE','AoC'])test(profile+' targeted fire follows a finite wave, checks visibility, wards, saves and replay',()=>{
  const {game,prophet,temple}=prepare(profile,1)
  Object.assign(prophet,{x:-30,z:30})
  Object.assign(temple,{x:-14,z:18})
  const house=(x,z=30,owner=1)=>{
    const site={id:game.nextId++,type:'house',x,z,hp:500,maxHp:500,owner,queue:[]}
    game.entities.push(site)
    return site
  }
  const main=house(-14),second=house(-9,30,0),third=house(-4),last=house(1)
  const far=house(6),ward=house(-14,26),outside=house(-14,35.001)
  if(profile==='AoC')game.entities.reverse()
  const cast={type:'invoke',ids:[prophet.id],kind:'storm',target:main.id}
  const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
  assert.equal(canTarget(game,{vision:'0'.repeat(10000)},cast,0),false)
  for(const target of [undefined,temple.id,prophet.id,second.id]){
    assert.equal(command(game,0,{...cast,target,x:main.x,z:main.z}),'target')
  }
  for(const type of ['wall','gate','tower','soldier','fish']){
    assert.equal(invocationTarget(game,prophet,{...main,type},'storm'),false)
  }
  assert.equal(prophet.power,100)
  assert.ok(invocationTarget(game,prophet,main,'storm'))
  // A second observer maintains vision at the very edge of cast range.
  const scout=game.entities.find(e=>e.owner===0&&e.type==='villager')
  Object.assign(scout,{x:-19,z:29})
  data.fog=updateVision(game)
  data.replay=recordFrom(game,data.fog)
  assert.ok(canTarget(game,data.fog[0],cast,0))
  assert.equal(command(game,0,cast),null)
  recordOrder(data,0,1,cast)
  run(game,9)
  checkSave(structuredClone(data))
  assert.equal(main.hp,500)
  step(game)
  assert.equal(main.burning,30)
  const seen=updateVision(game)
  assert.equal(playerView(game,0,seen[0]).entities.find(e=>e.id===main.id).burning,30)
  assert.ok(!seen[0].known.find(e=>e.id===main.id)?.burning)
  const bad=structuredClone(data)
  bad.game.entities.find(e=>e.id===main.id).burning=31
  assert.throws(()=>checkSave(bad),IncompatibleSave)
  const hp=()=>[main,second,third,last,far,ward,outside].map(e=>e.hp)
  assert.deepEqual(hp(),[494,500,500,500,500,500,500])
  run(game,10)
  assert.deepEqual(hp(),[488,494,500,500,500,500,500])
  const copy=JSON.parse(JSON.stringify(data))
  checkSave(copy)
  run(game,10)
  assert.deepEqual(hp(),[482,488,494,500,500,500,500])
  run(game,10)
  assert.deepEqual(hp(),[476,482,488,494,500,500,500])
  assert.ok(!game.entities.some(e=>e.burning))
  run(copy.game,20)
  assert.equal(checksum(game),checksum(copy.game))
  assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
})

test('moving fire ship ignites shoreline buildings only, temple extinguishes the ship',()=>{
  const {game,prophet,temple}=prepare('EE',1)
  Object.assign(prophet,{x:-30,z:6})
  const item=(type,x,z)=>{
    const e={id:game.nextId++,type,x,z,owner:1,hp:200,maxHp:200}
    game.entities.push(e)
    return e
  }
  const ship=item('boat',-30,1),other=item('boat',-25,1)
  const dock=item('dock',-25,5),old=item('dock',-30,5),tower=item('tower',-25,4)
  assert.equal(command(game,0,{type:'invoke',ids:[prophet.id],kind:'storm',target:ship.id}),null)
  function pulse(){
    for(let i=0;i<10;i++){
      game.tick++
      faithStep(game,new Map(game.entities.map(e=>[e.id,e])),hostile)
    }
  }
  pulse()
  assert.equal(ship.hp,194)
  ship.x=-25
  pulse()
  assert.deepEqual([ship,other,dock,old,tower].map(e=>e.hp),[188,200,194,200,200])
  Object.assign(temple,{x:-25,z:8})
  pulse()
  assert.equal(ship.burning,undefined)
  assert.equal(ship.hp,188)
})

test('legacy saves cannot inject active fires or status clocks',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:1})
  const town=game.entities.find(e=>e.type==='town')
  const citizen=game.entities.find(e=>e.type==='villager')
  const data={game,seats:['a','b'],version:1}
  game.faith=6
  town.burning=20
  assert.throws(()=>checkSave(data),IncompatibleSave)
  delete town.burning
  delete game.faith
  checkSave(data)
  citizen.affliction={kind:'malaria',left:20}
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

test('firestorm cancels on lost vision during the cast, before any fire starts',()=>{
  const {game,prophet}=prepare('EE',1)
  const town=game.entities.find(e=>e.type==='town'&&e.owner===1)
  Object.assign(prophet,{x:town.x-4,z:town.z})
  const cast={type:'invoke',ids:[prophet.id],kind:'storm',target:town.id}
  const fog=updateVision(game)
  assert.ok(canTarget(game,fog[0],cast,0))
  assert.equal(command(game,0,cast),null)
  run(game,5)
  Object.assign(prophet,{x:-45,z:-45})
  const unseen=updateVision(game,fog)
  assert.equal(canTarget(game,unseen[0],cast,0),false)
  assert.equal(prophet.order,null)
  run(game,5)
  assert.equal(town.burning,undefined)
  assert.equal(prophet.power,62)
})

for(const profile of ['EE','AoC']){
  test(profile+' temple rejects all six invocation centres before payment and keeps the v7 cast rules',()=>{
    const {game,prophet,temple}=prepare(profile,1)
    Object.assign(prophet,{x:-25,z:8})
    Object.assign(temple,{x:-25,z:6})
    const house={id:game.nextId++,owner:0,x:-25,z:14,type:'house',hp:500,maxHp:500,queue:[]}
    game.entities.push(house)
    const fog=updateVision(game)[0]
    for(const kind of ['quake','storm','volcano','plague','malaria','hurricane']){
      const unit=kind==='plague'?prophet:kind==='storm'?house:null
      const cast={type:'invoke',ids:[prophet.id],kind,...(unit?{target:unit.id}:{x:-25,z:kind==='hurricane'?0:14})}
      assert.equal(invocationTarget(game,prophet,unit??cast,kind),false,kind)
      assert.equal(canTarget(game,fog,cast,0),false,kind)
      assert.equal(command(game,0,cast),'target',kind)
      assert.equal(prophet.power,100)
      assert.equal(prophet.cooldown,0)
      const legacy=structuredClone(game)
      legacy.faith=7
      assert.equal(canTarget(legacy,fog,cast,0),true,kind)
      assert.equal(command(legacy,0,cast),null,kind)
    }
    const edge={type:'invoke',ids:[prophet.id],kind:'quake',x:-25,z:14.001}
    assert.equal(invocationTarget(game,prophet,edge),true)
    game.players[0].tech.push('templeWard1')
    assert.equal(command(game,0,edge),'target')
    temple.buildLeft=5
    assert.equal(command(game,0,edge),null)
    run(game,5)
    temple.buildLeft=0 // The building finishes during the cast.
    run(game,5)
    assert.equal(game.disasters,undefined)
    assert.equal(prophet.power,32)
  })

  test(profile+' concealed wards and foreign research do not leak through preview, payment or replay',()=>{
    const {game,prophet,temple}=prepare(profile,1)
    Object.assign(prophet,{x:-14,z:38})
    Object.assign(temple,{x:8,z:38,owner:1})
    const cast={type:'invoke',ids:[prophet.id],kind:'quake',x:0,z:38}
    const full={vision:'2'.repeat(10000),known:[]}
    const remembered={vision:'1'.repeat(10000),known:[temple]}
    const preview=fog=>{
      const view=playerView(game,0,fog)
      return invocationTarget(view,view.entities.find(e=>e.id===prophet.id),cast)
    }
    assert.equal(preview(full),false)
    assert.equal(canTarget(game,full,cast,0),false)
    assert.equal(preview(remembered),true)
    assert.equal(canTarget(game,remembered,cast,0),true)
    temple.x=8.001
    game.players[1].tech.push('templeWard1')
    assert.equal(preview(full),true)
    assert.equal(canTarget(game,full,cast,0),true)
    game.players[1].tech.pop()
    temple.x=8
    const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
    assert.ok(!playerView(game,0,fog[0]).entities.some(e=>e.id===temple.id))
    assert.ok(canTarget(game,fog[0],cast,0))
    assert.equal(command(game,0,cast),null)
    recordOrder(data,0,1,cast)
    run(game,9)
    assert.equal(prophet.order.left,1)
    const snapshot=structuredClone(data)
    checkSave(snapshot)
    step(game)
    step(snapshot.game)
    assert.equal(game.disasters,undefined)
    assert.equal(prophet.power,32)
    assert.equal(prophet.cooldown,30)
    assert.equal(checksum(game),checksum(snapshot.game))
    assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
  })
}

// Current live rules. The radius is measured at the first contact or impact,
// including an independent probe one millimetre outside on the opposite side.
for(const [profile,epoch,regen] of [['EE',1,2],['AoC',1,2],['AoC',15,3]]){
  for(const [kind,cost,radius,first,last,damage] of [
    ['storm',40,5,10,40,6],['quake',70,7,10,30,12],['hurricane',80,3,10,100,8],
    ['volcano',100,2,20,90,24],['malaria',50,4,20,90,6],['plague',75,2,20,210,5]
  ])test(profile+' '+epoch+' live '+kind+' cost, regeneration, radius, timing and protection',()=>{
    const {game,prophet,temple}=prepare(profile,epoch)
    const x=-30,z=kind==='hurricane'?0:30
    Object.assign(prophet,{x,z:z+9})
    const plague=kind==='plague',fire=kind==='storm',lava=kind==='volcano'
    const type=plague||kind==='malaria'?'villager':kind==='hurricane'?'boat':'house'
    function probe(dx,dz=0){
      const unit={id:game.nextId++,type,owner:0,x:x+dx,z:z+dz,hp:100,maxHp:100,queue:[],order:null}
      game.entities.push(unit)
      return unit
    }
    const initialImpact=lava?probe(3):null
    const primary=probe(0),edge=probe(lava?6:radius,lava?-3:0)
    const outside=probe(lava?6.001:-radius-.001,lava?-3:0)
    const cast={type:'invoke',ids:[prophet.id],kind,...(fire||plague?{target:primary.id}:{x,z})}
    const shielded=structuredClone(game)
    Object.assign(shielded.entities.find(e=>e.id===temple.id),{x,z:z+8})
    assert.equal(command(shielded,0,cast),'target')
    assert.equal(command(game,0,cast),null)
    assert.equal(prophet.power,100-cost)
    const hits=[]
    const refill=10*Math.ceil(cost/regen)
    for(let tick=1;tick<=Math.max(refill,last+20);tick++){
      const before=primary.hp
      step(game)
      assert.equal(prophet.power,Math.min(100,100-cost+regen*Math.floor(tick/10)))
      if(primary.hp!==before)hits.push([tick,before-primary.hp])
      if(lava&&tick<first)assert.equal(initialImpact.hp,100)
      if(tick===first)assert.equal((initialImpact??primary).hp,100-damage)
      if(tick===30&&plague)assert.equal(edge.affliction.left,200)
      if(tick===last)assert.ok(!primary.burning&&!primary.affliction&&!game.disasters)
    }
    assert.equal(outside.hp,100)
    assert.ok(edge.hp<100)
    if(lava){
      // First shot is three metres east. Last shot lands at the centre.
      assert.deepEqual(hits,[[last,damage]])
      assert.equal(edge.hp,100-damage)
    }else{
      assert.deepEqual(hits,Array.from({length:1+(last-first)/10},(_,i)=>[first+10*i,damage]))
    }
    console.log('live',profile,epoch,kind,'cost',cost,'regen',regen,'full',refill,'radius',radius,'last',hits.at(-1)[0])
  })
}

for(const profile of ['EE','AoC'])test(profile+' firestorm loses a submerged target before the next vision update',()=>{
  const {game,prophet}=prepare(profile,14)
  Object.assign(prophet,{x:10,z:6})
  const ship={id:game.nextId++,type:'boat',owner:1,x:10,z:0,hunter:true,hunterLevel:0,cooldown:0,hp:1000,maxHp:1000}
  const detector={...ship,id:game.nextId++,owner:0,x:18}
  game.entities.push(ship,detector)
  const fog=updateVision(game)
  const data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
  const cast={type:'invoke',ids:[prophet.id],kind:'storm',target:ship.id}
  const find=(view,id)=>view.entities.find(e=>e.id===id)
  assert.equal(canTarget(game,fog[0],cast,0),true)
  assert.equal(command(game,0,cast),null)
  assert.equal(find(playerView(game,0,fog[0]),prophet.id).order.target,ship.id)
  recordOrder(data,0,1,cast)
  const move={type:'move',ids:[detector.id],x:25,z:0}
  assert.equal(command(game,0,move),null)
  recordOrder(data,0,2,move)
  checkSave(structuredClone(data))
  // Probe a broadcast with a stale fog mask independently of the tick.
  detector.x=18.001
  assert.equal(canTarget(game,fog[0],cast,0),false)
  const before=checksum(game)
  const batch=broadcastViews(game)
  for(const view of [playerView(game,0,fog[0]),batch(0,fog[0])]){
    assert.equal(find(view,ship.id),undefined)
    assert.equal(find(view,prophet.id).order,null)
  }
  assert.ok(find(batch(1,fog[1]),ship.id))
  assert.equal(checksum(game),before)
  assert.equal(prophet.order.target,ship.id)
  // Replay only the accepted movement, without the probe displacement.
  detector.x=18
  step(game)
  assert.ok(detector.x>18)
  data.fog=updateVision(game,fog)
  assert.equal(prophet.order,null)
  assert.equal(prophet.power,60)
  run(game,9)
  assert.equal(ship.burning,undefined)
  assert.equal(ship.hp,1000)
  data.fog=updateVision(game,data.fog)
  const saved=JSON.parse(JSON.stringify(data))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
})
