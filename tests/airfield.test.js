import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {playerView,seesContact,updateVision} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {buildingHealth,sightRadius} from '../web/building-stats.js'
import {buildPrice,buildTicks,checkSite,footprint} from '../web/construction.js'
import {structureID,damage} from '../src/damage.js'
import {template} from '../web/scenarios.js'

const build={type:'build',ids:[3],kind:'airfield',x:-20.54213,z:8.95762}
const maps=[
  ['river',{},build],
  ['plains',{mapType:'plains',seed:42},{...build,x:-2.0513,z:24.03654}],
  ['coast',{mapType:'generated',terrainKind:1,mapSize:2,seed:42},{...build,x:-64.79167320664665,z:-10.863709680988041}]
]

function roundTrip(data){
  const {payload,format}=encodeMatch(data)
  assert.equal(format.components.aviation,3)
  const restored=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(restored)
  return restored
}

function advance(data,n){
  for(let i=0;i<n;i++){
    step(data.game)
    data.fog=updateVision(data.game,data.fog)
    checkpoint(data)
  }
}

for(const profile of ['EE','AoC']){
  test(profile+' airfield is restricted to new free matches reaching epoch X',()=>{
    const early=createGame(2,{profile,startEpoch:9,endEpoch:10})
    const capped=createGame(2,{profile,endEpoch:9})
    const old=createGame(2,{profile,startEpoch:10})
    delete old.aviation
    const script=createGame(2,{},{...template(),profile,age:10})
    assert.equal(early.aviation,3)
    assert.equal(capped.aviation,undefined)
    assert.equal(script.aviation,undefined)
    checkSave({version:1,game:old,seats:['a','b']})
    for(const game of [early,capped,old,script]){
      const before=checksum(game)
      assert.equal(command(game,0,build),'epoch')
      assert.equal(checksum(game),before)
    }
  })

  test(profile+' airfield accounts for the whole runway, price and refund before committing',()=>{
    const game=createGame(2,{profile,startEpoch:10})
    const p=game.players[0],wood=p.wood
    assert.deepEqual(buildPrice('airfield',p),{wood:425})
    assert.equal(buildTicks('airfield',p),140)
    assert.equal(footprint({type:'airfield'}),3.2)
    for(const point of [{z:7.199},{x:46.801},{x:-46.801},{z:-46.801}]){
      assert.equal(checkSite([],0,'airfield',{...build,...point},game.settings).error,'position')
      assert.equal(command(game,0,{...build,...point}),'position')
    }
    assert.equal(p.wood,wood)
    assert.equal(command(game,0,build),null)
    const site=game.entities.at(-1)
    assert.equal(command(game,0,build),'occupied')
    assert.equal(p.wood,wood-425)
    assert.equal(command(game,0,{type:'abandon',ids:[site.id]}),null)
    assert.equal(p.wood,wood)
    p.wood=424
    const before=checksum(game)
    assert.equal(command(game,0,build),'resources')
    assert.equal(checksum(game),before)
  })

  for(const [name,settings,cmd] of maps)test(profile+' airfield keeps the exact '+name+' position through construction, save and replay',()=>{
    const game=createGame(2,{profile,startEpoch:10,...settings})
    const fog=updateVision(game)
    const data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
    assert.equal(playerView(game,0,fog[0]).aviation,3)
    assert.equal(checkSite(game.entities,0,cmd.kind,cmd,game.settings).error,undefined)
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    const site=game.entities.at(-1)
    assert.deepEqual([site.x,site.z,site.buildLeft,site.maxHp],[cmd.x,cmd.z,140,11000])
    advance(data,60)
    assert.ok(site.buildLeft>0&&site.buildLeft<140)
    const resumed=roundTrip(data)
    advance(resumed,180)
    const finished=resumed.game.entities.find(e=>e.id===site.id)
    assert.deepEqual([finished.x,finished.z,finished.buildLeft,finished.hp],[cmd.x,cmd.z,0,11000])
    assert.equal(playerView(resumed.game,1,resumed.fog[1]).entities.some(e=>e.id===site.id),false)
    const restored=roundTrip(resumed)
    assert.equal(checksum(replay(restored.replay,restored.game.tick)),checksum(restored.game))
    for(const corrupt of [g=>delete g.aviation,g=>g.aviation=4,g=>g.aviation=99,(_,e)=>e.maxHp++,
      (_,e)=>e.buildLeft=141,(_,e)=>e.x=99999,(_,e)=>e.queue.push({kind:'boat'}),(_,e)=>e.owner=-1]){
      const invalid=structuredClone(restored)
      corrupt(invalid.game,invalid.game.entities.find(e=>e.id===site.id))
      assert.throws(()=>checkSave(invalid),IncompatibleSave)
    }
    const scout=restored.game.entities.find(e=>e.owner===1&&e.type==='villager')
    Object.assign(scout,{x:cmd.x+4,z:cmd.z})
    const observer=playerView(restored.game,1,updateVision(restored.game,restored.fog)[1])
    const contact=observer.entities.find(e=>e.id===site.id)
    assert.equal(contact.type,'airfield')
    assert.equal(contact.queue,undefined)
  })
}

test('airfield keeps its three-metre sight and gains health from building codes',()=>{
  const player={tech:['pulley','concrete']}
  assert.equal(buildingHealth('airfield',player),11000)
  player.tech.push('buildingCodes')
  assert.equal(buildingHealth('airfield',player),16500)
  const field={type:'airfield',x:10,z:10}
  assert.equal(sightRadius('airfield',9),3)
  assert.ok(seesContact(field,{x:12.99,z:10},9,{},undefined,1))
  assert.ok(!seesContact(field,{x:13.01,z:10},9,{},undefined,1))
  assert.equal(structureID('EE','airfield'),66)
  assert.equal(damage('AoC',20,66),damage('AoC',20,65))
})

test('walkable strip reserves its real outline in both build orders, including offset overlaps',()=>{
  const plot=(type,x,z)=>({type,x,z,hp:1,owner:0})
  const field=plot('airfield',.132,12.254)
  const check=(a,b,revision=2)=>checkSite([a],0,b.type,b,{},Infinity,revision).error
  for(const sign of [-1,1]){
    const house=plot('house',field.x+sign*11.8,field.z+1.06)
    assert.equal(check(field,house),'occupied')
    assert.equal(check(house,field),'occupied')
    assert.equal(check(field,house,1),undefined)
    assert.equal(check(field,{...house,z:field.z+5}),undefined)
    assert.equal(check(field,{...field,x:field.x+sign*19.99}),'occupied')
    assert.equal(check(field,{...field,x:field.x+sign*20.26}),undefined)
    assert.equal(check(field,{...field,x:sign*40.00001}),'position')
    assert.equal(check(field,{...field,x:sign*40}),undefined)
  }
  assert.equal(check({...plot('villager',8,13),owner:1},field),undefined)
})

test('rotated terminal, bank and crossing strips use the same local coordinates',()=>{
  const north={version:1,yaw:Math.PI/2}
  const field={type:'airfield',owner:0,x:0,z:16,hp:1,runway:north}
  const check=(site,entities=[],type='airfield')=>checkSite(entities,0,type,site,{},Infinity,2).error
  assert.equal(check({...field,x:45.125}),undefined)
  assert.equal(check({...field,x:45.125,runway:undefined}),'position')
  assert.equal(check({...field,z:13.99}),'position')
  assert.equal(check({...field,z:14}),undefined)
  assert.equal(check({x:1.06,z:24},[field],'house'),'occupied')
  assert.equal(check({x:8,z:17},[field],'house'),undefined)
  const across={...field,x:8,z:22,runway:undefined}
  assert.equal(check(across,[field]),'occupied')
  assert.equal(check(field,[across]),'occupied')
})

test('drag heading survives construction, enemy contact, save and replay, rejects malformed orders',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:15})
  const fog=updateVision(game),data={game,fog,seats:['a','b'],version:1,replay:recordFrom(game,fog)}
  const cmd={...build,runway:{version:1,yaw:.236788292}}
  for(const runway of [null,{},[],{version:2,yaw:0},{...cmd.runway,extra:1},
    ...[4,-4,Infinity,NaN,null,'0'].map(yaw=>({version:1,yaw}))]){
    const before=checksum(game)
    assert.ok(command(game,0,{...cmd,runway}))
    assert.equal(checksum(game),before)
  }
  assert.ok(command(game,0,{...cmd,kind:'house'}))
  assert.ok(command({...game,aviation:1},0,cmd))
  assert.equal(command(game,0,cmd),null)
  recordOrder(data,0,1,cmd)
  const id=game.entities.at(-1).id
  advance(data,240)
  const saved=roundTrip(data)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  const field=saved.game.entities.find(e=>e.id===id)
  assert.deepEqual(field.runway,cmd.runway)
  const contact=playerView(game,1,updateVision(game,data.fog)[1])
  assert.equal(contact.entities.some(e=>e.id===id),false)
  const scout=game.entities.find(e=>e.owner===1&&e.type==='villager')
  Object.assign(scout,{x:cmd.x+4,z:cmd.z})
  const seen=playerView(game,1,updateVision(game,data.fog)[1]).entities.find(e=>e.id===id)
  assert.deepEqual(seen.runway,cmd.runway)
  saved.replay.orders[0].cmd.runway.version=3
  assert.throws(()=>checkSave(saved),IncompatibleSave)
  saved.replay.orders[0].cmd.runway.version=1
  field.runway.yaw=Math.PI/2
  assert.throws(()=>checkSave(saved),IncompatibleSave)
})

test('turning along the generated coast clears the water without shifting the build point',()=>{
  const game=createGame(2,{profile:'EE',startEpoch:10,mapType:'generated',terrainKind:1,mapSize:2,seed:42})
  const site={...build,x:-58.02345,z:-5.01234}
  assert.equal(command(game,0,site),'position')
  const runway={version:1,yaw:Math.PI/2}
  assert.equal(command(game,0,{...site,runway}),null)
  const field=game.entities.at(-1)
  assert.deepEqual([field.x,field.z,field.runway],[site.x,site.z,runway])
})
