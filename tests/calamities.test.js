import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,hostile} from '../src/sim.js'
import {faithStep} from '../src/faith.js'
import {updateVision,playerView} from '../src/visibility.js'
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
        // Static targets sample both sides of each circle, independent of pathfinding.
        const x=10,z=30
        Object.assign(prophet,{x:x-range,z})
        Object.assign(temple,{x,z:z+ward})
        function probe(dx,dz,owner=1){
          const e={id:game.nextId++,owner,x:x+dx,z:z+dz,type:'house',hp:500,maxHp:500,queue:[]}
          game.entities.push(e)
          return e
        }
        const safe=probe(0,0),outside=probe(0,-.001)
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
