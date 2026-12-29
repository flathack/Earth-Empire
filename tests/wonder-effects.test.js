import {updateVision,playerView,canTarget} from '../src/visibility.js'
import {population} from '../web/population.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,hostile} from '../src/sim.js'
import {faithStep} from '../src/faith.js'
import {populationDelta,wonderStep,wonderObserver,wonderSight,pharosRadius,pharosTerrain} from '../web/wonder-effects.js'

function setup(profile='EE',count=2){
  const game=createGame(count,{profile})
  game.wonders=1
  game.entities=[]
  const add=(type,props={})=>{
    const item={id:game.nextId++,type,owner:0,x:0,z:10,maxHp:100,hp:100,...props}
    game.entities.push(item)
    return item
  }
  return {game,add}
}

for(const profile of ['EE','AoC']){
  test(profile+' Zeus heals living citizens, soldiers and cargo once per second until the last copy falls',()=>{
    const {game,add}=setup(profile)
    const a=add('zeus'),b=add('zeus',{buildLeft:1})
    const wounded=['priest','prophet','soldier','villager'].map(type=>add(type,{hp:10}))
    const ship=add('boat',{hp:10,passengers:[{hp:10,maxHp:100}]})
    wounded.push(ship,ship.passengers[0])
    const others=[add('soldier',{hp:0}),add('soldier',{owner:1,hp:30}),add('house',{hp:50})]
    game.tick=9
    wonderStep(game)
    assert.ok(wounded.every(e=>e.hp===10))
    game.tick++
    wonderStep(game)
    assert.ok(wounded.every(e=>e.hp===11))
    b.buildLeft=0
    game.tick+=10
    wonderStep(game)
    assert.ok(wounded.every(e=>e.hp===12))
    a.hp=b.hp=0
    game.tick+=10
    wonderStep(game)
    assert.ok(wounded.every(e=>e.hp===12))
    assert.deepEqual(others.map(e=>e.hp),[0,30,50])
  })

  test(profile+' Ishtar preserves damage across save and removal, excludes plans and does not stack',()=>{
    for(const tournament of [false,true]){
      const {game,add}=setup(profile)
      if(tournament)game.settings.moraleMode='tournament'
      add('ishtar')
      add('ishtar')
      const forts=['tower','wall','gate'].map(type=>add(type,{hp:31}))
      const plan=add('wall',{planned:true})
      const enemy=add('tower',{owner:1})
      wonderStep(game)
      wonderStep(game)
      assert.ok(forts.every(e=>e.hp===(tournament?62:47)&&e.maxHp===(tournament?200:150)))
      assert.equal(plan.maxHp,100)
      assert.equal(enemy.maxHp,100)
      const loaded=JSON.parse(JSON.stringify(game))
      loaded.entities=loaded.entities.slice(2)
      wonderStep(loaded)
      for(const e of loaded.entities.slice(0,3)){
        assert.equal(e.hp,31)
        assert.equal(e.maxHp,100)
        assert.ok(!('ishtarBase' in e))
      }
    }
  })

  test(profile+' Babel converts the two nearest eligible extras, breaking ties by ID, and respects remaining capacity',()=>{
    for(const slots of [1,2,3]){
      const {game,add}=setup(profile)
      game.settings.worldLimit=100
      add('babel')
      const target=add('soldier',{owner:1,x:6,unit:'spearman'})
      const first=add('soldier',{owner:1,x:5,unit:'spearman'})
      const second=add('soldier',{owner:1,x:7,unit:'spearman'})
      const last=add('soldier',{owner:1,x:5,unit:'spearman'})
      const distant=add('soldier',{owner:1,x:9,unit:'spearman'})
      const priest=add('priest',{order:{type:'convert',target:target.id,left:1}})
      for(let i=0;i<49-slots;i++)add('villager')
      game.entities.reverse()
      faithStep(game,new Map(game.entities.map(e=>[e.id,e])),hostile)
      assert.equal(priest.order,null)
      assert.equal(target.owner,0)
      assert.equal(first.owner,slots>=2?0:1)
      assert.equal(second.owner,slots>=3?0:1)
      assert.equal(last.owner,1)
      assert.equal(distant.owner,1)
    }
  })

  test(profile+' Alexandria identifies standing enemy structures only, Pharos exact water contacts',()=>{
    const {game,add}=setup(profile,3)
    game.teams=[0,0,2]
    const library=add('alexandria')
    const tower=add('tower',{owner:2})
    const light=add('pharos',{x:10,z:0})
    const ship=add('boat',{owner:2,x:10+pharosRadius(),z:0})
    const observer=wonderObserver(game,0)
    assert.ok(observer(tower))
    assert.ok(observer(ship))
    assert.ok(!observer({...ship,x:ship.x+.01}))
    assert.ok(!observer({...ship,z:6,type:'soldier'}))
    assert.ok(!observer({...tower,owner:1}))
    assert.ok(!observer({...tower,planned:true}))
    assert.ok(!observer({...tower,buildLeft:3}))
    assert.ok(!observer({...tower,type:'villager'}))
    library.hp=0
    light.hp=0
    assert.ok(!wonderSight(game,0,tower))
    assert.ok(!wonderSight(game,0,ship))
  })

  test(profile+' competing colosseums redistribute only once per hostile pair',()=>{
    const {game,add}=setup(profile,4)
    game.teams=[0,0,1,2]
    game.settings.worldLimit=400
    const shifts=()=>game.players.map((_,owner)=>populationDelta(game,owner))
    add('colosseum')
    add('colosseum')
    const rival=add('colosseum',{owner:2,planned:true})
    assert.deepEqual(shifts(),[10,0,-5,-5])
    delete rival.planned
    assert.deepEqual(shifts(),[5,-5,10,-10])
    game.players[2].resigned=true
    assert.deepEqual(shifts(),[5,0,0,-5])
    delete game.wonders
    assert.deepEqual(shifts(),[0,0,0,0])
  })
}

test('Pharos explores only nearby water cells in the outgoing frame, without granting ordinary sight',()=>{
  const {game,add}=setup('EE')
  const site=add('pharos',{x:14,z:7})
  const fog='0'.repeat(10000)
  const lit=pharosTerrain(game,0,fog)
  assert.equal(lit[5064],'1')
  assert.equal(lit[5764],'0')
  assert.equal(lit[5001],'0')
  assert.ok(!lit.includes('2'))
  assert.equal(pharosTerrain(game,0,lit),lit)
  assert.equal(pharosTerrain(game,1,fog),fog)
  site.hp=0
  assert.equal(pharosTerrain(game,0,fog),fog)
})

test('Alexandria grants contact and targeting only for the building, preserving same-cell unit privacy',()=>{
  const {game,add}=setup('EE')
  const site=add('alexandria',{x:-30})
  const house=add('house',{owner:1,x:30,queue:[{kind:'villager'}]})
  const hidden=add('soldier',{owner:1,x:30.1})
  const [fog]=updateVision(game)
  const view=playerView(game,0,fog)
  assert.ok(view.entities.some(e=>e.id===house.id&&e.wonderContact&&!e.queue))
  assert.ok(!view.entities.some(e=>e.id===hidden.id))
  assert.equal(canTarget(game,fog,{type:'attack',target:house.id},0),true)
  assert.equal(canTarget(game,fog,{type:'attack',target:hidden.id},0),false)
  site.hp=0
  assert.ok(!playerView(game,0,fog).entities.some(e=>e.id===house.id))
})

test('client uses the authoritative population shift without identifying the hidden colosseum',()=>{
  const {game,add}=setup('AoC')
  const capacity=population(game,0).capacity
  add('town',{x:-30})
  const enemy=add('colosseum',{x:30,owner:1})
  const [fog]=updateVision(game)
  const view=playerView(game,0,fog)
  assert.ok(!view.entities.some(e=>e.id===enemy.id))
  assert.ok(population(game,0).capacity<capacity)
  assert.equal(population(view,0).capacity,population(game,0).capacity)
})
